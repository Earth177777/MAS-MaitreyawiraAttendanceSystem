package httpapi

import (
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"mas/server/internal/attendance"
	"mas/server/internal/store"
	"mas/server/internal/totp"
)

// checkSettings returns a message for the first thing wrong, or "".
func checkSettings(c *store.Settings) string {
	name, ok := text(c.ScheduleName, 1, 80)
	c.ScheduleName = name
	opens, err1 := attendance.ParseClock(c.Opens)
	late, err2 := attendance.ParseClock(c.LateAfter)
	out, err3 := attendance.ParseClock(c.CheckoutFrom)
	switch {
	case !ok:
		return "Give the schedule a name."
	case errors.Join(err1, err2, err3) != nil || opens > late || late >= out:
		return "Use times in this order: opens, late after, check-out from."
	case !c.AllowCard && !c.AllowManual:
		return "Keep card or manual check-in on, so there is a way in when a face is not recognised."
	case c.IdleSeconds < 10 || c.IdleSeconds > 600:
		return "The idle delay must be 10 to 600 seconds."
	}
	return ""
}

func (s *server) listGroups(w http.ResponseWriter, r *http.Request) {
	groups, err := s.store.Groups(r.Context())
	if err != nil {
		failStore(w, err)
		return
	}
	user := currentUser(r)
	groups = slices.DeleteFunc(groups, func(g store.Group) bool { return !mayManage(user, g.ID) })
	writeJSON(w, 200, map[string]any{"rows": groups, "defaults": store.DefaultSettings})
}

func (s *server) createGroup(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name     string          `json:"name"`
		From     string          `json:"from"`
		CopyFrom int64           `json:"copyFrom"`
		Settings *store.Settings `json:"settings"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	name, ok := text(in.Name, 1, 80)
	if !ok {
		fail(w, 400, "Give the screen group a name.")
		return
	}
	settings, bannersFrom := store.DefaultSettings, int64(0)
	switch in.From {
	case "default":
	case "manual":
		if in.Settings == nil {
			fail(w, 400, "Fill in the settings.")
			return
		}
		settings = *in.Settings
	case "copy":
		source, err := s.store.Group(r.Context(), in.CopyFrom)
		if err != nil {
			failStore(w, err)
			return
		}
		settings, bannersFrom = source.Settings, source.ID
	default:
		fail(w, 400, "Start from default, manual or a copy.")
		return
	}
	if problem := checkSettings(&settings); problem != "" {
		fail(w, 400, problem)
		return
	}
	id, err := s.store.CreateGroup(r.Context(), name, settings, bannersFrom)
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 201, map[string]int64{"id": id})
}

func (s *server) updateGroup(w http.ResponseWriter, r *http.Request) {
	group, ok := s.groupByID(w, r, pathID(r))
	if !ok {
		return
	}
	var in struct {
		Name     string         `json:"name"`
		Settings store.Settings `json:"settings"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	name, ok := text(in.Name, 1, 80)
	if !ok {
		fail(w, 400, "Give the screen group a name.")
		return
	}
	if problem := checkSettings(&in.Settings); problem != "" {
		fail(w, 400, problem)
		return
	}
	if err := s.store.UpdateGroup(r.Context(), group.ID, name, in.Settings); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) getInstitution(w http.ResponseWriter, r *http.Request) {
	zone, err := s.store.Timezone(r.Context())
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, map[string]string{"timezone": zone})
}

func (s *server) putInstitution(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Timezone string `json:"timezone"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	if _, err := time.LoadLocation(in.Timezone); err != nil || in.Timezone == "" || in.Timezone == "Local" {
		fail(w, 400, "Choose a real time zone.")
		return
	}
	if err := s.store.SaveTimezone(r.Context(), in.Timezone); err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, in)
}

// addGroupKey adds a new password-app key for a group without revoking existing keys.
// The setup secret is shown once.
func (s *server) addGroupKey(w http.ResponseWriter, r *http.Request) {
	group, ok := s.groupByID(w, r, pathID(r))
	if !ok {
		return
	}
	var in struct {
		Label string `json:"label"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	label := ""
	if strings.TrimSpace(in.Label) != "" {
		var valid bool
		label, valid = text(in.Label, 1, 80)
		if !valid {
			fail(w, 400, "Keep the key label within 80 characters.")
			return
		}
	}
	secret := totp.NewSecret()
	id, err := s.store.AddGroupKey(r.Context(), group.ID, label, secret)
	if err != nil {
		failStore(w, err)
		return
	}
	account := group.Name
	if label != "" {
		account = group.Name + " (" + label + ")"
	}
	writeJSON(w, 201, map[string]any{
		"id":        id,
		"label":     label,
		"setupKey":  totp.SetupKey(secret),
		"setupLink": totp.SetupURI(issuer, account, secret),
	})
}

func (s *server) listGroupKeys(w http.ResponseWriter, r *http.Request) {
	group, ok := s.groupByID(w, r, pathID(r))
	if !ok {
		return
	}
	rows, err := s.store.ListGroupKeys(r.Context(), group.ID)
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"rows": rows})
}

func (s *server) revokeGroupKey(w http.ResponseWriter, r *http.Request) {
	group, ok := s.groupByID(w, r, pathID(r))
	if !ok {
		return
	}
	keyID, err := strconv.ParseInt(r.PathValue("keyId"), 10, 64)
	if err != nil || keyID < 1 {
		fail(w, 404, "That item was not found.")
		return
	}
	if err := s.store.RevokeGroupKey(r.Context(), group.ID, keyID, s.opts.Now()); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) listAccounts(w http.ResponseWriter, r *http.Request) {
	rows, err := s.store.Accounts(r.Context())
	if err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"rows": rows})
}

func (s *server) createAccount(w http.ResponseWriter, r *http.Request) {
	var in NewUser
	if !readJSON(w, r, &in) {
		return
	}
	if err := in.check(); err != nil {
		fail(w, 400, err.Error())
		return
	}
	if in.Role == "screen_admin" {
		if _, err := s.store.Group(r.Context(), in.GroupID); err != nil {
			failStore(w, err)
			return
		}
	}
	master, err := CreateUser(r.Context(), s.store, s.opts.HashCost, in)
	if err != nil {
		failStore(w, err)
		return
	}
	reply := map[string]string{}
	if master != "" {
		reply["masterPassword"] = master // shown once
	}
	writeJSON(w, 201, reply)
}

func (s *server) disableAccount(w http.ResponseWriter, r *http.Request) {
	if pathID(r) == currentUser(r).ID {
		fail(w, 400, "You cannot turn off your own account.")
		return
	}
	if err := s.store.DisableUser(r.Context(), pathID(r)); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
