package httpapi

import (
	"errors"
	"net/http"
	"slices"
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
		return "Allow card or manual check-in. Face check-in is not built yet."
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

// setGroupKey makes a new key for a group. It is shown once.
func (s *server) setGroupKey(w http.ResponseWriter, r *http.Request) {
	group, ok := s.groupByID(w, r, pathID(r))
	if !ok {
		return
	}
	var in struct {
		Type string `json:"type"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	var hash, secret []byte
	reply := map[string]string{"type": in.Type}
	switch in.Type {
	case "rotating":
		secret = totp.NewSecret()
		reply["setupKey"] = totp.SetupKey(secret)
		reply["setupLink"] = totp.SetupURI(issuer, group.Name, secret)
	case "manual":
		key := newKey()
		hash = Digest(key)
		reply["key"] = key
	default:
		fail(w, 400, "Choose a rotating code or a manual key.")
		return
	}
	if err := s.store.SetGroupKey(r.Context(), group.ID, in.Type, hash, secret); err != nil {
		failStore(w, err)
		return
	}
	writeJSON(w, 201, reply)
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
