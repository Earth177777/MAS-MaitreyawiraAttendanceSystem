package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"mas/server/internal/attendance"
	"mas/server/internal/store"
)

const (
	maxPage        = 5000 // the admin lists load more rows as they are scrolled
	maxBulkChanges = 500
)

var statuses = []attendance.Status{attendance.OnTime, attendance.Late, attendance.Excused, attendance.Absent, attendance.NotCheckedIn}

func page(r *http.Request) (limit, offset int) {
	limit, offset = 50, 0
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v > 0 {
		limit = min(v, maxPage)
	}
	if v, err := strconv.Atoi(r.URL.Query().Get("offset")); err == nil && v > 0 {
		offset = v
	}
	return limit, offset
}

func validDate(s string) bool {
	v, err := time.Parse(time.DateOnly, s)
	return err == nil && v.Year() >= 2000 && v.Year() <= 2100
}

// day reads the group, the wanted date (today if none) and the rules that apply to them.
func (s *server) day(w http.ResponseWriter, r *http.Request) (int64, string, attendance.DayRules, bool) {
	group, ok := s.queryGroup(w, r)
	if !ok {
		return 0, "", attendance.DayRules{}, false
	}
	_, current, ok := s.schedule(w, r, group.ID)
	if !ok {
		return 0, "", current, false
	}
	date := r.URL.Query().Get("date")
	if date == "" {
		date = attendance.WorkDate(s.opts.Now(), current.Location)
	}
	if !validDate(date) {
		fail(w, 400, "The date must look like 2026-11-30.")
		return 0, "", current, false
	}
	rules, err := s.store.DayRules(r.Context(), group.ID, date)
	if err != nil {
		failStore(w, err)
		return 0, "", rules, false
	}
	return group.ID, date, rules, true
}

type screenView struct {
	ID         int64      `json:"id"`
	Name       string     `json:"name"`
	LastSeen   *time.Time `json:"lastSeen"`
	NotUpdated bool       `json:"notUpdated"`
	Revoked    bool       `json:"revoked"`
}

// screens lists a group's connected computers.
func (s *server) screens(r *http.Request, group int64) ([]screenView, error) {
	devices, err := s.store.ListDevices(r.Context(), group)
	if err != nil {
		return nil, err
	}
	now := s.opts.Now()
	list := []screenView{}
	for _, d := range devices {
		quiet := d.LastSeen == nil || now.Sub(*d.LastSeen) > quietAfter
		list = append(list, screenView{d.ID, fmt.Sprintf("Computer %d", d.ID), d.LastSeen, !d.Revoked && quiet, d.Revoked})
	}
	return list, nil
}

type todayLateView struct {
	recordView
	LateMinutes int `json:"lateMinutes"`
}

type todayClassView struct {
	Class        string  `json:"class"`
	Total        int     `json:"total"`
	OnTime       int     `json:"onTime"`
	Late         int     `json:"late"`
	Excused      int     `json:"excused"`
	Absent       int     `json:"absent"`
	NotCheckedIn int     `json:"notCheckedIn"`
	CheckedIn    int     `json:"checkedIn"`
	Rate         float64 `json:"rate"`
}

type todayRecentView struct {
	StaffID   int64  `json:"staffId"`
	Name      string `json:"name"`
	Method    string `json:"method"`
	Time      string `json:"time"`
	Direction string `json:"direction"`
}

func (s *server) today(w http.ResponseWriter, r *http.Request) {
	group, date, rules, ok := s.day(w, r)
	if !ok {
		return
	}
	grp, err := s.store.Group(r.Context(), group)
	if err != nil {
		failStore(w, err)
		return
	}
	rows, err := s.store.DayRows(r.Context(), group, date, rules)
	if err != nil {
		failStore(w, err)
		return
	}
	totals := map[attendance.Status]int{}
	for _, status := range statuses {
		totals[status] = 0
	}
	methods := map[string]int{"face": 0, "card": 0, "manual": 0, "admin": 0}

	classMap := map[string]*todayClassView{}
	notCheckedIn := []recordView{}
	lateRows := []todayLateView{}
	clockWarnings := []recordView{}
	var checkedOut, lateMinSum, lateMinCount int

	for _, row := range rows {
		totals[row.Record.Status]++
		if row.Method != "" {
			methods[row.Method]++
		}
		if row.Record.TimeOut != nil {
			checkedOut++
		}

		cls := strings.TrimSpace(row.Class)
		if cls == "" {
			cls = "Unassigned"
		}
		cv := classMap[cls]
		if cv == nil {
			cv = &todayClassView{Class: cls}
			classMap[cls] = cv
		}
		cv.Total++
		switch row.Record.Status {
		case attendance.OnTime:
			cv.OnTime++
		case attendance.Late:
			cv.Late++
		case attendance.Excused:
			cv.Excused++
		case attendance.Absent:
			cv.Absent++
		case attendance.NotCheckedIn:
			cv.NotCheckedIn++
		}

		rv := recordView{row.StaffID, row.Code, row.Name, row.Class, row.Record.Status,
			store.ClockText(row.Record.TimeIn), store.ClockText(row.Record.TimeOut), row.Method, row.Record.Edited, row.ClockWarning}

		if row.Record.Status == attendance.NotCheckedIn {
			notCheckedIn = append(notCheckedIn, rv)
		}
		if row.Record.Status == attendance.Late {
			minLate := 0
			if row.Record.TimeIn != nil && *row.Record.TimeIn > rules.LateAfter {
				minLate = int(*row.Record.TimeIn - rules.LateAfter)
				lateMinSum += minLate
				lateMinCount++
			}
			lateRows = append(lateRows, todayLateView{recordView: rv, LateMinutes: minLate})
		}
		if row.ClockWarning {
			clockWarnings = append(clockWarnings, rv)
		}
	}

	slices.SortFunc(lateRows, func(a, b todayLateView) int {
		if a.LateMinutes != b.LateMinutes {
			return b.LateMinutes - a.LateMinutes
		}
		return strings.Compare(a.Name, b.Name)
	})

	classes := make([]todayClassView, 0, len(classMap))
	for _, cv := range classMap {
		cv.CheckedIn = cv.OnTime + cv.Late
		if cv.Total > 0 {
			cv.Rate = round1(float64(cv.CheckedIn+cv.Excused) * 100 / float64(cv.Total))
		}
		classes = append(classes, *cv)
	}
	slices.SortFunc(classes, func(a, b todayClassView) int {
		needA := a.NotCheckedIn + a.Late
		needB := b.NotCheckedIn + b.Late
		if needA != needB {
			return needB - needA
		}
		return strings.Compare(a.Class, b.Class)
	})

	checkedIn := totals[attendance.OnTime] + totals[attendance.Late]
	attendanceRate := 0.0
	if len(rows) > 0 {
		attendanceRate = round1(float64(checkedIn+totals[attendance.Excused]) * 100 / float64(len(rows)))
	}
	punctualityRate := 0.0
	if checkedIn > 0 {
		punctualityRate = round1(float64(totals[attendance.OnTime]) * 100 / float64(checkedIn))
	}
	avgLateMinutes := 0.0
	if lateMinCount > 0 {
		avgLateMinutes = round1(float64(lateMinSum) / float64(lateMinCount))
	}

	unmatched, err := s.store.CountUnmatched(r.Context(), group, date)
	if err != nil {
		failStore(w, err)
		return
	}
	all, err := s.screens(r, group)
	if err != nil {
		failStore(w, err)
		return
	}
	active := slices.DeleteFunc(all, func(v screenView) bool { return v.Revoked })

	events, err := s.store.RecentEvents(r.Context(), group, date, 15)
	if err != nil {
		failStore(w, err)
		return
	}
	recent := make([]todayRecentView, 0, len(events))
	for _, e := range events {
		var sid int64
		if e.StaffID != nil {
			sid = *e.StaffID
		}
		recent = append(recent, todayRecentView{
			StaffID:   sid,
			Name:      e.Name,
			Method:    e.Method,
			Time:      attendance.ClockOf(e.CapturedAt, rules.Location).String(),
			Direction: attendance.Direction(e.CapturedAt, rules),
		})
	}

	writeJSON(w, 200, map[string]any{
		"date":       date,
		"registered": len(rows),
		"totals":     totals,
		"methods":    methods,
		"unmatched":  unmatched,
		"screens":    active,
		"schedule": map[string]any{
			"name":         grp.Settings.ScheduleName,
			"opens":        grp.Settings.Opens,
			"lateAfter":    rules.LateAfter.String(),
			"checkoutFrom": rules.CheckoutFrom.String(),
			"timezone":     rules.Location.String(),
			"now":          s.opts.Now().In(rules.Location).Format("15:04"),
		},
		"summary": map[string]any{
			"checkedIn":       checkedIn,
			"checkedOut":      checkedOut,
			"attendanceRate":  attendanceRate,
			"punctualityRate": punctualityRate,
			"avgLateMinutes":  avgLateMinutes,
		},
		"classes": classes,
		"attention": map[string]any{
			"notCheckedIn":  notCheckedIn,
			"late":          lateRows,
			"clockWarnings": clockWarnings,
		},
		"recent": recent,
	})
}

type recordView struct {
	StaffID      int64             `json:"staffId"`
	Code         string            `json:"code"`
	Name         string            `json:"name"`
	Class        string            `json:"class"`
	Status       attendance.Status `json:"status"`
	TimeIn       string            `json:"timeIn"`
	TimeOut      string            `json:"timeOut"`
	Method       string            `json:"method"`
	Edited       bool              `json:"edited"`
	ClockWarning bool              `json:"clockWarning"`
}

func (s *server) records(w http.ResponseWriter, r *http.Request) {
	group, date, rules, ok := s.day(w, r)
	if !ok {
		return
	}
	rows, err := s.store.DayRows(r.Context(), group, date, rules)
	if err != nil {
		failStore(w, err)
		return
	}
	search := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))
	status := attendance.Status(r.URL.Query().Get("status"))
	matched := []recordView{}
	for _, row := range rows {
		if status != "" && row.Record.Status != status {
			continue
		}
		if search != "" && !strings.Contains(strings.ToLower(row.Code+" "+row.Name), search) {
			continue
		}
		matched = append(matched, recordView{row.StaffID, row.Code, row.Name, row.Class, row.Record.Status,
			store.ClockText(row.Record.TimeIn), store.ClockText(row.Record.TimeOut), row.Method, row.Record.Edited, row.ClockWarning})
	}
	limit, offset := page(r)
	start := min(offset, len(matched))
	end := min(start+limit, len(matched))
	writeJSON(w, 200, map[string]any{"date": date, "total": len(matched), "rows": matched[start:end]})
}

func (s *server) changeRecords(w http.ResponseWriter, r *http.Request) {
	var in struct {
		GroupID  int64   `json:"groupId"`
		Date     string  `json:"date"`
		StaffIDs []int64 `json:"staffIds"`
		Status   string  `json:"status"`
		TimeIn   *string `json:"timeIn"`
		TimeOut  *string `json:"timeOut"`
		Reason   string  `json:"reason"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	reason, ok := text(in.Reason, 1, 500)
	if !ok {
		fail(w, 400, "Write a reason for the change.")
		return
	}
	slices.Sort(in.StaffIDs)
	ids := slices.Compact(in.StaffIDs)
	status := attendance.Status(in.Status)
	if !validDate(in.Date) || len(ids) == 0 || len(ids) > maxBulkChanges ||
		!slices.Contains(statuses, status) || status == attendance.NotCheckedIn {
		fail(w, 400, "Choose a date, a status and 1 to 500 people.")
		return
	}
	for _, value := range []*string{in.TimeIn, in.TimeOut} {
		if value != nil && *value != "" {
			if _, err := attendance.ParseClock(*value); err != nil {
				fail(w, 400, "Times must look like 07:30.")
				return
			}
		}
	}
	if !s.allow(w, r, in.GroupID) {
		return
	}
	current, _, ok := s.schedule(w, r, in.GroupID)
	if !ok {
		return
	}
	user := r.Context().Value(userKey{}).(store.User)
	err := s.store.ChangeRecords(r.Context(), store.Change{GroupID: in.GroupID, Date: in.Date, StaffIDs: ids, UserID: user.ID, Status: status,
		TimeIn: in.TimeIn, TimeOut: in.TimeOut, Reason: reason, At: s.opts.Now()}, current)
	if errors.Is(err, store.ErrNotFound) {
		fail(w, 400, "One of the chosen people was not found. Nothing was changed.")
		return
	}
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, map[string]int{"updated": len(ids)})
}

func (s *server) history(w http.ResponseWriter, r *http.Request) {
	date := r.URL.Query().Get("date")
	id, err := strconv.ParseInt(r.URL.Query().Get("staffId"), 10, 64)
	if !validDate(date) || err != nil {
		fail(w, 400, "Choose a date and a person.")
		return
	}
	person, err := s.store.StaffByID(r.Context(), id)
	if err != nil {
		failStore(w, err)
		return
	}
	if !s.allow(w, r, person.GroupID) {
		return
	}
	rows, err := s.store.History(r.Context(), date, id)
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"rows": rows})
}

func (s *server) listStaff(w http.ResponseWriter, r *http.Request) {
	group, ok := s.queryGroup(w, r)
	if !ok {
		return
	}
	limit, offset := page(r)
	rows, total, err := s.store.ListStaff(r.Context(), group.ID, strings.TrimSpace(r.URL.Query().Get("q")), limit, offset)
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"rows": rows, "total": total})
}

func (s *server) createStaff(w http.ResponseWriter, r *http.Request) {
	var in struct {
		GroupID  int64  `json:"groupId"`
		Code     string `json:"code"`
		Name     string `json:"name"`
		Class    string `json:"class"`
		CardCode string `json:"cardCode"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	code, ok1 := text(in.Code, 1, 64)
	name, ok2 := text(in.Name, 1, 120)
	class, ok3 := text(in.Class, 0, 80)
	cardCode, ok4 := text(in.CardCode, 1, 64)
	if !ok1 || !ok2 || !ok3 || !ok4 {
		fail(w, 400, "Give an ID, name and card code that are not too long.")
		return
	}
	if _, ok := s.groupByID(w, r, in.GroupID); !ok {
		return
	}
	id, err := s.store.CreateStaff(r.Context(), store.Staff{GroupID: in.GroupID, Code: code, Name: name, Class: class, CardCode: cardCode})
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 201, map[string]int64{"id": id})
}

func (s *server) updateStaff(w http.ResponseWriter, r *http.Request) {
	var patch store.StaffPatch
	if !readJSON(w, r, &patch) {
		return
	}
	for _, field := range []struct {
		value    *string
		min, max int
	}{{patch.Name, 1, 120}, {patch.Class, 0, 80}, {patch.CardCode, 1, 64}} {
		if field.value == nil {
			continue
		}
		trimmed, ok := text(*field.value, field.min, field.max)
		if !ok {
			fail(w, 400, "A value is empty or too long.")
			return
		}
		*field.value = trimmed
	}
	person, err := s.store.StaffByID(r.Context(), pathID(r))
	if err != nil {
		failStore(w, err)
		return
	}
	if !s.allow(w, r, person.GroupID) {
		return
	}
	if err := s.store.UpdateStaff(r.Context(), person.ID, patch); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

type faceTemplate struct {
	Version    int         `json:"version"`
	Model      string      `json:"model"`
	Dim        int         `json:"dim"`
	Embeddings [][]float64 `json:"embeddings"`
}

// faceUpload is what the People page sends. Only the template is stored as face data.
type faceUpload struct {
	Consent bool `json:"consent"`
	faceTemplate
}

func decodeStrict(raw []byte, into any) bool {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	return dec.Decode(into) == nil
}

func parseFaceTemplate(raw []byte) (faceTemplate, bool) {
	var tmpl faceTemplate
	if !decodeStrict(raw, &tmpl) {
		return tmpl, false
	}
	return tmpl, tmpl.valid()
}

func (tmpl faceTemplate) valid() bool {
	if tmpl.Version != 1 || tmpl.Model != "sface-2021dec" || tmpl.Dim != 128 || len(tmpl.Embeddings) < 1 || len(tmpl.Embeddings) > 8 {
		return false
	}
	for _, emb := range tmpl.Embeddings {
		if len(emb) != 128 {
			return false
		}
		var sum float64
		for _, v := range emb {
			if math.IsNaN(v) || math.IsInf(v, 0) {
				return false
			}
			sum += v * v
		}
		norm := math.Sqrt(sum)
		if norm < 0.5 || norm > 1.5 {
			return false
		}
	}
	return true
}

func (s *server) saveFaceData(w http.ResponseWriter, r *http.Request) {
	person, err := s.store.StaffByID(r.Context(), pathID(r))
	if err != nil {
		failStore(w, err)
		return
	}
	if !s.allow(w, r, person.GroupID) {
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxFaceData))
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		fail(w, 413, "Face data must be 64 KB or smaller.")
		return
	}
	if err != nil {
		fail(w, 400, "Face data could not be read.")
		return
	}
	if len(data) == 0 {
		fail(w, 400, "Face data is empty.")
		return
	}
	var upload faceUpload
	if !decodeStrict(data, &upload) || !upload.valid() {
		fail(w, 400, "Invalid face template data. Capture face data using the guided camera flow.")
		return
	}
	if !upload.Consent {
		fail(w, 400, noConsent)
		return
	}
	canonical, err := json.Marshal(upload.faceTemplate)
	if err != nil {
		fail(w, 400, "Invalid face template data.")
		return
	}
	if err := s.store.SaveFaceData(r.Context(), person.ID, canonical, currentUser(r).Username, s.opts.Now()); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

const noConsent = "Tick that the person has consented before saving or using their face data."

// confirmFaceConsent records consent for face data that was saved without a record of it.
func (s *server) confirmFaceConsent(w http.ResponseWriter, r *http.Request) {
	person, err := s.store.StaffByID(r.Context(), pathID(r))
	if err != nil {
		failStore(w, err)
		return
	}
	if !s.allow(w, r, person.GroupID) {
		return
	}
	var in struct {
		Consent bool `json:"consent"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	if !in.Consent {
		fail(w, 400, noConsent)
		return
	}
	if err := s.store.ConfirmFaceConsent(r.Context(), person.ID, currentUser(r).Username, s.opts.Now()); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) deleteFaceData(w http.ResponseWriter, r *http.Request) {
	person, err := s.store.StaffByID(r.Context(), pathID(r))
	if err != nil {
		failStore(w, err)
		return
	}
	if !s.allow(w, r, person.GroupID) {
		return
	}
	if err := s.store.DeleteFaceData(r.Context(), person.ID); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) listDevices(w http.ResponseWriter, r *http.Request) {
	group, ok := s.queryGroup(w, r)
	if !ok {
		return
	}
	list, err := s.screens(r, group.ID)
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"rows": list})
}

func (s *server) revokeDevice(w http.ResponseWriter, r *http.Request) {
	d, err := s.store.Device(r.Context(), pathID(r))
	if err != nil {
		failStore(w, err)
		return
	}
	if !s.allow(w, r, d.GroupID) {
		return
	}
	if err := s.store.RevokeDevice(r.Context(), d.ID, s.opts.Now()); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) listBanners(w http.ResponseWriter, r *http.Request) {
	group, ok := s.queryGroup(w, r)
	if !ok {
		return
	}
	ids, err := s.store.BannerIDs(r.Context(), group.ID)
	if err != nil {
		failStore(w, err)
		return
	}
	rows := []map[string]int64{}
	for _, id := range ids {
		rows = append(rows, map[string]int64{"id": id})
	}
	writeJSON(w, 200, map[string]any{"rows": rows, "max": store.MaxBanners})
}

func (s *server) adminBanner(w http.ResponseWriter, r *http.Request) {
	group, contentType, image, err := s.store.Banner(r.Context(), pathID(r))
	if err != nil {
		failStore(w, err)
		return
	}
	if !s.allow(w, r, group) {
		return
	}
	w.Header().Set("Content-Type", contentType)
	w.Write(image)
}

func (s *server) addBanner(w http.ResponseWriter, r *http.Request) {
	group, ok := s.queryGroup(w, r)
	if !ok {
		return
	}
	image, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBanner))
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		fail(w, 413, "Each banner must be 5 MB or smaller.")
		return
	}
	if err != nil {
		fail(w, 400, "The image could not be read.")
		return
	}
	// The type comes from the file's own bytes, not from what the sender claims.
	contentType := http.DetectContentType(image)
	if !slices.Contains([]string{"image/png", "image/jpeg", "image/webp"}, contentType) {
		fail(w, 400, "Use a PNG, JPEG or WebP image.")
		return
	}
	id, err := s.store.AddBanner(r.Context(), group.ID, contentType, image)
	if errors.Is(err, store.ErrFull) {
		fail(w, 409, "A group can have up to 10 banners. Remove one first.")
		return
	}
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 201, map[string]int64{"id": id})
}

func (s *server) deleteBanner(w http.ResponseWriter, r *http.Request) {
	group, _, _, err := s.store.Banner(r.Context(), pathID(r))
	if err != nil {
		failStore(w, err)
		return
	}
	if !s.allow(w, r, group) {
		return
	}
	if err := s.store.DeleteBanner(r.Context(), pathID(r)); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
