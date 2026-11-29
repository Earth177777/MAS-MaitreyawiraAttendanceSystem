package httpapi_test

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/base32"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"io"
	"math"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"mas/server/internal/httpapi"
	"mas/server/internal/store"
	"mas/server/internal/totp"
)

// Made-up values that exist only in throwaway test schemas.
const (
	adminPassword    = "test-admin-password-1"
	approverPassword = "test-approver-password-1"
	approverPIN      = "482915"
)

var zone = time.FixedZone("UTC+8", 8*60*60)

type app struct {
	t      *testing.T
	url    string
	admin  *http.Client
	mu     sync.Mutex
	now    time.Time
	main   int // the first screen group, which every installation has
	st     *store.Store
	master string // the whole admin's manual admin password
}

type result struct {
	status int
	body   map[string]any
	raw    []byte
	header http.Header
}

func newApp(t *testing.T) *app {
	t.Helper()
	base := os.Getenv("MAS_TEST_DATABASE_URL")
	if base == "" {
		t.Fatal("MAS_TEST_DATABASE_URL is not set. Run scripts/check.sh")
	}
	ctx := context.Background()
	suffix := make([]byte, 6)
	rand.Read(suffix)
	schema := "t_" + hex.EncodeToString(suffix)

	root, err := store.Open(ctx, base)
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	if err := root.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatalf("create schema: %v", err)
	}
	parsed, _ := url.Parse(base)
	query := parsed.Query()
	query.Set("search_path", schema)
	parsed.RawQuery = query.Encode()
	st, err := store.Open(ctx, parsed.String())
	if err != nil {
		t.Fatalf("open in schema: %v", err)
	}
	t.Cleanup(func() {
		st.Close()
		root.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
		root.Close()
	})
	if err := st.Migrate(ctx); err != nil {
		t.Fatalf("migrate: %v", err)
	}

	web := t.TempDir()
	os.WriteFile(filepath.Join(web, "index.html"), []byte("<!doctype html><title>app shell</title>"), 0o600)

	a := &app{t: t, now: time.Date(2026, 11, 30, 7, 10, 0, 0, zone)}
	server := httptest.NewServer(httpapi.New(st, httpapi.Options{Now: a.clock, WebDir: web, HashCost: 4}))
	t.Cleanup(server.Close)
	a.url = server.URL

	a.st = st
	master, err := httpapi.CreateUser(ctx, st, 4, httpapi.NewUser{Username: "boss", Role: "admin", Password: adminPassword})
	a.master = master
	if err != nil {
		t.Fatalf("create admin: %v", err)
	}
	if _, err := httpapi.CreateUser(ctx, st, 4, httpapi.NewUser{Username: "guard", Role: "approver", Password: approverPassword, PIN: approverPIN}); err != nil {
		t.Fatalf("create approver: %v", err)
	}
	a.admin = a.signInWhole()
	a.want(a.call(a.admin, "PUT", "/api/admin/institution", map[string]any{"timezone": "Asia/Kuala_Lumpur"}), 200)
	a.main = int(a.groups()[0]["id"].(float64))
	return a
}

// settings are a group's own rules. The defaults used by most tests.
func settings(change map[string]any) map[string]any {
	base := map[string]any{"scheduleName": "Work day", "opens": "06:00", "lateAfter": "07:30", "checkoutFrom": "16:00",
		"showFace": true, "allowCard": true, "allowManual": true, "idleSeconds": 45}
	for key, value := range change {
		base[key] = value
	}
	return base
}

// q adds the group a request is about.
func (a *app) q(path string, group int) string {
	if strings.Contains(path, "?") {
		return path + "&group=" + itoa(group)
	}
	return path + "?group=" + itoa(group)
}

func (a *app) groups() []map[string]any {
	a.t.Helper()
	list := []map[string]any{}
	for _, row := range a.want(a.call(a.admin, "GET", "/api/admin/groups", nil), 200).body["rows"].([]any) {
		list = append(list, row.(map[string]any))
	}
	return list
}

func (a *app) group(id int) map[string]any {
	a.t.Helper()
	for _, g := range a.groups() {
		if int(g["id"].(float64)) == id {
			return g
		}
	}
	a.t.Fatalf("group %d not listed", id)
	return nil
}

func (a *app) newGroup(body map[string]any) int {
	a.t.Helper()
	return int(a.want(a.call(a.admin, "POST", "/api/admin/groups", body), 201).body["id"].(float64))
}

func (a *app) makeKey(group int) map[string]any {
	a.t.Helper()
	return a.want(a.call(a.admin, "POST", "/api/admin/groups/"+itoa(group)+"/key", map[string]any{}), 201).body
}

func (a *app) rotating(group int) []byte {
	a.t.Helper()
	secret, err := base32.StdEncoding.WithPadding(base32.NoPadding).DecodeString(a.makeKey(group)["setupKey"].(string))
	if err != nil {
		a.t.Fatalf("setup key: %v", err)
	}
	return secret
}

func (a *app) clock() time.Time { a.mu.Lock(); defer a.mu.Unlock(); return a.now }
func (a *app) at(hour, minute int) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.now = time.Date(2026, 11, 30, hour, minute, 0, 0, zone)
}
func (a *app) advance(d time.Duration) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.now = a.now.Add(d)
}
func (a *app) stamp() string { return a.clock().Format(time.RFC3339) }

func (a *app) do(client *http.Client, method, path string, header map[string]string, body []byte) result {
	a.t.Helper()
	request, _ := http.NewRequest(method, a.url+path, bytes.NewReader(body))
	for key, value := range header {
		request.Header.Set(key, value)
	}
	response, err := client.Do(request)
	if err != nil {
		a.t.Fatalf("%s %s: %v", method, path, err)
	}
	defer response.Body.Close()
	raw, _ := io.ReadAll(response.Body)
	out := result{status: response.StatusCode, raw: raw, header: response.Header}
	json.Unmarshal(raw, &out.body)
	return out
}

func (a *app) call(client *http.Client, method, path string, body any) result {
	a.t.Helper()
	var raw []byte
	if body != nil {
		raw, _ = json.Marshal(body)
	}
	return a.do(client, method, path, map[string]string{"Content-Type": "application/json"}, raw)
}

func (a *app) kiosk(token, method, path string, body any) result {
	a.t.Helper()
	var raw []byte
	if body != nil {
		raw, _ = json.Marshal(body)
	}
	return a.do(&http.Client{}, method, path, map[string]string{"Content-Type": "application/json", "Authorization": "Bearer " + token}, raw)
}

func (a *app) want(r result, status int) result {
	a.t.Helper()
	if r.status != status {
		a.t.Fatalf("status = %d, want %d: %s", r.status, status, r.raw)
	}
	return r
}

func (a *app) signInWhole() *http.Client {
	a.t.Helper()
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar}
	a.want(a.call(client, "POST", "/api/auth/login", map[string]any{"username": "boss", "password": adminPassword, "masterPassword": a.master}), 200)
	return client
}

func (a *app) signIn(username, password string) *http.Client {
	a.t.Helper()
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar}
	a.want(a.call(client, "POST", "/api/auth/login", map[string]any{"username": username, "password": password}), 200)
	return client
}

// screen connects one more computer to the first group and returns its id and own key.
func (a *app) screen(string) (int, string) {
	a.t.Helper()
	return a.computer(a.main)
}

// computer connects one more computer to a group. It makes a fresh key first, so that
// several can connect at the same test moment. Computers already connected stay.
func (a *app) computer(group int) (int, string) {
	a.t.Helper()
	secret := a.rotating(group)
	name := a.group(group)["name"].(string)
	r := a.want(a.call(&http.Client{}, "POST", "/api/connect", map[string]any{"name": name, "code": totp.Code(secret, a.clock())}), 200)
	return int(r.body["computerId"].(float64)), r.body["token"].(string)
}

func (a *app) person(code, name, card string) int {
	a.t.Helper()
	return a.personIn(a.main, code, name, card)
}

func (a *app) personIn(group int, code, name, card string) int {
	a.t.Helper()
	if card == "" {
		card = "card-" + code
	}
	r := a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": group, "code": code, "name": name, "class": "Sample class", "cardCode": card}), 201)
	return int(r.body["id"].(float64))
}

func newID() string {
	b := make([]byte, 16)
	rand.Read(b)
	b[6], b[8] = b[6]&0x0f|0x40, b[8]&0x3f|0x80
	h := hex.EncodeToString(b)
	return h[:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:]
}

func (a *app) tap(token, id, card, capturedAt string) result {
	a.t.Helper()
	return a.kiosk(token, "POST", "/api/kiosk/events", map[string]any{
		"id": id, "method": "card", "cardNumber": card, "capturedAt": capturedAt, "sentAt": a.stamp(),
	})
}

func (a *app) manual(token, cardCode, reason, capturedAt string) result {
	a.t.Helper()
	return a.kiosk(token, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "manual", "cardCode": cardCode,
		"reason": reason, "capturedAt": capturedAt, "sentAt": a.stamp(),
	})
}

// record returns one person's row for 30 November.
func (a *app) record(code string) map[string]any {
	a.t.Helper()
	return a.recordIn(a.main, code)
}

func (a *app) recordIn(group int, code string) map[string]any {
	a.t.Helper()
	r := a.want(a.call(a.admin, "GET", a.q("/api/admin/records?date=2026-11-30&q="+code, group), nil), 200)
	rows := r.body["rows"].([]any)
	if len(rows) != 1 {
		a.t.Fatalf("rows for %s = %d, want 1: %s", code, len(rows), r.raw)
	}
	return rows[0].(map[string]any)
}

func expect(t *testing.T, got map[string]any, want map[string]any) {
	t.Helper()
	for key, value := range want {
		if got[key] != value {
			t.Fatalf("%s = %v, want %v (row %v)", key, got[key], value, got)
		}
	}
}

func TestAdminRoutesRefusedWithoutSignIn(t *testing.T) {
	a := newApp(t)
	for _, path := range []string{"today?group=1", "records?group=1&date=2026-11-30", "staff?group=1", "devices?group=1", "groups", "institution"} {
		a.want(a.call(&http.Client{}, "GET", "/api/admin/"+path, nil), 401)
	}
	a.want(a.call(&http.Client{}, "POST", "/api/admin/groups", map[string]any{"name": "intruder"}), 401)
}

func TestApproverCannotUseAdminRoutes(t *testing.T) {
	a := newApp(t)
	a.want(a.call(a.signIn("guard", approverPassword), "GET", "/api/admin/records?group=1&date=2026-11-30", nil), 403)
}

func TestSignOutEndsTheSession(t *testing.T) {
	a := newApp(t)
	a.want(a.call(a.admin, "GET", "/api/auth/me", nil), 200)
	a.want(a.call(a.admin, "POST", "/api/auth/logout", nil), 204)
	a.want(a.call(a.admin, "GET", "/api/admin/today?group=1", nil), 401)
}

func TestSignInLocksAfterFiveWrongPasswords(t *testing.T) {
	a := newApp(t)
	login := func(password string) result {
		return a.call(&http.Client{}, "POST", "/api/auth/login", map[string]any{"username": "boss", "password": password, "masterPassword": a.master})
	}
	for range 5 {
		a.want(login("wrong-password-123"), 401)
	}
	a.want(login(adminPassword), 429)
	a.at(7, 26)
	a.want(login(adminPassword), 200)
}

func TestCrossSiteAdminWriteIsRefused(t *testing.T) {
	a := newApp(t)
	r := a.do(a.admin, "POST", "/api/admin/groups",
		map[string]string{"Content-Type": "application/json", "Origin": "https://elsewhere.example"}, []byte(`{"name":"x"}`))
	a.want(r, 403)
}

func TestCheckInNeedsAnApprovedScreen(t *testing.T) {
	a := newApp(t)
	a.person("S-1", "Sample One", "1001")
	id, token := a.screen("Front")
	a.want(a.tap("not-a-real-code", newID(), "1001", a.stamp()), 401)
	a.want(a.call(a.admin, "POST", "/api/admin/devices/"+itoa(id)+"/revoke", nil), 204)
	a.want(a.tap(token, newID(), "1001", a.stamp()), 401)
	expect(t, a.record("S-1"), map[string]any{"status": "not_checked_in"})
}

func TestCardCheckInAndOutShowOnAdminRecords(t *testing.T) {
	a := newApp(t)
	a.person("S-1", "Sample One", "1001")
	_, token := a.screen("Front")
	r := a.want(a.tap(token, newID(), "1001", a.stamp()), 200)
	expect(t, r.body, map[string]any{"outcome": "recorded", "name": "Sample One", "direction": "in", "time": "07:10"})
	a.at(17, 5)
	r = a.want(a.tap(token, newID(), "1001", a.stamp()), 200)
	expect(t, r.body, map[string]any{"direction": "out", "time": "17:05"})
	expect(t, a.record("S-1"), map[string]any{"status": "on_time", "timeIn": "07:10", "timeOut": "17:05", "method": "card", "edited": false})
}

func TestSameEventSentTwiceIsCountedOnce(t *testing.T) {
	a := newApp(t)
	a.person("S-1", "Sample One", "1001")
	_, token := a.screen("Front")
	id, stamp := newID(), a.stamp()
	a.want(a.tap(token, id, "1001", stamp), 200)
	again := a.want(a.tap(token, id, "1001", stamp), 200)
	expect(t, again.body, map[string]any{"outcome": "duplicate", "name": "Sample One"})
	recent := a.want(a.kiosk(token, "GET", "/api/kiosk/recent", nil), 200)
	if n := len(recent.body["rows"].([]any)); n != 1 {
		t.Fatalf("recent rows = %d, want 1", n)
	}
}

func TestUnknownCardIsKeptAsUnmatched(t *testing.T) {
	a := newApp(t)
	_, token := a.screen("Front")
	r := a.want(a.tap(token, newID(), "9999", a.stamp()), 200)
	expect(t, r.body, map[string]any{"outcome": "unmatched"})
	today := a.want(a.call(a.admin, "GET", a.q("/api/admin/today", a.main), nil), 200)
	if today.body["unmatched"] != float64(1) {
		t.Fatalf("unmatched = %v, want 1", today.body["unmatched"])
	}
}

// Manual entry needs the card code and a reason. No approver takes part.
func TestManualEntryNeedsNoApprover(t *testing.T) {
	a := newApp(t)
	a.person("S-1", "Sample One", "1001")
	_, token := a.screen("Front")
	a.want(a.kiosk(token, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "manual", "cardCode": "1001", "approver": "guard", "pin": "123456",
		"reason": "Forgot card", "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 400) // the old fields are no longer part of a check-in
	expect(t, a.want(a.manual(token, "1001", "Forgot card", a.stamp()), 200).body, map[string]any{"outcome": "recorded", "name": "Sample One"})
	expect(t, a.record("S-1"), map[string]any{"status": "on_time", "method": "manual"})
}

func TestManualCheckInNeedsReasonAndCurrentTime(t *testing.T) {
	a := newApp(t)
	a.person("S-1", "Sample One", "1001")
	_, token := a.screen("Front")
	a.want(a.manual(token, "1001", "  ", a.stamp()), 400)
	a.want(a.manual(token, "1001", "Forgot card", a.clock().Add(-time.Hour).Format(time.RFC3339)), 400)
	r := a.want(a.manual(token, "1001", "Forgot card", a.stamp()), 200)
	expect(t, r.body, map[string]any{"outcome": "recorded"})
	expect(t, a.record("S-1"), map[string]any{"status": "on_time", "method": "manual"})
}

func TestAdminChangeKeepsHistoryAndBeatsALateEvent(t *testing.T) {
	a := newApp(t)
	staff := a.person("S-1", "Sample One", "1001")
	_, token := a.screen("Front")
	a.want(a.call(a.admin, "POST", "/api/admin/records", map[string]any{
		"groupId": a.main, "date": "2026-11-30", "staffIds": []int{staff}, "status": "excused", "reason": "Sick note received",
	}), 200)
	a.at(9, 0)
	// An offline screen sends a tap captured earlier in the morning.
	a.want(a.tap(token, newID(), "1001", time.Date(2026, 11, 30, 7, 5, 0, 0, zone).Format(time.RFC3339)), 200)
	expect(t, a.record("S-1"), map[string]any{"status": "excused", "timeIn": "", "edited": true})

	history := a.want(a.call(a.admin, "GET", "/api/admin/records/history?date=2026-11-30&staffId="+itoa(staff), nil), 200)
	entry := history.body["rows"].([]any)[0].(map[string]any)
	expect(t, entry, map[string]any{"by": "boss", "reason": "Sick note received"})
	if entry["old"].(map[string]any)["status"] != "not_checked_in" || entry["new"].(map[string]any)["status"] != "excused" {
		t.Fatalf("history old/new wrong: %v", entry)
	}
}

func TestAdminChangeNeedsReasonAndChangesAllOrNothing(t *testing.T) {
	a := newApp(t)
	staff := a.person("S-1", "Sample One", "")
	change := func(ids []int, reason string) result {
		return a.call(a.admin, "POST", "/api/admin/records", map[string]any{"groupId": a.main, "date": "2026-11-30", "staffIds": ids, "status": "absent", "reason": reason})
	}
	a.want(change([]int{staff}, "   "), 400)
	a.want(change([]int{staff, 999999}, "Class trip"), 400)
	expect(t, a.record("S-1"), map[string]any{"status": "not_checked_in", "edited": false})
}

func TestScheduleChangeDoesNotRewriteADayAlreadyUsed(t *testing.T) {
	a := newApp(t)
	a.person("S-1", "Sample One", "1001")
	_, token := a.screen("Front")
	a.want(a.tap(token, newID(), "1001", a.stamp()), 200)
	a.want(a.call(a.admin, "PUT", "/api/admin/groups/"+itoa(a.main), map[string]any{"name": "Staff",
		"settings": settings(map[string]any{"opens": "05:00", "lateAfter": "07:00"})}), 204)
	expect(t, a.record("S-1"), map[string]any{"status": "on_time"})
}

func TestScreenClockDifferenceIsFlagged(t *testing.T) {
	a := newApp(t)
	a.person("S-1", "Sample One", "1001")
	_, token := a.screen("Front")
	wrong := a.clock().Add(-30 * time.Minute).Format(time.RFC3339)
	a.want(a.kiosk(token, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "card", "cardNumber": "1001", "capturedAt": wrong, "sentAt": wrong,
	}), 200)
	expect(t, a.record("S-1"), map[string]any{"clockWarning": true})
}

func TestQuietScreenShowsAsNotUpdated(t *testing.T) {
	a := newApp(t)
	_, token := a.screen("Front")
	stale := func() bool {
		r := a.want(a.call(a.admin, "GET", a.q("/api/admin/today", a.main), nil), 200)
		return r.body["screens"].([]any)[0].(map[string]any)["notUpdated"].(bool)
	}
	a.want(a.kiosk(token, "GET", "/api/kiosk/config", nil), 200)
	if stale() {
		t.Fatal("a screen seen just now must not be marked not updated")
	}
	a.at(7, 16)
	if !stale() {
		t.Fatal("a screen quiet for more than 5 minutes must be marked not updated")
	}
}

func TestRecordsArePagedAndFiltered(t *testing.T) {
	a := newApp(t)
	for i := range 3 {
		a.person("S-"+itoa(i), "Sample "+itoa(i), "")
	}
	r := a.want(a.call(a.admin, "GET", a.q("/api/admin/records?date=2026-11-30&limit=2&offset=2", a.main), nil), 200)
	if r.body["total"] != float64(3) || len(r.body["rows"].([]any)) != 1 {
		t.Fatalf("paging wrong: %s", r.raw)
	}
	r = a.want(a.call(a.admin, "GET", a.q("/api/admin/records?date=2026-11-30&status=late", a.main), nil), 200)
	if r.body["total"] != float64(0) {
		t.Fatalf("filter wrong: %s", r.raw)
	}
}

func TestDuplicateStaffCodeOrCardIsRefused(t *testing.T) {
	a := newApp(t)
	id := a.person("S-1", "Sample One", "1001")
	a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "S-1", "name": "Other", "cardCode": "1002"}), 409)
	a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "S-2", "name": "Other", "cardCode": "1001"}), 409)
	a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "S-2", "name": "Other"}), 400)
	a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "S-2", "name": "Other", "cardCode": "   "}), 400)
	a.want(a.call(a.admin, "PATCH", "/api/admin/staff/"+itoa(id), map[string]any{"cardCode": ""}), 400)
	a.want(a.call(a.admin, "PATCH", "/api/admin/staff/"+itoa(id), map[string]any{"name": "Sample Renamed", "class": "Class B"}), 204)
	listed := a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", a.main), nil), 200)
	if listed.body["total"] != float64(1) {
		t.Fatalf("a refused person must not be half saved: %s", listed.raw)
	}
}

func TestPeopleFieldsCardCodeAndFaceStatus(t *testing.T) {
	a := newApp(t)
	id := a.person("S-1", "Sample One", "1001")
	row := a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", a.main), nil), 200).body["rows"].([]any)[0].(map[string]any)
	expect(t, row, map[string]any{"code": "S-1", "name": "Sample One", "class": "Sample class", "cardCode": "1001", "hasFace": false})

	if err := a.st.Exec(context.Background(), "INSERT INTO face_data (staff_id, template) VALUES ("+itoa(id)+", '\\x0102')"); err != nil {
		t.Fatalf("insert face_data: %v", err)
	}
	row = a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", a.main), nil), 200).body["rows"].([]any)[0].(map[string]any)
	expect(t, row, map[string]any{"hasFace": true})

	_, token := a.screen("Front")
	a.want(a.kiosk(token, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "manual", "staffCode": "S-1",
		"reason": "Forgot card", "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 400)
	expect(t, a.want(a.manual(token, "S-1", "Forgot card", a.stamp()), 200).body, map[string]any{"outcome": "unmatched"})
	expect(t, a.want(a.manual(token, "1001", "Forgot card", a.stamp()), 200).body, map[string]any{"outcome": "recorded", "name": "Sample One"})
}

func validFaceTemplate(seed float64) []byte {
	vec := make([]float64, 128)
	var sum float64
	for i := range vec {
		vec[i] = seed + float64(i+1)*0.01
		sum += vec[i] * vec[i]
	}
	norm := math.Sqrt(sum)
	for i := range vec {
		vec[i] /= norm
	}
	raw, _ := json.Marshal(map[string]any{
		"version": 1, "model": "sface-2021dec", "dim": 128, "embeddings": [][]float64{vec},
	})
	return raw
}

// faceUpload is what the People page sends: the template, and that consent was given.
func faceUpload(seed float64, consent bool) []byte {
	var body map[string]any
	json.Unmarshal(validFaceTemplate(seed), &body)
	body["consent"] = consent
	raw, _ := json.Marshal(body)
	return raw
}

func (a *app) enroll(id int, body []byte) result {
	a.t.Helper()
	return a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(id)+"/face", map[string]string{"Content-Type": "application/json"}, body)
}

func (a *app) staffRow(code string) map[string]any {
	a.t.Helper()
	for _, row := range a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", a.main), nil), 200).body["rows"].([]any) {
		if row.(map[string]any)["code"] == code {
			return row.(map[string]any)
		}
	}
	a.t.Fatalf("no person %s", code)
	return nil
}

// screenFaces returns whose face data a check-in computer is given.
func (a *app) screenFaces(token string) []int {
	a.t.Helper()
	ids := []int{}
	for _, row := range a.want(a.kiosk(token, "GET", "/api/kiosk/faces", nil), 200).body["rows"].([]any) {
		ids = append(ids, int(row.(map[string]any)["staffId"].(float64)))
	}
	return ids
}

func (a *app) faceCheckIn(token string, staffID int) map[string]any {
	a.t.Helper()
	return a.want(a.kiosk(token, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "face", "staffId": staffID, "matchScore": 0.72, "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 200).body
}

func TestFaceDataIsSavedOnlyWithARecordOfConsent(t *testing.T) {
	a := newApp(t)
	id := a.person("S-1", "Sample One", "1001")
	a.want(a.enroll(id, validFaceTemplate(1)), 400)
	a.want(a.enroll(id, faceUpload(1, false)), 400)
	expect(t, a.staffRow("S-1"), map[string]any{"hasFace": false, "faceConsentAt": nil})

	a.want(a.enroll(id, faceUpload(1, true)), 204)
	row := a.staffRow("S-1")
	expect(t, row, map[string]any{"hasFace": true, "faceConsentBy": "boss"})
	when, err := time.Parse(time.RFC3339, row["faceConsentAt"].(string))
	if err != nil || !when.Truncate(time.Second).Equal(a.clock().Truncate(time.Second)) {
		t.Fatalf("consent time = %v (%v), want %v", row["faceConsentAt"], err, a.clock())
	}
}

// Face data saved before consent was recorded stays out of use until an admin records it.
func TestFaceDataWithoutRecordedConsentIsNotUsed(t *testing.T) {
	a := newApp(t)
	_, token := a.screen("Front")
	id := a.person("S-1", "Sample One", "1001")
	other := a.person("S-2", "Sample Two", "1002")
	a.want(a.enroll(id, faceUpload(1, true)), 204)
	if err := a.st.Exec(context.Background(), "UPDATE face_data SET consented_at = NULL, consent_recorded_by = NULL"); err != nil {
		t.Fatal(err)
	}
	expect(t, a.staffRow("S-1"), map[string]any{"hasFace": true, "faceConsentAt": nil})
	if got := a.screenFaces(token); len(got) != 0 {
		t.Fatalf("faces without consent were sent: %v", got)
	}
	expect(t, a.faceCheckIn(token, id), map[string]any{"outcome": "unmatched"})

	path := "/api/admin/staff/" + itoa(id) + "/face/consent"
	a.want(a.call(a.admin, "POST", path, map[string]any{"consent": false}), 400)
	a.want(a.call(a.admin, "POST", "/api/admin/staff/"+itoa(other)+"/face/consent", map[string]any{"consent": true}), 404)
	a.want(a.call(a.admin, "POST", path, map[string]any{"consent": true}), 204)
	first := a.staffRow("S-1")["faceConsentAt"]
	if got := a.screenFaces(token); len(got) != 1 || got[0] != id {
		t.Fatalf("faces after consent = %v, want %d", got, id)
	}
	expect(t, a.faceCheckIn(token, id), map[string]any{"outcome": "recorded"})

	// Confirming again keeps the first record of who and when.
	a.advance(time.Hour)
	a.want(a.call(a.admin, "POST", path, map[string]any{"consent": true}), 204)
	if again := a.staffRow("S-1")["faceConsentAt"]; again != first {
		t.Fatalf("the consent record changed: %v, then %v", first, again)
	}
}

// Decision P-06: face data is deleted when a person leaves.
func TestTurningAPersonOffDeletesTheirFaceData(t *testing.T) {
	a := newApp(t)
	_, token := a.screen("Front")
	id := a.person("S-1", "Sample One", "1001")
	a.want(a.enroll(id, faceUpload(1, true)), 204)
	path := "/api/admin/staff/" + itoa(id)
	a.want(a.call(a.admin, "PATCH", path, map[string]any{"name": "Renamed"}), 204)
	expect(t, a.staffRow("S-1"), map[string]any{"hasFace": true})

	a.want(a.call(a.admin, "PATCH", path, map[string]any{"active": false}), 204)
	expect(t, a.staffRow("S-1"), map[string]any{"hasFace": false, "faceConsentAt": nil})
	if got := a.screenFaces(token); len(got) != 0 {
		t.Fatalf("faces of a person turned off were sent: %v", got)
	}
	a.want(a.enroll(id, faceUpload(1, true)), 409)
	a.want(a.call(a.admin, "PATCH", path, map[string]any{"active": true}), 204)
	expect(t, a.staffRow("S-1"), map[string]any{"hasFace": false})
}

// Data left from before this rule is not swept away by a later edit: the owner decides.
// It cannot be brought into use while the person is off.
func TestOlderDataOfPeopleAlreadyOffIsLeftForTheOwner(t *testing.T) {
	a := newApp(t)
	id := a.person("S-1", "Sample One", "1001")
	a.want(a.enroll(id, faceUpload(1, true)), 204)
	for _, sql := range []string{"UPDATE staff SET active = false", "UPDATE face_data SET consented_at = NULL, consent_recorded_by = NULL"} {
		if err := a.st.Exec(context.Background(), sql); err != nil {
			t.Fatal(err)
		}
	}
	a.want(a.call(a.admin, "PATCH", "/api/admin/staff/"+itoa(id), map[string]any{"name": "Renamed", "active": false}), 204)
	expect(t, a.staffRow("S-1"), map[string]any{"hasFace": true})
	a.want(a.call(a.admin, "POST", "/api/admin/staff/"+itoa(id)+"/face/consent", map[string]any{"consent": true}), 409)
	a.want(a.call(a.admin, "DELETE", "/api/admin/staff/"+itoa(id)+"/face", nil), 204)
	expect(t, a.staffRow("S-1"), map[string]any{"hasFace": false})
}

// The admin lists load more rows as they are scrolled, so one request must be able to
// return every person of a group of about 1,000.
func TestAScrolledListCanReachEveryone(t *testing.T) {
	a := newApp(t)
	for i := 1; i <= 205; i++ {
		a.person("S-"+itoa(i), "Person "+itoa(i), "9"+itoa(1000+i))
	}
	for _, path := range []string{"/api/admin/staff", "/api/admin/records"} {
		body := a.want(a.call(a.admin, "GET", a.q(path, a.main)+"&limit=1000", nil), 200).body
		if rows := body["rows"].([]any); len(rows) != 205 || body["total"] != float64(205) {
			t.Fatalf("%s gave %d of %v rows", path, len(rows), body["total"])
		}
	}
}

// photoFile is a real picture of the given size, as the People page would send it.
func photoFile(width, height int, asPNG bool) []byte {
	img := image.NewRGBA(image.Rect(0, 0, width, height))
	for x := 0; x < width; x++ {
		for y := 0; y < height; y++ {
			img.Set(x, y, color.RGBA{uint8(x), uint8(y), 120, 255})
		}
	}
	var out bytes.Buffer
	if asPNG {
		png.Encode(&out, img)
	} else {
		jpeg.Encode(&out, img, nil)
	}
	return out.Bytes()
}

func (a *app) putPhoto(id int, contentType string, body []byte) result {
	a.t.Helper()
	return a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(id)+"/photo", map[string]string{"Content-Type": contentType}, body)
}

func isPicture(t *testing.T, r result, width, height int) {
	t.Helper()
	if got := r.header.Get("Content-Type"); got != "image/jpeg" {
		t.Fatalf("content type = %q", got)
	}
	config, err := jpeg.DecodeConfig(bytes.NewReader(r.raw))
	if err != nil || config.Width != width || config.Height != height {
		t.Fatalf("picture = %+v, %v; want %dx%d", config, err, width, height)
	}
}

func TestAPersonCanHaveAPhoto(t *testing.T) {
	a := newApp(t)
	id := a.person("S-1", "Sample One", "1001")
	path := "/api/admin/staff/" + itoa(id) + "/photo"
	expect(t, a.staffRow("S-1"), map[string]any{"photo": ""})
	a.want(a.call(a.admin, "GET", path, nil), 404)

	a.want(a.putPhoto(id, "image/png", photoFile(40, 30, true)), 204)
	first, _ := a.staffRow("S-1")["photo"].(string)
	if first == "" {
		t.Fatal("the person list does not say there is a photo")
	}
	isPicture(t, a.want(a.call(a.admin, "GET", path, nil), 200), 40, 30) // kept as JPEG

	// A new photo replaces the old one, and its version changes so screens load it again.
	a.advance(time.Minute)
	a.want(a.putPhoto(id, "image/jpeg", photoFile(20, 20, false)), 204)
	if again := a.staffRow("S-1")["photo"]; again == first {
		t.Fatal("the photo version did not change")
	}
	isPicture(t, a.want(a.call(a.admin, "GET", path, nil), 200), 20, 20)

	a.want(a.call(a.admin, "DELETE", path, nil), 204)
	expect(t, a.staffRow("S-1"), map[string]any{"photo": ""})
	a.want(a.call(a.admin, "GET", path, nil), 404)
}

func TestOnlySafePicturesAreKept(t *testing.T) {
	a := newApp(t)
	id := a.person("S-1", "Sample One", "1001")
	a.want(a.putPhoto(id, "image/jpeg", []byte("not a picture")), 400)
	a.want(a.putPhoto(id, "image/png", []byte("\x89PNG\r\n\x1a\nbroken")), 400)
	a.want(a.putPhoto(id, "image/svg+xml", []byte("<svg xmlns='http://www.w3.org/2000/svg'/>")), 400)
	a.want(a.putPhoto(id, "image/png", photoFile(1700, 4, true)), 400) // too wide
	a.want(a.putPhoto(id, "image/jpeg", make([]byte, (2<<20)+1)), 413)
	a.want(a.putPhoto(999999, "image/jpeg", photoFile(10, 10, false)), 404)

	// Hidden details a camera adds, such as where the picture was taken, are not kept.
	plain := photoFile(10, 10, false)
	note := append([]byte("Exif\x00\x00"), []byte("GPS-SECRET-LOCATION")...)
	tagged := append([]byte{0xFF, 0xD8, 0xFF, 0xE1, 0, byte(len(note) + 2)}, note...)
	tagged = append(tagged, plain[2:]...)
	a.want(a.putPhoto(id, "image/jpeg", tagged), 204)
	kept := a.want(a.call(a.admin, "GET", "/api/admin/staff/"+itoa(id)+"/photo", nil), 200)
	if bytes.Contains(kept.raw, []byte("GPS-SECRET-LOCATION")) {
		t.Fatal("the picture's hidden details were kept")
	}
}

// A check-in screen is told about a photo with the check-in, and can load only photos of
// people of its own group who have checked in today.
func TestACheckInScreenShowsThePhotoOfWhoeverCheckedIn(t *testing.T) {
	a := newApp(t)
	students, staffToken, studentToken := a.twoGroups()
	teacher := int(a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", a.main), nil), 200).body["rows"].([]any)[0].(map[string]any)["id"].(float64))
	student := int(a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", students), nil), 200).body["rows"].([]any)[0].(map[string]any)["id"].(float64))
	a.want(a.putPhoto(teacher, "image/jpeg", photoFile(30, 30, false)), 204)
	a.want(a.putPhoto(student, "image/jpeg", photoFile(30, 30, false)), 204)
	photo := func(token string, id int) result { return a.kiosk(token, "GET", "/api/kiosk/photos/"+itoa(id), nil) }

	a.want(photo(staffToken, teacher), 404) // not checked in yet today
	reply := a.want(a.tap(staffToken, newID(), "1001", a.stamp()), 200).body
	version := a.staffRow("T-1")["photo"]
	expect(t, reply, map[string]any{"outcome": "recorded", "staffId": itoa(teacher), "photo": version})
	isPicture(t, a.want(photo(staffToken, teacher), 200), 30, 30)
	recent := a.want(a.kiosk(staffToken, "GET", "/api/kiosk/recent", nil), 200).body["rows"].([]any)
	expect(t, recent[0].(map[string]any), map[string]any{"staffId": itoa(teacher), "photo": version})

	a.want(photo(studentToken, teacher), 404) // another group's screen
	a.want(photo(staffToken, student), 404)
	a.want(photo("not-a-token", teacher), 401)
	a.advance(48 * time.Hour)
	a.want(photo(staffToken, teacher), 404) // checked in on an earlier day only
}

func TestTurningAPersonOffDeletesTheirPhoto(t *testing.T) {
	a := newApp(t)
	id := a.person("S-1", "Sample One", "1001")
	a.want(a.putPhoto(id, "image/jpeg", photoFile(10, 10, false)), 204)
	path := "/api/admin/staff/" + itoa(id)
	a.want(a.call(a.admin, "PATCH", path, map[string]any{"active": false}), 204)
	expect(t, a.staffRow("S-1"), map[string]any{"photo": ""})
	a.want(a.putPhoto(id, "image/jpeg", photoFile(10, 10, false)), 409)
	a.want(a.call(a.admin, "PATCH", path, map[string]any{"active": true}), 204)
	expect(t, a.staffRow("S-1"), map[string]any{"photo": ""})
}

func TestNoFaceDataIsSentWhenFaceIsOff(t *testing.T) {
	a := newApp(t)
	_, token := a.screen("Front")
	id := a.person("S-1", "Sample One", "1001")
	a.want(a.enroll(id, faceUpload(1, true)), 204)
	if got := a.screenFaces(token); len(got) != 1 {
		t.Fatalf("faces = %v, want one", got)
	}
	a.want(a.call(a.admin, "PUT", "/api/admin/groups/"+itoa(a.main), map[string]any{
		"name": "Staff", "settings": settings(map[string]any{"showFace": false}),
	}), 204)
	if got := a.screenFaces(token); len(got) != 0 {
		t.Fatalf("faces were sent with Face off: %v", got)
	}
}

func TestFaceDataUploadAndDelete(t *testing.T) {
	a := newApp(t)
	id := a.person("S-1", "Sample One", "1001")

	a.want(a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(id)+"/face", map[string]string{"Content-Type": "application/json"}, nil), 400)
	a.want(a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(id)+"/face", map[string]string{"Content-Type": "image/jpeg"}, []byte("not-a-template")), 400)
	a.want(a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(id)+"/face", map[string]string{"Content-Type": "application/json"}, make([]byte, (64<<10)+1)), 413)
	a.want(a.call(a.admin, "PUT", "/api/admin/staff/"+itoa(id)+"/face", map[string]any{
		"version": 1, "model": "sface-2021dec", "dim": 128, "embeddings": [][]float64{make([]float64, 128)},
	}), 400)
	a.want(a.do(a.admin, "PUT", "/api/admin/staff/999999/face", map[string]string{"Content-Type": "application/json"}, faceUpload(1, true)), 404)
	a.want(a.call(a.admin, "DELETE", "/api/admin/staff/999999/face", nil), 404)

	a.want(a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(id)+"/face", map[string]string{"Content-Type": "application/json"}, faceUpload(1, true)), 204)
	row := a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", a.main), nil), 200).body["rows"].([]any)[0].(map[string]any)
	expect(t, row, map[string]any{"hasFace": true})

	a.want(a.call(a.admin, "DELETE", "/api/admin/staff/"+itoa(id)+"/face", nil), 204)
	row = a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", a.main), nil), 200).body["rows"].([]any)[0].(map[string]any)
	expect(t, row, map[string]any{"hasFace": false})
}

func TestFaceCheckInAndKioskFaces(t *testing.T) {
	a := newApp(t)
	students, staffToken, studentToken := a.twoGroups()
	teacherID := int(a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", a.main), nil), 200).body["rows"].([]any)[0].(map[string]any)["id"].(float64))
	studentID := int(a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", students), nil), 200).body["rows"].([]any)[0].(map[string]any)["id"].(float64))
	noFaceID := a.person("T-2", "No Face Teacher", "1002")

	a.want(a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(teacherID)+"/face", map[string]string{"Content-Type": "application/json"}, faceUpload(1, true)), 204)
	a.want(a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(studentID)+"/face", map[string]string{"Content-Type": "application/json"}, faceUpload(2, true)), 204)

	a.want(a.kiosk("not-a-token", "GET", "/api/kiosk/faces", nil), 401)
	faces := a.want(a.kiosk(staffToken, "GET", "/api/kiosk/faces", nil), 200).body["rows"].([]any)
	if len(faces) != 1 || int(faces[0].(map[string]any)["staffId"].(float64)) != teacherID {
		t.Fatalf("staff faces = %v, want only teacher %d", faces, teacherID)
	}

	// Valid face check-in records attendance.
	r := a.want(a.kiosk(staffToken, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "face", "staffId": teacherID, "matchScore": 0.72, "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 200)
	expect(t, r.body, map[string]any{"outcome": "recorded", "name": "Sample Teacher", "status": "on_time"})
	expect(t, a.record("T-1"), map[string]any{"status": "on_time", "method": "face"})

	today := a.want(a.call(a.admin, "GET", a.q("/api/admin/today", a.main), nil), 200).body
	if today["methods"].(map[string]any)["face"] != float64(1) {
		t.Fatalf("today methods = %v", today["methods"])
	}

	// Person without face data is unmatched; cross-group face ID is unmatched; bad score is 400.
	expect(t, a.want(a.kiosk(staffToken, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "face", "staffId": noFaceID, "matchScore": 0.72, "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 200).body, map[string]any{"outcome": "unmatched"})
	expect(t, a.want(a.kiosk(staffToken, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "face", "staffId": studentID, "matchScore": 0.72, "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 200).body, map[string]any{"outcome": "unmatched"})
	a.want(a.kiosk(staffToken, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "face", "staffId": teacherID, "matchScore": 0.2, "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 400)

	// Turning showFace off refuses face events with 422.
	a.want(a.call(a.admin, "PUT", "/api/admin/groups/"+itoa(students), map[string]any{
		"name": "Students", "settings": settings(map[string]any{"showFace": false}),
	}), 204)
	a.want(a.kiosk(studentToken, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "face", "staffId": studentID, "matchScore": 0.72, "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 422)
}

// picture returns bytes that start like a PNG file; the number makes each one different.
func picture(n byte) []byte { return append([]byte("\x89PNG\r\n\x1a\n"), n, 0, 0, 0, 0, 0, 0, 0) }

func (a *app) upload(body []byte) result {
	a.t.Helper()
	return a.do(a.admin, "POST", a.q("/api/admin/banners", a.main), map[string]string{"Content-Type": "image/png"}, body)
}

// screenBanners returns the banner ids a check-in screen is told to show, in order.
func (a *app) screenBanners(token string) []int {
	a.t.Helper()
	r := a.want(a.kiosk(token, "GET", "/api/kiosk/config", nil), 200)
	ids := []int{}
	for _, v := range r.body["banners"].([]any) {
		ids = append(ids, int(v.(float64)))
	}
	return ids
}

func TestBannersAcceptImagesOnly(t *testing.T) {
	a := newApp(t)
	_, token := a.screen("Front")
	a.want(a.upload([]byte("<svg onload=alert(1)></svg>")), 400)
	a.want(a.upload(append(picture(1), make([]byte, 6<<20)...)), 413)
	if ids := a.screenBanners(token); len(ids) != 0 {
		t.Fatalf("a refused upload was kept: %v", ids)
	}
}

func TestSeveralBannersShowInUploadOrderAndAreRemovedOneByOne(t *testing.T) {
	a := newApp(t)
	_, token := a.screen("Front")
	first := int(a.want(a.upload(picture(1)), 201).body["id"].(float64))
	second := int(a.want(a.upload(picture(2)), 201).body["id"].(float64))
	if ids := a.screenBanners(token); !slices.Equal(ids, []int{first, second}) {
		t.Fatalf("screen banners = %v, want [%d %d]", ids, first, second)
	}
	for id, want := range map[int][]byte{first: picture(1), second: picture(2)} {
		got := a.want(a.kiosk(token, "GET", "/api/kiosk/banners/"+itoa(id), nil), 200)
		if got.header.Get("Content-Type") != "image/png" || !bytes.Equal(got.raw, want) {
			t.Fatalf("banner %d served differently from what was uploaded", id)
		}
	}
	a.want(a.call(a.admin, "DELETE", "/api/admin/banners/"+itoa(first), nil), 204)
	a.want(a.call(a.admin, "DELETE", "/api/admin/banners/"+itoa(first), nil), 404)
	a.want(a.kiosk(token, "GET", "/api/kiosk/banners/"+itoa(first), nil), 404)
	if ids := a.screenBanners(token); !slices.Equal(ids, []int{second}) {
		t.Fatalf("screen banners after removal = %v", ids)
	}
	listed := a.want(a.call(a.admin, "GET", a.q("/api/admin/banners", a.main), nil), 200)
	if len(listed.body["rows"].([]any)) != 1 || listed.body["max"] != float64(10) {
		t.Fatalf("admin list wrong: %s", listed.raw)
	}
}

func TestAtMostTenBannersEvenWhenSentTogether(t *testing.T) {
	a := newApp(t)
	statuses := make(chan int, 14)
	for i := range 14 {
		go func() { statuses <- a.upload(picture(byte(i))).status }()
	}
	count := map[int]int{}
	for range 14 {
		count[<-statuses]++
	}
	if count[201] != 10 || count[409] != 4 {
		t.Fatalf("results = %v, want ten 201 and four 409", count)
	}
}

func TestBannersNeedSignInOrAnApprovedScreen(t *testing.T) {
	a := newApp(t)
	id := int(a.want(a.upload(picture(1)), 201).body["id"].(float64))
	a.want(a.call(&http.Client{}, "GET", "/api/admin/banners/"+itoa(id), nil), 401)
	a.want(a.kiosk("not-a-real-code", "GET", "/api/kiosk/banners/"+itoa(id), nil), 401)
}

// appCode is what the password app shows right now.
func (a *app) appCode(secret []byte) string { return totp.Code(secret, a.clock()) }

// connect is what a new computer does with a rotating code: the group's screen name and the code.
func (a *app) connect(name, code string) result {
	a.t.Helper()
	return a.call(&http.Client{}, "POST", "/api/connect", map[string]any{"name": name, "code": code})
}

// wrongCode differs from the real one in its first digit.
func wrongCode(real string) string { return string('0'+(real[0]-'0'+1)%10) + real[1:] }

func (a *app) computers(group int) []any {
	a.t.Helper()
	return a.want(a.call(a.admin, "GET", a.q("/api/admin/devices", group), nil), 200).body["rows"].([]any)
}

func TestEveryInstallationStartsWithOneGroup(t *testing.T) {
	a := newApp(t)
	list := a.groups()
	if len(list) != 1 {
		t.Fatalf("groups = %v", list)
	}
	expect(t, list[0], map[string]any{"name": "Staff", "hasKey": false})
}

func TestGroupCanStartFromDefaultManualOrCopy(t *testing.T) {
	a := newApp(t)
	byDefault := a.newGroup(map[string]any{"name": "Visitors", "from": "default"})
	expect(t, a.group(byDefault)["settings"].(map[string]any), map[string]any{"lateAfter": "07:30", "idleSeconds": float64(45), "allowCard": true})

	manual := a.newGroup(map[string]any{"name": "Students", "from": "manual",
		"settings": settings(map[string]any{"lateAfter": "06:45", "allowManual": false, "idleSeconds": 20})})
	expect(t, a.group(manual)["settings"].(map[string]any), map[string]any{"lateAfter": "06:45", "allowManual": false, "idleSeconds": float64(20)})

	a.want(a.do(a.admin, "POST", a.q("/api/admin/banners", manual), map[string]string{"Content-Type": "image/png"}, picture(7)), 201)
	a.personIn(manual, "ST-1", "Sample Student", "5001")
	a.makeKey(manual)
	copied := a.newGroup(map[string]any{"name": "Club", "from": "copy", "copyFrom": manual})
	expect(t, a.group(copied)["settings"].(map[string]any), map[string]any{"lateAfter": "06:45", "idleSeconds": float64(20)})
	expect(t, a.group(copied), map[string]any{"hasKey": false, "people": float64(0), "banners": float64(1)})

	// Changing the original afterwards leaves the copy alone.
	a.want(a.call(a.admin, "PUT", "/api/admin/groups/"+itoa(manual), map[string]any{"name": "Students", "settings": settings(nil)}), 204)
	expect(t, a.group(copied)["settings"].(map[string]any), map[string]any{"lateAfter": "06:45"})
}

func TestBadGroupsAreRefused(t *testing.T) {
	a := newApp(t)
	create := func(body map[string]any) result { return a.call(a.admin, "POST", "/api/admin/groups", body) }
	a.want(create(map[string]any{"name": " staff ", "from": "default"}), 409)
	a.want(create(map[string]any{"name": "X", "from": "magic"}), 400)
	a.want(create(map[string]any{"name": "X", "from": "copy", "copyFrom": 999}), 404)
	a.want(create(map[string]any{"name": "X", "from": "manual"}), 400)
	for _, bad := range []map[string]any{
		{"allowCard": false, "allowManual": false}, {"idleSeconds": 5}, {"idleSeconds": 601},
		{"lateAfter": "17:00"}, {"opens": "7:00"},
	} {
		a.want(create(map[string]any{"name": "X", "from": "manual", "settings": settings(bad)}), 400)
	}
	if len(a.groups()) != 1 {
		t.Fatal("a refused group was saved")
	}
}

func TestOneRotatingKeyConnectsSeveralComputers(t *testing.T) {
	a := newApp(t)
	made := a.makeKey(a.main)
	link, _ := made["setupLink"].(string)
	if !strings.HasPrefix(link, "otpauth://totp/Maitreyawira%20Attendance%20System:Staff?") {
		t.Fatalf("rotating key reply: %v", made)
	}
	secret := a.rotating(a.main)
	code := a.appCode(secret)
	first := a.want(a.connect(" STAFF ", code[:3]+" "+code[3:]), 200)
	expect(t, first.body, map[string]any{"screen": "Staff"})
	a.want(a.connect("Staff", code), 403) // each code works once
	a.advance(30 * time.Second)
	second := a.want(a.connect("Staff", a.appCode(secret)), 200)
	for _, r := range []result{first, second} {
		a.want(a.kiosk(r.body["token"].(string), "GET", "/api/kiosk/config", nil), 200)
	}
	// Removing one computer leaves the other working.
	a.want(a.call(a.admin, "POST", "/api/admin/devices/"+itoa(int(first.body["computerId"].(float64)))+"/revoke", nil), 204)
	a.want(a.kiosk(first.body["token"].(string), "GET", "/api/kiosk/config", nil), 401)
	a.want(a.kiosk(second.body["token"].(string), "GET", "/api/kiosk/config", nil), 200)
	if n := len(a.computers(a.main)); n != 2 {
		t.Fatalf("computers listed = %d, want 2", n)
	}
}

func TestOneCodeCannotConnectTwoComputersAtTheSameMoment(t *testing.T) {
	a := newApp(t)
	secret := a.rotating(a.main)
	code := a.appCode(secret)
	statuses := make(chan int, 5)
	for range 5 {
		go func() { statuses <- a.connect("Staff", code).status }()
	}
	count := map[int]int{}
	for range 5 {
		count[<-statuses]++
	}
	if count[200] != 1 || len(a.computers(a.main)) != 1 {
		t.Fatalf("results = %v, computers = %d", count, len(a.computers(a.main)))
	}
}

func TestWrongCodesLockThatGroupOnly(t *testing.T) {
	a := newApp(t)
	other := a.newGroup(map[string]any{"name": "Students", "from": "default"})
	secret, otherSecret := a.rotating(a.main), a.rotating(other)
	old := a.appCode(secret)
	a.advance(90 * time.Second)
	a.want(a.connect("Staff", old), 403)
	bad := wrongCode(a.appCode(secret))
	statuses := make(chan int, 20)
	for range 20 {
		go func() { statuses <- a.connect("Staff", bad).status }()
	}
	count := map[int]int{}
	for range 20 {
		count[<-statuses]++
	}
	// One wrong try was already used by the old code.
	if count[403] != 4 || count[429] != 16 {
		t.Fatalf("results = %v, want four 403 and sixteen 429", count)
	}
	a.want(a.connect("Staff", a.appCode(secret)), 429)
	a.want(a.connect("Students", a.appCode(otherSecret)), 200)
	a.advance(15*time.Minute + time.Second)
	a.want(a.connect("Staff", a.appCode(secret)), 200)
}

// Rotating codes are the only way to connect a computer: there is no long manual key.
func TestThereIsNoManualScreenKey(t *testing.T) {
	a := newApp(t)
	made := a.makeKey(a.main)
	if made["key"] != nil {
		t.Fatalf("a manual key was handed out: %v", made)
	}
	a.want(a.call(a.admin, "POST", "/api/admin/groups/"+itoa(a.main)+"/key", map[string]any{"type": "manual"}), 400)
	a.want(a.call(&http.Client{}, "POST", "/api/connect", map[string]any{"key": strings.Repeat("a", 64)}), 400)
}

func TestMultipleKeysPerGroupAndRevocation(t *testing.T) {
	a := newApp(t)
	made1 := a.want(a.call(a.admin, "POST", "/api/admin/groups/"+itoa(a.main)+"/key", map[string]any{"label": "Alice"}), 201).body
	s1, err := base32.StdEncoding.WithPadding(base32.NoPadding).DecodeString(made1["setupKey"].(string))
	if err != nil {
		t.Fatalf("decode key1: %v", err)
	}
	if link, _ := made1["setupLink"].(string); !strings.Contains(link, "Alice") {
		t.Fatalf("labeled setupLink = %q", link)
	}
	token1 := a.want(a.connect("Staff", a.appCode(s1)), 200).body["token"].(string)

	made2 := a.want(a.call(a.admin, "POST", "/api/admin/groups/"+itoa(a.main)+"/key", map[string]any{"label": "Bob"}), 201).body
	s2, err := base32.StdEncoding.WithPadding(base32.NoPadding).DecodeString(made2["setupKey"].(string))
	if err != nil {
		t.Fatalf("decode key2: %v", err)
	}
	a.advance(30 * time.Second)
	// Both active keys work simultaneously without replacing each other.
	a.want(a.connect("Staff", a.appCode(s1)), 200)
	a.want(a.connect("Staff", a.appCode(s2)), 200)

	listed := a.want(a.call(a.admin, "GET", "/api/admin/groups/"+itoa(a.main)+"/keys", nil), 200).body["rows"].([]any)
	if len(listed) != 2 {
		t.Fatalf("listed keys = %d, want 2: %v", len(listed), listed)
	}
	for _, rawKey := range listed {
		km := rawKey.(map[string]any)
		if _, hasSecret := km["totpSecret"]; hasSecret {
			t.Fatalf("key list exposed secret: %v", km)
		}
	}

	// Revoking key 1 stops only key 1; key 2 and already-connected computers stay working.
	id1 := int(made1["id"].(float64))
	id2 := int(made2["id"].(float64))
	a.want(a.call(a.admin, "POST", "/api/admin/groups/"+itoa(a.main)+"/keys/"+itoa(id1)+"/revoke", nil), 204)
	a.advance(30 * time.Second)
	a.want(a.connect("Staff", a.appCode(s1)), 403)
	a.want(a.connect("Staff", a.appCode(s2)), 200)
	a.want(a.kiosk(token1, "GET", "/api/kiosk/config", nil), 200)
	expect(t, a.group(a.main), map[string]any{"hasKey": true})

	// Revoking the last active key sets hasKey to false.
	a.want(a.call(a.admin, "POST", "/api/admin/groups/"+itoa(a.main)+"/keys/"+itoa(id2)+"/revoke", nil), 204)
	a.advance(30 * time.Second)
	a.want(a.connect("Staff", a.appCode(s2)), 403)
	expect(t, a.group(a.main), map[string]any{"hasKey": false})
}

func TestUnknownGroupsAndGroupsWithoutAKeyAnswerAlike(t *testing.T) {
	a := newApp(t)
	unknown := a.want(a.connect("Nowhere", "123456"), 403)
	keyless := a.want(a.connect("Staff", "123456"), 403)
	if string(unknown.raw) != string(keyless.raw) {
		t.Fatalf("answers differ: %s vs %s", unknown.raw, keyless.raw)
	}
	a.want(a.connect("Staff", "12345"), 400)
}

func TestOnlyAdminsCanMakeGroupsAndKeys(t *testing.T) {
	a := newApp(t)
	for _, client := range []*http.Client{{}, a.signIn("guard", approverPassword)} {
		for _, path := range []string{"/api/admin/groups", "/api/admin/groups/" + itoa(a.main) + "/key"} {
			if r := a.call(client, "POST", path, map[string]any{"name": "x", "from": "default"}); r.status != 401 && r.status != 403 {
				t.Fatalf("%s = %d", path, r.status)
			}
		}
	}
}

// twoGroups gives each group a person with a card and one connected computer.
func (a *app) twoGroups() (students int, staffToken, studentToken string) {
	a.t.Helper()
	students = a.newGroup(map[string]any{"name": "Students", "from": "manual",
		"settings": settings(map[string]any{"lateAfter": "07:00", "allowManual": false})})
	a.person("T-1", "Sample Teacher", "1001")
	a.personIn(students, "ST-1", "Sample Student", "5001")
	_, staffToken = a.screen("staff")
	_, studentToken = a.computer(students)
	return students, staffToken, studentToken
}

func TestEachGroupHasItsOwnPeopleAndRecords(t *testing.T) {
	a := newApp(t)
	students, staffToken, studentToken := a.twoGroups()
	// A teacher's card on a student screen is not accepted, and the other way round.
	expect(t, a.want(a.tap(studentToken, newID(), "1001", a.stamp()), 200).body, map[string]any{"outcome": "unmatched"})
	expect(t, a.want(a.tap(staffToken, newID(), "1001", a.stamp()), 200).body, map[string]any{"outcome": "recorded", "status": "on_time"})
	// The same moment is late for students, whose rules differ.
	expect(t, a.want(a.tap(studentToken, newID(), "5001", a.stamp()), 200).body, map[string]any{"outcome": "recorded", "status": "late"})
	expect(t, a.record("T-1"), map[string]any{"status": "on_time"})
	expect(t, a.recordIn(students, "ST-1"), map[string]any{"status": "late"})

	for group, want := range map[int]map[string]float64{a.main: {"registered": 1, "unmatched": 0}, students: {"registered": 1, "unmatched": 1}} {
		today := a.want(a.call(a.admin, "GET", a.q("/api/admin/today", group), nil), 200).body
		if today["registered"] != want["registered"] || today["unmatched"] != want["unmatched"] || len(today["screens"].([]any)) != 1 {
			t.Fatalf("group %d today = %v", group, today)
		}
		list := a.want(a.call(a.admin, "GET", a.q("/api/admin/staff", group), nil), 200)
		if list.body["total"] != float64(1) {
			t.Fatalf("group %d staff list = %s", group, list.raw)
		}
	}
	recent := a.want(a.kiosk(staffToken, "GET", "/api/kiosk/recent", nil), 200).body["rows"].([]any)
	if len(recent) != 1 || recent[0].(map[string]any)["name"] != "Sample Teacher" {
		t.Fatalf("staff screen shows %v", recent)
	}
}

func TestAdminCannotChangeAnotherGroupsPersonByMistake(t *testing.T) {
	a := newApp(t)
	students := a.newGroup(map[string]any{"name": "Students", "from": "default"})
	teacher := a.person("T-1", "Sample Teacher", "")
	student := a.personIn(students, "ST-1", "Sample Student", "")
	a.want(a.call(a.admin, "POST", "/api/admin/records", map[string]any{"groupId": students, "date": "2026-11-30",
		"staffIds": []int{student, teacher}, "status": "absent", "reason": "Trip"}), 400)
	expect(t, a.recordIn(students, "ST-1"), map[string]any{"status": "not_checked_in"})
	expect(t, a.record("T-1"), map[string]any{"status": "not_checked_in"})
}

func TestEachScreenGetsItsGroupsSettingsAndBannersOnly(t *testing.T) {
	a := newApp(t)
	students, staffToken, studentToken := a.twoGroups()
	banner := int(a.want(a.upload(picture(1)), 201).body["id"].(float64))
	config := a.want(a.kiosk(studentToken, "GET", "/api/kiosk/config", nil), 200).body
	expect(t, config, map[string]any{"screen": "Students"})
	expect(t, config["settings"].(map[string]any), map[string]any{"lateAfter": "07:00", "allowManual": false})
	if len(config["banners"].([]any)) != 0 {
		t.Fatalf("students see staff banners: %v", config)
	}
	a.want(a.kiosk(studentToken, "GET", "/api/kiosk/banners/"+itoa(banner), nil), 404)
	a.want(a.kiosk(staffToken, "GET", "/api/kiosk/banners/"+itoa(banner), nil), 200)
	// A method switched off for the group is refused for good, so a saved tap is not retried for ever.
	a.want(a.manual(studentToken, "5001", "Forgot card", a.stamp()), 422)
	expect(t, a.recordIn(students, "ST-1"), map[string]any{"status": "not_checked_in"})
}

func TestAdminRequestsMustNameAGroup(t *testing.T) {
	a := newApp(t)
	for _, path := range []string{"today", "records", "staff", "devices", "banners"} {
		a.want(a.call(a.admin, "GET", "/api/admin/"+path, nil), 400)
		a.want(a.call(a.admin, "GET", "/api/admin/"+path+"?group=999", nil), 404)
	}
}

const screenPassword = "test-screen-admin-pass-1"

func TestWholeAdminNeedsAllThreeFields(t *testing.T) {
	a := newApp(t)
	if !regexp.MustCompile(`^[0-9a-f]{64}$`).MatchString(a.master) {
		t.Fatalf("manual admin password = %d characters", len(a.master))
	}
	login := func(body map[string]any) result { return a.call(&http.Client{}, "POST", "/api/auth/login", body) }
	two := a.want(login(map[string]any{"username": "boss", "password": adminPassword}), 401)
	wrong := a.want(login(map[string]any{"username": "boss", "password": adminPassword, "masterPassword": strings.Repeat("0", 64)}), 401)
	badPassword := a.want(login(map[string]any{"username": "boss", "password": "wrong-password-123", "masterPassword": a.master}), 401)
	if string(two.raw) != string(wrong.raw) || string(two.raw) != string(badPassword.raw) {
		t.Fatal("the answer reveals which of the three fields was wrong")
	}
	r := a.want(login(map[string]any{"username": "boss", "password": adminPassword,
		"masterPassword": strings.ToUpper(a.master[:32]) + " " + a.master[32:]}), 200)
	expect(t, r.body, map[string]any{"role": "admin"})
}

// screenAdmin makes an account that manages only one group, and signs it in.
func (a *app) screenAdmin(name string, group int) *http.Client {
	a.t.Helper()
	r := a.want(a.call(a.admin, "POST", "/api/admin/users", map[string]any{"username": name, "role": "screen_admin", "password": screenPassword, "groupId": group}), 201)
	if r.body["masterPassword"] != nil {
		a.t.Fatal("a screen admin must not get a manual admin password")
	}
	// A screen admin signs in with the screen's name, not an admin name.
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar}
	a.want(a.call(client, "POST", "/api/auth/login", map[string]any{"screenName": a.group(group)["name"], "password": screenPassword}), 200)
	return client
}

func TestScreenAdminManagesOnlyTheirOwnGroup(t *testing.T) {
	a := newApp(t)
	students := a.newGroup(map[string]any{"name": "Students", "from": "default"})
	teacher := a.person("T-1", "Sample Teacher", "")
	student := a.personIn(students, "ST-1", "Sample Student", "")
	teacherComputer, _ := a.screen("staff")
	teacherBanner := int(a.want(a.upload(picture(1)), 201).body["id"].(float64))
	c := a.screenAdmin("studentlead", students)

	// Their own group works.
	for _, path := range []string{"today", "records", "staff", "devices", "banners"} {
		a.want(a.call(c, "GET", a.q("/api/admin/"+path, students), nil), 200)
	}
	a.want(a.call(c, "PUT", "/api/admin/groups/"+itoa(students), map[string]any{"name": "Students", "settings": settings(map[string]any{"lateAfter": "07:00"})}), 204)
	a.want(a.call(c, "POST", "/api/admin/groups/"+itoa(students)+"/key", map[string]any{}), 201)
	a.want(a.call(c, "POST", "/api/admin/records", map[string]any{"groupId": students, "date": "2026-11-30", "staffIds": []int{student}, "status": "excused", "reason": "Note"}), 200)
	listed := a.want(a.call(c, "GET", "/api/admin/groups", nil), 200).body["rows"].([]any)
	if len(listed) != 1 || listed[0].(map[string]any)["name"] != "Students" {
		t.Fatalf("a screen admin sees %v", listed)
	}

	// Everything belonging to another group, or to the whole institution, is refused.
	refused := []struct {
		method, path string
		body         any
	}{
		{"GET", a.q("/api/admin/today", a.main), nil},
		{"GET", a.q("/api/admin/records", a.main), nil},
		{"GET", a.q("/api/admin/analytics", a.main), nil},
		{"GET", a.q("/api/admin/analytics/export", a.main), nil},
		{"GET", a.q("/api/admin/staff", a.main), nil},
		{"GET", a.q("/api/admin/devices", a.main), nil},
		{"GET", a.q("/api/admin/banners", a.main), nil},
		{"GET", "/api/admin/records/history?date=2026-11-30&staffId=" + itoa(teacher), nil},
		{"POST", "/api/admin/records", map[string]any{"groupId": a.main, "date": "2026-11-30", "staffIds": []int{teacher}, "status": "absent", "reason": "x"}},
		{"POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "T-9", "name": "Intruder", "cardCode": "9999"}},
		{"PATCH", "/api/admin/staff/" + itoa(teacher), map[string]any{"name": "Changed"}},
		{"PUT", "/api/admin/staff/" + itoa(teacher) + "/face", map[string]any{"face": "bytes"}},
		{"DELETE", "/api/admin/staff/" + itoa(teacher) + "/face", nil},
		{"GET", "/api/admin/staff/" + itoa(teacher) + "/photo", nil},
		{"DELETE", "/api/admin/staff/" + itoa(teacher) + "/photo", nil},
		{"GET", a.q("/api/admin/analytics/csv?dataset=attendance", a.main), nil},
		{"POST", "/api/admin/staff/" + itoa(teacher) + "/face/consent", map[string]any{"consent": true}},
		{"PUT", "/api/admin/groups/" + itoa(a.main), map[string]any{"name": "Taken", "settings": settings(nil)}},
		{"GET", "/api/admin/groups/" + itoa(a.main) + "/keys", nil},
		{"POST", "/api/admin/groups/" + itoa(a.main) + "/key", map[string]any{}},
		{"POST", "/api/admin/groups/" + itoa(a.main) + "/keys/1/revoke", nil},
		{"POST", "/api/admin/devices/" + itoa(teacherComputer) + "/revoke", nil},
		{"GET", "/api/admin/banners/" + itoa(teacherBanner), nil},
		{"DELETE", "/api/admin/banners/" + itoa(teacherBanner), nil},
		{"POST", "/api/admin/groups", map[string]any{"name": "New", "from": "default"}},
		{"PUT", "/api/admin/institution", map[string]any{"timezone": "Asia/Tokyo"}},
		{"GET", "/api/admin/users", nil},
		{"POST", "/api/admin/users", map[string]any{"username": "sneaky", "role": "admin", "password": screenPassword}},
	}
	for _, r := range refused {
		if got := a.call(c, r.method, r.path, r.body); got.status != 403 {
			t.Errorf("%s %s = %d, want 403: %s", r.method, r.path, got.status, got.raw)
		}
	}
	expect(t, a.record("T-1"), map[string]any{"name": "Sample Teacher", "status": "not_checked_in"})
}

func TestScreenAdminCannotOpenFromAnotherGroupsScreen(t *testing.T) {
	a := newApp(t)
	students := a.newGroup(map[string]any{"name": "Students", "from": "default"})
	a.screenAdmin("studentlead", students)
	_, staffToken := a.screen("staff")
	_, studentToken := a.computer(students)
	login := func(token string) int {
		return a.kiosk(token, "POST", "/api/auth/login", map[string]any{"screenName": "Students", "password": screenPassword}).status
	}
	if got := login(staffToken); got != 403 {
		t.Fatalf("from a staff screen = %d, want 403", got)
	}
	if got := login(studentToken); got != 200 {
		t.Fatalf("from their own screen = %d, want 200", got)
	}
}

func TestScreenAdminSignsInWithTheScreenName(t *testing.T) {
	a := newApp(t)
	a.screenAdmin("stafflead", a.main)
	login := func(body map[string]any) result { return a.call(&http.Client{}, "POST", "/api/auth/login", body) }
	r := a.want(login(map[string]any{"screenName": " STAFF ", "password": screenPassword}), 200)
	expect(t, r.body, map[string]any{"role": "screen_admin", "username": "stafflead"})
	byName := a.want(login(map[string]any{"username": "stafflead", "password": screenPassword}), 401)
	unknown := a.want(login(map[string]any{"screenName": "Nowhere", "password": screenPassword}), 401)
	if string(byName.raw) != string(unknown.raw) {
		t.Fatalf("answers differ: %s vs %s", byName.raw, unknown.raw)
	}
	// A whole admin cannot use the screen form.
	a.want(login(map[string]any{"screenName": "Staff", "password": adminPassword}), 401)
}

func TestEachScreenGroupHasOneScreenAdmin(t *testing.T) {
	a := newApp(t)
	a.screenAdmin("first", a.main)
	second := map[string]any{"username": "second", "role": "screen_admin", "password": screenPassword, "groupId": a.main}
	a.want(a.call(a.admin, "POST", "/api/admin/users", second), 409)
	for _, row := range a.want(a.call(a.admin, "GET", "/api/admin/users", nil), 200).body["rows"].([]any) {
		if u := row.(map[string]any); u["username"] == "first" {
			a.want(a.call(a.admin, "POST", "/api/admin/users/"+itoa(int(u["id"].(float64)))+"/disable", nil), 204)
		}
	}
	a.want(a.call(a.admin, "POST", "/api/admin/users", second), 201)
}

func TestWholeAdminManagesAccounts(t *testing.T) {
	a := newApp(t)
	create := func(body map[string]any) result { return a.call(a.admin, "POST", "/api/admin/users", body) }
	a.want(create(map[string]any{"username": "nogroup", "role": "screen_admin", "password": screenPassword}), 400)
	a.want(create(map[string]any{"username": "short", "role": "admin", "password": "short"}), 400)
	made := a.want(create(map[string]any{"username": "second", "role": "admin", "password": screenPassword}), 201)
	if len(made.body["masterPassword"].(string)) != 64 {
		t.Fatalf("a new whole admin needs a manual admin password: %s", made.raw)
	}
	a.want(create(map[string]any{"username": "second", "role": "admin", "password": screenPassword}), 409)
	lead := a.screenAdmin("lead", a.main)
	var leadID, bossID int
	for _, row := range a.want(a.call(a.admin, "GET", "/api/admin/users", nil), 200).body["rows"].([]any) {
		u := row.(map[string]any)
		switch u["username"] {
		case "lead":
			leadID = int(u["id"].(float64))
		case "boss":
			bossID = int(u["id"].(float64))
		}
	}
	a.want(a.call(a.admin, "POST", "/api/admin/users/"+itoa(bossID)+"/disable", nil), 400) // not yourself
	a.want(a.call(a.admin, "POST", "/api/admin/users/"+itoa(leadID)+"/disable", nil), 204)
	a.want(a.call(lead, "GET", a.q("/api/admin/today", a.main), nil), 401)
}

func TestUnknownPageIsARealNotFound(t *testing.T) {
	a := newApp(t)
	// Admin panels are addressed as /admin/{screen}/{panel}. The older short addresses still load.
	for _, path := range []string{"/", "/checkin", "/admin", "/admin/attendance", "/admin/analytics", "/admin/institution",
		"/admin/staff/today", "/admin/students-test/attendance", "/admin/staff/analytics", "/admin/staff-2/people", "/admin/staff/data", "/admin/staff/report", "/admin/report",
		"/admin/%E8%80%81%E5%B8%88/settings", "/admin/staff/screens"} {
		a.want(a.call(&http.Client{}, "GET", path, nil), 200)
	}
	for _, path := range []string{"/admin/staff", "/admin/staff/nonsense", "/admin/staff/institution", "/admin/staff/attendance/more"} {
		a.want(a.call(&http.Client{}, "GET", path, nil), 404)
	}
	r := a.want(a.call(&http.Client{}, "GET", "/no/such/page", nil), 404)
	if !strings.Contains(string(r.raw), "app shell") {
		t.Fatal("unknown pages must load the app so it can show the 404 screen")
	}
	if !strings.Contains(r.header.Get("Content-Security-Policy"), "default-src 'self'") {
		t.Fatal("security headers missing")
	}
	a.want(a.call(&http.Client{}, "GET", "/api/nope", nil), 404)
}

// reportDay has one on-time and one late arrival, an unknown card, and an admin change.
func (a *app) reportDay() {
	a.t.Helper()
	add := func(code, name, class, card string) int {
		return int(a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": code, "name": name, "class": class, "cardCode": card}), 201).body["id"].(float64))
	}
	add("S-1", "=HYPERLINK(\"http://x\")", "Class A", "770001")
	add("S-2", "老师 Two", "+Class B", "770002")
	three := add("S-3", "Cara, \"C\"", "Class A", "770003")
	_, token := a.screen("Front")
	a.at(7, 15)
	a.want(a.tap(token, newID(), "770001", a.stamp()), 200)
	a.at(7, 45)
	a.want(a.tap(token, newID(), "770002", a.stamp()), 200)
	a.want(a.tap(token, newID(), "779999", a.stamp()), 200) // unknown card
	a.want(a.call(a.admin, "POST", "/api/admin/records", map[string]any{
		"groupId": a.main, "date": "2026-11-30", "staffIds": []int{three}, "status": "excused", "reason": "-sick note",
	}), 200)
}

func readCSV(t *testing.T, raw []byte) [][]string {
	t.Helper()
	if !bytes.HasPrefix(raw, []byte("\xef\xbb\xbf")) {
		t.Fatalf("no UTF-8 mark, so Excel would garble names: %q", raw[:min(len(raw), 40)])
	}
	rows, err := csv.NewReader(bytes.NewReader(raw[3:])).ReadAll()
	if err != nil {
		t.Fatalf("bad CSV: %v", err)
	}
	return rows
}

func (a *app) reportCSV(dataset string) result {
	a.t.Helper()
	return a.want(a.call(a.admin, "GET", a.q("/api/admin/analytics/csv?from=2026-11-30&to=2026-11-30&dataset="+dataset, a.main), nil), 200)
}

var reportDatasets = []string{"attendance", "checkins", "changes", "people", "classes", "daily", "summary"}

func TestReportDataCanBePulledAsCSV(t *testing.T) {
	a := newApp(t)
	a.reportDay()
	rowsOf := map[string][][]string{}
	for _, dataset := range reportDatasets {
		r := a.reportCSV(dataset)
		if got := r.header.Get("Content-Type"); got != "text/csv; charset=utf-8" {
			t.Fatalf("%s content type = %q", dataset, got)
		}
		// The name says which screen, which data, which dates, and when it was made.
		name := regexp.MustCompile(`^attachment; filename="mas-report_staff_` + dataset + `_2026-11-30_to_2026-11-30_[0-9]{8}-[0-9]{6}\.csv"$`)
		if got := r.header.Get("Content-Disposition"); !name.MatchString(got) {
			t.Fatalf("%s file name = %q", dataset, got)
		}
		// Card codes open the check-in, so no download carries them.
		if bytes.Contains(r.raw, []byte("77000")) || bytes.Contains(r.raw, []byte("779999")) {
			t.Fatalf("%s contains a card code:\n%s", dataset, r.raw)
		}
		rowsOf[dataset] = readCSV(t, r.raw)
	}
	count := map[string]int{"attendance": 3, "checkins": 3, "changes": 1, "people": 3, "classes": 2, "daily": 1}
	for dataset, want := range count {
		if got := len(rowsOf[dataset]) - 1; got != want {
			t.Fatalf("%s has %d rows, want %d: %v", dataset, got, want, rowsOf[dataset])
		}
	}
	// Text that a spreadsheet would run as a formula is made harmless; other text is unchanged.
	all := fmt.Sprint(rowsOf)
	for _, want := range []string{"'=HYPERLINK(\"http://x\")", "'+Class B", "'-sick note", "老师 Two", "Cara, \"C\""} {
		if !strings.Contains(all, want) {
			t.Fatalf("missing %q in %s", want, all)
		}
	}
	changes := rowsOf["changes"]
	if !slices.Equal(changes[0], []string{"Date", "ID", "Name", "Class", "Old Status", "Old Time In", "Old Time Out", "New Status", "New Time In", "New Time Out", "Reason", "Changed By", "Changed At"}) || changes[1][7] != "excused" || changes[1][11] != "boss" {
		t.Fatalf("changes = %v", changes)
	}
	a.want(a.call(a.admin, "GET", a.q("/api/admin/analytics/csv?dataset=passwords", a.main), nil), 400)
}

func TestAllReportDataDownloadsAsOneZip(t *testing.T) {
	a := newApp(t)
	a.reportDay()
	r := a.reportCSV("all")
	if got := r.header.Get("Content-Disposition"); !regexp.MustCompile(`filename="mas-report_staff_all_2026-11-30_to_2026-11-30_[0-9]{8}-[0-9]{6}\.zip"`).MatchString(got) {
		t.Fatalf("file name = %q", got)
	}
	zr, err := zip.NewReader(bytes.NewReader(r.raw), int64(len(r.raw)))
	if err != nil {
		t.Fatalf("not a zip: %v", err)
	}
	var found []string
	for _, f := range zr.File {
		found = append(found, strings.Split(f.Name, "_")[2])
	}
	if !slices.Equal(found, reportDatasets) {
		t.Fatalf("zip holds %v, want %v", found, reportDatasets)
	}
}

func TestReportComparesWithThePeriodBefore(t *testing.T) {
	a := newApp(t)
	a.reportDay()
	get := func(day string) map[string]any {
		return a.want(a.call(a.admin, "GET", a.q("/api/admin/analytics?from="+day+"&to="+day, a.main), nil), 200).body
	}
	same := get("2026-11-30")
	expect(t, same["previous"].(map[string]any), map[string]any{"from": "2026-11-29", "to": "2026-11-29", "activeDays": float64(0)})
	next := get("2026-12-01")["previous"].(map[string]any)
	expect(t, next, map[string]any{"from": "2026-11-30", "activeDays": float64(1), "attendanceRatePct": same["summary"].(map[string]any)["attendanceRatePct"], "late": float64(1)})
	if same["summary"].(map[string]any)["today"] != "2026-11-30" {
		t.Fatalf("today = %v", same["summary"])
	}
}

func TestAnalyticsAndExcelExport(t *testing.T) {
	a := newApp(t)
	p1 := int(a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "S-1", "name": "Alice", "class": "Class A", "cardCode": "1001"}), 201).body["id"].(float64))
	p2 := int(a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "S-2", "name": "Bob", "class": "Class B", "cardCode": "1002"}), 201).body["id"].(float64))
	p3 := int(a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "S-3", "name": "Cara", "class": "Class B", "cardCode": "1003"}), 201).body["id"].(float64))
	a.want(a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(p1)+"/face", map[string]string{"Content-Type": "application/json"}, faceUpload(1, true)), 204)

	_, token := a.screen("Front")
	a.at(7, 15)
	a.want(a.kiosk(token, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "face", "staffId": p1, "matchScore": 0.75, "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 200)
	a.at(7, 45)
	a.want(a.tap(token, newID(), "1002", a.stamp()), 200)
	a.want(a.tap(token, newID(), "9999", a.stamp()), 200) // unmatched
	a.want(a.call(a.admin, "POST", "/api/admin/records", map[string]any{
		"groupId": a.main, "date": "2026-11-30", "staffIds": []int{p3}, "status": "excused", "reason": "Leave",
	}), 200)
	_ = p2

	a.want(a.call(a.admin, "GET", a.q("/api/admin/analytics?from=2026-12-01&to=2026-11-30", a.main), nil), 400)
	a.want(a.call(a.admin, "GET", a.q("/api/admin/analytics?from=2025-01-01&to=2026-11-30", a.main), nil), 400)

	res := a.want(a.call(a.admin, "GET", a.q("/api/admin/analytics?from=2026-11-30&to=2026-11-30", a.main), nil), 200)
	sum := res.body["summary"].(map[string]any)
	if sum["totalPeople"] != float64(3) || sum["faceEnrolled"] != float64(1) || sum["activeDays"] != float64(1) || sum["avgLateMinutes"] != float64(15) {
		t.Fatalf("summary unexpected: %v", sum)
	}
	if len(res.body["daily"].([]any)) != 1 || len(res.body["classes"].([]any)) != 2 || len(res.body["people"].([]any)) != 3 || len(res.body["arrivalBuckets"].([]any)) != 2 {
		t.Fatalf("analytics arrays unexpected: %s", res.raw)
	}

	exp := a.want(a.call(a.admin, "GET", a.q("/api/admin/analytics/export?from=2026-11-30&to=2026-11-30", a.main), nil), 200)
	if gotCT := exp.header.Get("Content-Type"); !strings.Contains(gotCT, "spreadsheetml.sheet") {
		t.Fatalf("export content-type = %q", gotCT)
	}
	zr, err := zip.NewReader(bytes.NewReader(exp.raw), int64(len(exp.raw)))
	if err != nil {
		t.Fatalf("export not a zip: %v", err)
	}
	names := map[string]bool{}
	for _, f := range zr.File {
		names[f.Name] = true
	}
	for i := 1; i <= 5; i++ {
		want := "xl/worksheets/sheet" + itoa(i) + ".xml"
		if !names[want] {
			t.Fatalf("missing %s in exported xlsx", want)
		}
	}
}

func TestTodayOperationalPayload(t *testing.T) {
	a := newApp(t)
	p1 := int(a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "T-1", "name": "Alice", "class": "Class A", "cardCode": "2001"}), 201).body["id"].(float64))
	_ = a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "T-2", "name": "Bob", "class": "Class B", "cardCode": "2002"}), 201)
	_ = a.want(a.call(a.admin, "POST", "/api/admin/staff", map[string]any{"groupId": a.main, "code": "T-3", "name": "Cara", "class": "Class B", "cardCode": "2003"}), 201)
	a.want(a.do(a.admin, "PUT", "/api/admin/staff/"+itoa(p1)+"/face", map[string]string{"Content-Type": "application/json"}, faceUpload(1, true)), 204)

	_, token := a.screen("Gate")
	a.at(7, 10)
	a.want(a.kiosk(token, "POST", "/api/kiosk/events", map[string]any{
		"id": newID(), "method": "face", "staffId": p1, "matchScore": 0.80, "capturedAt": a.stamp(), "sentAt": a.stamp(),
	}), 200)
	a.at(7, 50)
	a.want(a.tap(token, newID(), "2002", a.stamp()), 200)

	body := a.want(a.call(a.admin, "GET", a.q("/api/admin/today", a.main), nil), 200).body
	schedule := body["schedule"].(map[string]any)
	if schedule["lateAfter"] != "07:30" || schedule["now"] != "07:50" {
		t.Fatalf("today schedule = %v", schedule)
	}
	summary := body["summary"].(map[string]any)
	if summary["checkedIn"] != float64(2) || summary["attendanceRate"] != float64(66.7) || summary["punctualityRate"] != float64(50) || summary["avgLateMinutes"] != float64(20) {
		t.Fatalf("today summary = %v", summary)
	}
	classes := body["classes"].([]any)
	if len(classes) != 2 || classes[0].(map[string]any)["class"] != "Class B" {
		t.Fatalf("today classes = %v", classes)
	}
	att := body["attention"].(map[string]any)
	notIn := att["notCheckedIn"].([]any)
	late := att["late"].([]any)
	if len(notIn) != 1 || notIn[0].(map[string]any)["name"] != "Cara" {
		t.Fatalf("notCheckedIn = %v", notIn)
	}
	if len(late) != 1 || late[0].(map[string]any)["name"] != "Bob" || late[0].(map[string]any)["lateMinutes"] != float64(20) {
		t.Fatalf("late = %v", late)
	}
	recent := body["recent"].([]any)
	if len(recent) != 2 || recent[0].(map[string]any)["name"] != "Bob" {
		t.Fatalf("recent = %v", recent)
	}
}

func itoa(n int) string { raw, _ := json.Marshal(n); return string(raw) }
