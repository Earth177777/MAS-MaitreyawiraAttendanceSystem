package httpapi

import (
	"errors"
	"fmt"
	"math"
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
		row := map[string]string{"name": e.Name, "method": e.Method,
			"time": attendance.ClockOf(e.CapturedAt, rules.Location).String(), "direction": attendance.Direction(e.CapturedAt, rules)}
		if err := s.addPhotoRef(r, row, e.StaffID); err != nil {
			failStore(w, err)
			return
		}
		rows = append(rows, row)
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

// kioskFaces gives a check-in computer the face data it matches against: only while Face
// is switched on for its group, and only data with a record of consent.
func (s *server) kioskFaces(w http.ResponseWriter, r *http.Request) {
	group, err := s.store.Group(r.Context(), device(r).GroupID)
	if err != nil {
		failStore(w, err)
		return
	}
	var records []store.FaceRecord
	if group.Settings.ShowFace {
		records, err = s.store.GroupFaceData(r.Context(), group.ID)
	}
	if err != nil {
		failStore(w, err)
		return
	}
	type faceView struct {
		StaffID    int64       `json:"staffId"`
		Name       string      `json:"name"`
		Embeddings [][]float64 `json:"embeddings"`
	}
	rows := []faceView{}
	for _, rec := range records {
		tmpl, ok := parseFaceTemplate(rec.Template)
		if !ok {
			continue
		}
		rows = append(rows, faceView{StaffID: rec.StaffID, Name: rec.Name, Embeddings: tmpl.Embeddings})
	}
	writeJSON(w, 200, map[string]any{"rows": rows})
}

type eventInput struct {
	ID         string  `json:"id"`
	Method     string  `json:"method"`
	CapturedAt string  `json:"capturedAt"`
	SentAt     string  `json:"sentAt"`
	CardCode   string  `json:"cardCode"`
	CardNumber string  `json:"cardNumber"`
	StaffID    int64   `json:"staffId"`
	MatchScore float64 `json:"matchScore"`
	Reason     string  `json:"reason"`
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
	if (in.Method == "face" && !group.Settings.ShowFace) || (in.Method == "card" && !group.Settings.AllowCard) || (in.Method == "manual" && !group.Settings.AllowManual) {
		fail(w, 422, "That check-in method is switched off for this screen.")
		return
	}
	event := store.Event{ID: in.ID, DeviceID: computer.ID, Method: in.Method, CapturedAt: captured, ReceivedAt: now,
		ClockFlag: sent.Sub(now).Abs() > clockTolerance || captured.Sub(sent) > time.Minute}

	cardInput := in.CardCode
	if cardInput == "" {
		cardInput = in.CardNumber
	}

	var person store.Staff
	var found error
	switch in.Method {
	case "face":
		if in.StaffID <= 0 || math.IsNaN(in.MatchScore) || math.IsInf(in.MatchScore, 0) || in.MatchScore < 0.36 || in.MatchScore > 1.0 {
			fail(w, 400, "Face check-in is missing a valid match.")
			return
		}
		event.Submitted = fmt.Sprintf("face:%.3f", in.MatchScore)
		person, found = s.store.ActiveStaffByID(r.Context(), group.ID, in.StaffID)
		if found == nil && !person.FaceUsable() {
			found = store.ErrNotFound
		}
	case "card":
		code, ok := text(cardInput, 1, 64)
		if !ok {
			fail(w, 400, "The card code is missing or too long.")
			return
		}
		event.Submitted = code
		person, found = s.store.ActiveStaffByCard(r.Context(), group.ID, code)
	case "manual":
		code, okCode := text(cardInput, 1, 64)
		reason, okReason := text(in.Reason, 1, 200)
		if !okCode || !okReason {
			fail(w, 400, "Manual entry needs a card code and a reason.")
			return
		}
		if captured.Sub(now).Abs() > manualTolerance {
			fail(w, 400, "Manual entry must use the current time. Check this computer's clock.")
			return
		}
		event.Submitted, event.Reason = code, reason
		person, found = s.store.ActiveStaffByCard(r.Context(), group.ID, code)
	default:
		fail(w, 400, "The check-in method must be face, card or manual.")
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
	reply := map[string]string{"outcome": outcome, "name": saved.Name, "status": string(row.Record.Status),
		"direction": attendance.Direction(saved.CapturedAt, dayRules),
		"time":      attendance.ClockOf(saved.CapturedAt, dayRules.Location).String()}
	if err := s.addPhotoRef(r, reply, saved.StaffID); err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, reply)
}

// addPhotoRef tells the screen which photo to show, only when the person has one.
func (s *server) addPhotoRef(r *http.Request, into map[string]string, staffID *int64) error {
	if staffID == nil {
		return nil
	}
	person, err := s.store.StaffByID(r.Context(), *staffID)
	if err != nil || person.Photo == "" {
		return err
	}
	into["staffId"], into["photo"] = strconv.FormatInt(person.ID, 10), person.Photo
	return nil
}

func pathID(r *http.Request) int64 {
	id, _ := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return id
}
