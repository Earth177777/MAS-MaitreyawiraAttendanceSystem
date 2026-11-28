package httpapi

import (
	"errors"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"mas/server/internal/attendance"
	"mas/server/internal/store"
)

const (
	// A screen clock further than this from the server clock is flagged.
	clockTolerance = 5 * time.Minute
	// Manual entry needs the server, so its time must be current.
	manualTolerance = 5 * time.Minute
)

var uuidShape = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

func device(r *http.Request) store.Device { return r.Context().Value(deviceKey{}).(store.Device) }

// schedule returns a group's current rules, answering the request itself if there are none.
func (s *server) schedule(w http.ResponseWriter, r *http.Request, group int64) (store.Schedule, attendance.DayRules, bool) {
	current, err := s.store.CurrentSchedule(r.Context(), group)
	if errors.Is(err, store.ErrNotFound) {
		fail(w, 409, "Set the institution's time zone in the admin panel first.")
		return current, attendance.DayRules{}, false
	}
	if err != nil {
		failStore(w, err)
		return current, attendance.DayRules{}, false
	}
	rules, err := current.Rules()
	if err != nil {
		failStore(w, err)
		return current, rules, false
	}
	return current, rules, true
}

func (s *server) kioskConfig(w http.ResponseWriter, r *http.Request) {
	group, err := s.store.Group(r.Context(), device(r).GroupID)
	if err != nil {
		failStore(w, err)
		return
	}
	current, _, ok := s.schedule(w, r, group.ID)
	if !ok {
		return
	}
	banners, err := s.store.BannerIDs(r.Context(), group.ID)
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"screen": group.Name, "settings": group.Settings, "timezone": current.Timezone, "banners": banners})
}

func (s *server) kioskRecent(w http.ResponseWriter, r *http.Request) {
	group := device(r).GroupID
	_, rules, ok := s.schedule(w, r, group)
	if !ok {
		return
	}
	date := attendance.WorkDate(s.opts.Now(), rules.Location)
	if used, err := s.store.DayRules(r.Context(), group, date); err == nil {
		rules = used
	}
	events, err := s.store.RecentEvents(r.Context(), group, date, 5)
	if err != nil {
		failStore(w, err)
		return
	}
	rows := []map[string]string{}
	for _, e := range events {
		rows = append(rows, map[string]string{"name": e.Name, "method": e.Method,
			"time": attendance.ClockOf(e.CapturedAt, rules.Location).String(), "direction": attendance.Direction(e.CapturedAt, rules)})
	}
	writeJSON(w, 200, map[string]any{"rows": rows})
}

// kioskBanner serves only the banners of the screen's own group.
func (s *server) kioskBanner(w http.ResponseWriter, r *http.Request) {
	group, contentType, image, err := s.store.Banner(r.Context(), pathID(r))
	if err == nil && group != device(r).GroupID {
		err = store.ErrNotFound
	}
	if err != nil {
		failStore(w, err)
		return
	}
	w.Header().Set("Content-Type", contentType)
	w.Write(image)
}

type eventInput struct {
	ID         string `json:"id"`
	Method     string `json:"method"`
	CapturedAt string `json:"capturedAt"`
	SentAt     string `json:"sentAt"`
	CardNumber string `json:"cardNumber"`
	StaffCode  string `json:"staffCode"`
	Approver   string `json:"approver"`
	PIN        string `json:"pin"`
	Reason     string `json:"reason"`
}

func (s *server) kioskEvent(w http.ResponseWriter, r *http.Request) {
	var in eventInput
	if !readJSON(w, r, &in) {
		return
	}
	now := s.opts.Now()
	captured, err1 := time.Parse(time.RFC3339, in.CapturedAt)
	sent, err2 := time.Parse(time.RFC3339, in.SentAt)
	in.ID = strings.ToLower(in.ID)
	if !uuidShape.MatchString(in.ID) || err1 != nil || err2 != nil || captured.Year() < 2000 || captured.Year() > 2100 {
		fail(w, 400, "The check-in is missing a valid ID or time.")
		return
	}
	computer := device(r)
	group, err := s.store.Group(r.Context(), computer.GroupID)
	if err != nil {
		failStore(w, err)
		return
	}
	// 422 means "never": a desktop computer then sets a saved tap aside instead of retrying.
	if (in.Method == "card" && !group.Settings.AllowCard) || (in.Method == "manual" && !group.Settings.AllowManual) {
		fail(w, 422, "That check-in method is switched off for this screen.")
		return
	}
	event := store.Event{ID: in.ID, DeviceID: computer.ID, Method: in.Method, CapturedAt: captured, ReceivedAt: now,
		ClockFlag: sent.Sub(now).Abs() > clockTolerance || captured.Sub(sent) > time.Minute}

	var person store.Staff
	var found error
	switch in.Method {
	case "card":
		number, ok := text(in.CardNumber, 1, 64)
		if !ok {
			fail(w, 400, "The card number is missing or too long.")
			return
		}
		event.Submitted = number
		person, found = s.store.ActiveStaffByCard(r.Context(), group.ID, number)
	case "manual":
		code, okCode := text(in.StaffCode, 1, 64)
		reason, okReason := text(in.Reason, 1, 200)
		if !okCode || !okReason {
			fail(w, 400, "Manual entry needs a staff ID and a reason.")
			return
		}
		if captured.Sub(now).Abs() > manualTolerance {
			fail(w, 400, "Manual entry must use the current time. Check this computer's clock.")
			return
		}
		approver, err := s.store.CheckSecret(r.Context(), strings.ToLower(strings.TrimSpace(in.Approver)), store.PIN, now, s.matcher(in.PIN))
		switch {
		case errors.Is(err, store.ErrLocked):
			fail(w, 429, "Too many wrong PIN tries. Wait 15 minutes.")
			return
		case errors.Is(err, store.ErrWrongSecret):
			fail(w, 403, "Approver name or PIN is wrong.")
			return
		case err != nil:
			failStore(w, err)
			return
		}
		event.Submitted, event.Reason, event.ApproverID = code, reason, &approver.ID
		person, found = s.store.ActiveStaffByCode(r.Context(), group.ID, code)
	default:
		fail(w, 400, "The check-in method must be card or manual.")
		return
	}
	switch {
	case found == nil:
		event.StaffID = &person.ID
	case !errors.Is(found, store.ErrNotFound):
		failStore(w, found)
		return
	}

	current, rules, ok := s.schedule(w, r, group.ID)
	if !ok {
		return
	}
	event.WorkDate = attendance.WorkDate(captured, rules.Location)
	saved, added, err := s.store.AddEvent(r.Context(), group.ID, event, current)
	if err != nil {
		failStore(w, err)
		return
	}
	if saved.StaffID == nil {
		writeJSON(w, 200, map[string]string{"outcome": "unmatched"})
		return
	}
	dayRules, err := s.store.DayRules(r.Context(), group.ID, saved.WorkDate)
	if err != nil {
		failStore(w, err)
		return
	}
	row, err := s.store.PersonDay(r.Context(), group.ID, saved.WorkDate, dayRules, *saved.StaffID)
	if err != nil {
		failStore(w, err)
		return
	}
	outcome := "recorded"
	if !added {
		outcome = "duplicate"
	}
	writeJSON(w, 200, map[string]string{"outcome": outcome, "name": saved.Name, "status": string(row.Record.Status),
		"direction": attendance.Direction(saved.CapturedAt, dayRules),
		"time":      attendance.ClockOf(saved.CapturedAt, dayRules.Location).String()})
}

func pathID(r *http.Request) int64 {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return id
}
