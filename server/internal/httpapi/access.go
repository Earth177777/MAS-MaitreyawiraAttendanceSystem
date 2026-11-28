package httpapi

// Who may touch what. There are two kinds of admin:
//   admin         the whole institution: every group, plus groups, accounts and institution settings.
//   screen_admin  one screen group only.
// Every handler that reaches a group's data must pass through one of these checks.

import (
	"net/http"
	"strconv"

	"mas/server/internal/store"
)

func currentUser(r *http.Request) store.User { return r.Context().Value(userKey{}).(store.User) }

func mayManage(user store.User, group int64) bool {
	return user.Role == "admin" || (user.Role == "screen_admin" && user.GroupID == group)
}

// allow answers 403 itself when the signed-in admin does not manage the group.
func (s *server) allow(w http.ResponseWriter, r *http.Request, group int64) bool {
	if mayManage(currentUser(r), group) {
		return true
	}
	fail(w, 403, "You do not manage that screen group.")
	return false
}

// groupByID checks access first, so a screen admin cannot even learn which groups exist.
func (s *server) groupByID(w http.ResponseWriter, r *http.Request, id int64) (store.Group, bool) {
	if !s.allow(w, r, id) {
		return store.Group{}, false
	}
	group, err := s.store.Group(r.Context(), id)
	if err != nil {
		failStore(w, err)
		return group, false
	}
	return group, true
}

// queryGroup reads the ?group= that every list of group data must name.
func (s *server) queryGroup(w http.ResponseWriter, r *http.Request) (store.Group, bool) {
	id, err := strconv.ParseInt(r.URL.Query().Get("group"), 10, 64)
	if err != nil || id < 1 {
		fail(w, 400, "Choose a screen group.")
		return store.Group{}, false
	}
	return s.groupByID(w, r, id)
}

// wholeAdmin limits a handler to admins of the whole institution.
func wholeAdmin(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if currentUser(r).Role != "admin" {
			fail(w, 403, "Only a whole admin can do this.")
			return
		}
		next(w, r)
	}
}
