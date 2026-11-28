package httpapi

// Connecting a computer to a screen group. Each group has one kind of key:
//   rotating: a secret held in a password app. The computer sends the group's screen
//             name and the 6-digit code the app shows.
//   manual:   a 64-character key, typed or pasted.
// Either way the computer receives a key of its own, so it can be removed by itself.

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"mas/server/internal/store"
	"mas/server/internal/totp"
)

const issuer = "Maitreyawira Attendance System"

var (
	codeShape = regexp.MustCompile(`^[0-9]{6}$`)
	keyShape  = regexp.MustCompile(`^[0-9a-f]{64}$`)
	spacing   = strings.NewReplacer(" ", "", "-", "", "\n", "", "\t", "")
)

// newKey is 64 hexadecimal characters (256 random bits).
func newKey() string {
	raw := make([]byte, 32)
	rand.Read(raw)
	return hex.EncodeToString(raw)
}

// cleanKey removes the spacing and capitals people add when typing a long key.
func cleanKey(typed string) string { return strings.ToLower(spacing.Replace(typed)) }

// connect needs no sign-in: the group's key is the permission.
func (s *server) connect(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name string `json:"name"`
		Code string `json:"code"`
		Key  string `json:"key"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	now := s.opts.Now()
	token := newKey()
	var computer store.Connected
	var err error
	if in.Key != "" {
		key := cleanKey(in.Key)
		if !keyShape.MatchString(key) {
			fail(w, 400, "The manual key has 64 characters.")
			return
		}
		computer, err = s.store.ConnectByKey(r.Context(), Digest(key), Digest(token), now)
	} else {
		name, ok := text(in.Name, 1, 80)
		code := spacing.Replace(in.Code)
		if !ok || !codeShape.MatchString(code) {
			fail(w, 400, "Enter the screen name and the 6 digits from your password app.")
			return
		}
		computer, err = s.store.ConnectByCode(r.Context(), name, now, Digest(token), func(secret []byte, lastStep int64) (int64, bool) {
			return totp.Verify(secret, code, now, lastStep)
		})
	}
	switch {
	case errors.Is(err, store.ErrLocked):
		fail(w, 429, "Too many wrong codes for this screen. Wait 15 minutes.")
	case errors.Is(err, store.ErrWrongSecret):
		// One answer for every cause, so this does not reveal which screen names exist.
		fail(w, 403, "That did not match. Check the screen name and code, or the key. Each code works once.")
	case err != nil:
		failStore(w, err)
	default:
		writeJSON(w, 200, map[string]any{"screen": computer.Screen, "computerId": computer.ComputerID, "token": token})
	}
}
