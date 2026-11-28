package httpapi

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"

	"mas/server/internal/store"
)

const (
	cookieName  = "mas_session"
	sessionLife = 12 * time.Hour
)

var (
	usernameShape = regexp.MustCompile(`^[a-z0-9._-]{3,40}$`)
	pinShape      = regexp.MustCompile(`^[0-9]{6,12}$`)
)

// NewUser describes an account to create.
type NewUser struct {
	Username string `json:"username"`
	Role     string `json:"role"` // admin, screen_admin or approver
	Password string `json:"password"`
	PIN      string `json:"pin"`
	GroupID  int64  `json:"groupId"`
}

func (n NewUser) check() error {
	switch {
	case !usernameShape.MatchString(n.Username):
		return errors.New("Username: 3 to 40 of a-z, 0-9, dot, dash or underscore.")
	case n.Role != "admin" && n.Role != "screen_admin" && n.Role != "approver":
		return errors.New("The role must be admin, screen_admin or approver.")
	case len(n.Password) < 12 || len(n.Password) > 72:
		return errors.New("The password must be 12 to 72 characters.")
	case n.PIN != "" && !pinShape.MatchString(n.PIN):
		return errors.New("The PIN must be 6 to 12 digits.")
	case (n.Role == "screen_admin") != (n.GroupID != 0):
		return errors.New("A screen admin needs one screen group; other accounts have none.")
	}
	return nil
}

// CreateUser adds an account. For a whole admin it returns the manual admin password,
// which is not stored and cannot be shown again.
func CreateUser(ctx context.Context, st *store.Store, cost int, n NewUser) (master string, err error) {
	if err := n.check(); err != nil {
		return "", err
	}
	account := store.NewAccount{Username: n.Username, Role: n.Role, GroupID: n.GroupID}
	passwordHash, err := bcrypt.GenerateFromPassword([]byte(n.Password), cost)
	if err != nil {
		return "", fmt.Errorf("hash password: %w", err)
	}
	account.PasswordHash = string(passwordHash)
	if n.PIN != "" {
		pinHash, err := bcrypt.GenerateFromPassword([]byte(n.PIN), cost)
		if err != nil {
			return "", fmt.Errorf("hash PIN: %w", err)
		}
		account.PinHash = string(pinHash)
	}
	if n.Role == "admin" {
		master = newKey()
		account.MasterHash = Digest(master)
	}
	if err := st.CreateUser(ctx, account); err != nil {
		return "", err
	}
	return master, nil
}

// NewMasterPassword replaces a whole admin's manual admin password.
func NewMasterPassword(ctx context.Context, st *store.Store, username string) (string, error) {
	master := newKey()
	return master, st.SetMasterHash(ctx, username, Digest(master))
}

// matcher compares a typed value with a stored hash.
func (s *server) matcher(typed string) func(string, store.User, []byte) bool {
	return func(hash string, _ store.User, _ []byte) bool {
		if hash == "" {
			bcrypt.CompareHashAndPassword(s.decoy, []byte(typed))
			return false
		}
		return bcrypt.CompareHashAndPassword([]byte(hash), []byte(typed)) == nil
	}
}

// signInMatcher also demands the manual admin password from a whole admin, and refuses
// it for anyone else. A wrong third field counts like a wrong password.
func (s *server) signInMatcher(password, master string, byScreen bool) func(string, store.User, []byte) bool {
	base := s.matcher(password)
	return func(hash string, user store.User, masterHash []byte) bool {
		passwordOK := base(hash, user, masterHash)
		if byScreen != (user.Role == "screen_admin") {
			return false
		}
		if user.Role == "admin" {
			return passwordOK && len(masterHash) > 0 && subtle.ConstantTimeCompare(Digest(cleanKey(master)), masterHash) == 1
		}
		return passwordOK && master == ""
	}
}

func newSecret() string {
	raw := make([]byte, 32)
	rand.Read(raw) // never fails; see crypto/rand
	return base64.RawURLEncoding.EncodeToString(raw)
}

// Digest is how session and screen secrets are stored: only the hash is kept.
func Digest(secret string) []byte {
	sum := sha256.Sum256([]byte(secret))
	return sum[:]
}

func (s *server) cookie(r *http.Request, value string, maxAge int) *http.Cookie {
	return &http.Cookie{Name: cookieName, Value: value, Path: "/", MaxAge: maxAge, HttpOnly: true,
		SameSite: http.SameSiteStrictMode, Secure: s.opts.SecureCookies || r.TLS != nil}
}

func (s *server) login(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username       string `json:"username"`
		ScreenName     string `json:"screenName"`
		Password       string `json:"password"`
		MasterPassword string `json:"masterPassword"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	// A screen admin signs in with the screen's name; everyone else with their own name.
	username, byScreen := strings.ToLower(strings.TrimSpace(in.Username)), in.ScreenName != ""
	if byScreen {
		found, err := s.store.ScreenAdminName(r.Context(), strings.TrimSpace(in.ScreenName))
		if err != nil && !errors.Is(err, store.ErrNotFound) {
			failStore(w, err)
			return
		}
		username = found // empty when unknown, which takes the same time to refuse
	}
	now := s.opts.Now()
	user, err := s.store.CheckSecret(r.Context(), username, store.Password, now, s.signInMatcher(in.Password, in.MasterPassword, byScreen))
	switch {
	case errors.Is(err, store.ErrLocked):
		fail(w, 429, "Too many wrong tries. Wait 15 minutes.")
		return
	case errors.Is(err, store.ErrWrongSecret):
		fail(w, 401, "The sign-in details are wrong.")
		return
	case err != nil:
		failStore(w, err)
		return
	}
	// A popup on a connected computer sends that computer's key. A screen admin may only
	// open the panel from their own group's screens.
	if key, found := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer "); found && user.Role == "screen_admin" {
		device, err := s.store.SeeDevice(r.Context(), Digest(key), now)
		if err != nil && !errors.Is(err, store.ErrNotFound) {
			failStore(w, err)
			return
		}
		if err == nil && device.GroupID != user.GroupID {
			fail(w, 403, "This account manages a different screen group.")
			return
		}
	}
	token := newSecret()
	if err := s.store.CreateSession(r.Context(), Digest(token), user.ID, now, now.Add(sessionLife)); err != nil {
		failStore(w, err)
		return
	}
	http.SetCookie(w, s.cookie(r, token, int(sessionLife.Seconds())))
	writeJSON(w, 200, userView(user))
}

func userView(u store.User) map[string]any {
	return map[string]any{"username": u.Username, "role": u.Role, "groupId": u.GroupID}
}

func (s *server) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(cookieName); err == nil {
		if err := s.store.DeleteSession(r.Context(), Digest(c.Value)); err != nil {
			failStore(w, err)
			return
		}
	}
	http.SetCookie(w, s.cookie(r, "", -1))
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) signedIn(w http.ResponseWriter, r *http.Request) (store.User, bool) {
	c, err := r.Cookie(cookieName)
	if err != nil {
		fail(w, 401, "Sign in first.")
		return store.User{}, false
	}
	user, err := s.store.SessionUser(r.Context(), Digest(c.Value), s.opts.Now())
	if errors.Is(err, store.ErrNotFound) {
		fail(w, 401, "Sign in again.")
		return store.User{}, false
	}
	if err != nil {
		failStore(w, err)
		return store.User{}, false
	}
	return user, true
}

func (s *server) me(w http.ResponseWriter, r *http.Request) {
	if user, ok := s.signedIn(w, r); ok {
		writeJSON(w, 200, userView(user))
	}
}

type userKey struct{}

func (s *server) adminOnly(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user, ok := s.signedIn(w, r)
		if !ok {
			return
		}
		if user.Role != "admin" && user.Role != "screen_admin" {
			fail(w, 403, "Only an admin can do this.")
			return
		}
		next(w, r.WithContext(context.WithValue(r.Context(), userKey{}, user)))
	}
}

type deviceKey struct{}

// screen lets only approved check-in screens through.
func (s *server) screen(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token, found := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !found || token == "" {
			fail(w, 401, "This screen is not approved.")
			return
		}
		device, err := s.store.SeeDevice(r.Context(), Digest(token), s.opts.Now())
		if errors.Is(err, store.ErrNotFound) {
			fail(w, 401, "This screen is not approved.")
			return
		}
		if err != nil {
			failStore(w, err)
			return
		}
		next(w, r.WithContext(context.WithValue(r.Context(), deviceKey{}, device)))
	}
}
