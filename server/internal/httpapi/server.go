// Package httpapi is the web API. It is the place where permission is enforced.
package httpapi

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/url"
	"os"
	"path"
	"regexp"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"mas/server/internal/store"
)

const (
	maxJSON     = 64 << 10
	maxBanner   = 5 << 20
	maxFaceData = 64 << 10
	// A screen quiet for longer than this is shown as "Not updated".
	quietAfter = 5 * time.Minute
)

// The page addresses the React app knows. Any other address is answered with status 404.
var appPages = map[string]bool{
	"/": true, "/checkin": true, "/admin": true, "/admin/attendance": true, "/admin/analytics": true, "/admin/report": true,
	"/admin/people": true, "/admin/settings": true, "/admin/screens": true, "/admin/institution": true,
}

// adminPage is /admin/{screen}/{panel}. Which screens exist is left to the app, so that a
// signed-out visitor learns nothing from the answer. Keep in step with web/src/lib/adminRoute.js.
var adminPage = regexp.MustCompile(`^/admin/[^/]+/(today|attendance|report|analytics|data|people|settings|screens)$`) // analytics and people are old names of report and data

type Options struct {
	Now           func() time.Time
	WebDir        string
	HashCost      int
	SecureCookies bool
}

type server struct {
	store *store.Store
	opts  Options
	// decoy is checked when there is no stored hash, so a missing user takes as long as a wrong password.
	decoy []byte
}

func New(st *store.Store, opts Options) http.Handler {
	if opts.Now == nil {
		opts.Now = time.Now
	}
	if opts.HashCost == 0 {
		opts.HashCost = 12
	}
	decoy, err := bcrypt.GenerateFromPassword([]byte("decoy-value-never-accepted"), opts.HashCost)
	if err != nil {
		log.Fatalf("prepare sign-in: %v", err)
	}
	s := &server{store: st, opts: opts, decoy: decoy}

	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/auth/login", s.sameSite(s.login))
	mux.HandleFunc("POST /api/auth/logout", s.sameSite(s.logout))
	mux.HandleFunc("GET /api/auth/me", s.me)
	mux.HandleFunc("POST /api/connect", s.sameSite(s.connect))

	mux.HandleFunc("GET /api/kiosk/config", s.screen(s.kioskConfig))
	mux.HandleFunc("GET /api/kiosk/recent", s.screen(s.kioskRecent))
	mux.HandleFunc("GET /api/kiosk/faces", s.screen(s.kioskFaces))
	mux.HandleFunc("GET /api/kiosk/photos/{id}", s.screen(s.kioskPhoto))
	mux.HandleFunc("GET /api/kiosk/banners/{id}", s.screen(s.kioskBanner))
	mux.HandleFunc("POST /api/kiosk/events", s.screen(s.kioskEvent))

	admin := map[string]http.HandlerFunc{
		"GET /api/admin/today":                            s.today,
		"GET /api/admin/records":                          s.records,
		"POST /api/admin/records":                         s.changeRecords,
		"GET /api/admin/records/history":                  s.history,
		"GET /api/admin/analytics":                        s.analytics,
		"GET /api/admin/analytics/export":                 s.exportAnalytics,
		"GET /api/admin/analytics/csv":                    s.exportCSV,
		"GET /api/admin/staff":                            s.listStaff,
		"POST /api/admin/staff":                           s.createStaff,
		"PATCH /api/admin/staff/{id}":                     s.updateStaff,
		"PUT /api/admin/staff/{id}/face":                  s.saveFaceData,
		"DELETE /api/admin/staff/{id}/face":               s.deleteFaceData,
		"POST /api/admin/staff/{id}/face/consent":         s.confirmFaceConsent,
		"GET /api/admin/staff/{id}/photo":                 s.adminPhoto,
		"PUT /api/admin/staff/{id}/photo":                 s.savePhoto,
		"DELETE /api/admin/staff/{id}/photo":              s.deletePhoto,
		"GET /api/admin/groups":                           s.listGroups,
		"PUT /api/admin/groups/{id}":                      s.updateGroup,
		"POST /api/admin/groups/{id}/key":                 s.addGroupKey,
		"GET /api/admin/groups/{id}/keys":                 s.listGroupKeys,
		"POST /api/admin/groups/{id}/keys/{keyId}/revoke": s.revokeGroupKey,
		"GET /api/admin/institution":                      s.getInstitution,
		"GET /api/admin/devices":                          s.listDevices,
		"POST /api/admin/devices/{id}/revoke":             s.revokeDevice,
		"GET /api/admin/banners":                          s.listBanners,
		"POST /api/admin/banners":                         s.addBanner,
		"GET /api/admin/banners/{id}":                     s.adminBanner,
		"DELETE /api/admin/banners/{id}":                  s.deleteBanner,
		// Whole institution only.
		"POST /api/admin/groups":             wholeAdmin(s.createGroup),
		"PUT /api/admin/institution":         wholeAdmin(s.putInstitution),
		"GET /api/admin/users":               wholeAdmin(s.listAccounts),
		"POST /api/admin/users":              wholeAdmin(s.createAccount),
		"POST /api/admin/users/{id}/disable": wholeAdmin(s.disableAccount),
	}
	for pattern, handler := range admin {
		mux.HandleFunc(pattern, s.sameSite(s.adminOnly(handler)))
	}

	mux.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) { fail(w, 404, "There is no such API address.") })
	mux.HandleFunc("/", s.page)
	return securityHeaders(mux)
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; "+
			"img-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			h.Set("Cache-Control", "no-store")
		}
		next.ServeHTTP(w, r)
	})
}

// sameSite refuses writes that a different website asked the browser to send.
func (s *server) sameSite(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if origin := r.Header.Get("Origin"); origin != "" && r.Method != http.MethodGet {
			if parsed, err := url.Parse(origin); err != nil || parsed.Host != r.Host {
				fail(w, 403, "This request came from another website.")
				return
			}
		}
		next(w, r)
	}
}

// page serves the built web app.
func (s *server) page(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	root, err := os.OpenRoot(s.opts.WebDir) // OpenRoot cannot be walked out of with "..".
	if err != nil {
		http.Error(w, "The web app is not built yet. Run: npm run build (in web/).", http.StatusServiceUnavailable)
		return
	}
	defer root.Close()
	name := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
	if info, err := root.Stat(name); err == nil && !info.IsDir() {
		http.ServeFileFS(w, r, root.FS(), name)
		return
	}
	index, err := root.ReadFile("index.html")
	if err != nil {
		http.Error(w, "The web app is not built yet. Run: npm run build (in web/).", http.StatusServiceUnavailable)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	if !appPages[r.URL.Path] && !adminPage.MatchString(r.URL.Path) {
		w.WriteHeader(http.StatusNotFound)
	}
	w.Write(index)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}

func fail(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

// failStore answers a storage error without showing internal details.
func failStore(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, store.ErrNotFound):
		fail(w, 404, "That item was not found.")
	case errors.Is(err, store.ErrConflict):
		fail(w, 409, "That ID, card or name is already in use.")
	case errors.Is(err, store.ErrInactive):
		fail(w, 409, "This person is turned off. Turn them on first.")
	default:
		log.Printf("server error: %v", err)
		fail(w, 500, "The server could not finish this. Nothing may have been saved. Try again.")
	}
}

func readJSON(w http.ResponseWriter, r *http.Request, into any) bool {
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		fail(w, 415, "Send the request as JSON.")
		return false
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxJSON))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(into); err != nil {
		fail(w, 400, "The request could not be read.")
		return false
	}
	return true
}

// text trims a value and reports whether its length is allowed.
func text(value string, min, max int) (string, bool) {
	value = strings.TrimSpace(value)
	n := len([]rune(value))
	return value, n >= min && n <= max && !strings.ContainsRune(value, 0)
}
