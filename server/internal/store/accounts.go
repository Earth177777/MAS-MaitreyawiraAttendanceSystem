package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

const (
	maxFailures = 5
	lockFor     = 15 * time.Minute
)

var (
	ErrWrongSecret = errors.New("wrong sign-in details")
	ErrLocked      = errors.New("locked after too many wrong tries")
)

type User struct {
	ID       int64
	Username string
	Role     string // admin (whole institution), screen_admin or approver
	GroupID  int64  // the one group a screen admin manages, otherwise 0
}

type NewAccount struct {
	Username, Role, PasswordHash, PinHash string
	MasterHash                            []byte
	GroupID                               int64
}

type Account struct {
	ID       int64  `json:"id"`
	Username string `json:"username"`
	Role     string `json:"role"`
	GroupID  int64  `json:"groupId"`
	Active   bool   `json:"active"`
}

type SecretKind string

const (
	Password SecretKind = "password"
	PIN      SecretKind = "pin"
)

func (s *Store) CreateUser(ctx context.Context, a NewAccount) error {
	var group *int64
	if a.GroupID != 0 {
		group = &a.GroupID
	}
	_, err := s.db.Exec(ctx, "INSERT INTO users (username, role, password_hash, pin_hash, master_hash, group_id) VALUES ($1,$2,$3,$4,$5,$6)",
		a.Username, a.Role, a.PasswordHash, a.PinHash, a.MasterHash, group)
	return translate(err)
}

func (s *Store) Accounts(ctx context.Context) ([]Account, error) {
	rows, err := s.db.Query(ctx, "SELECT id, username, role, coalesce(group_id, 0), active FROM users ORDER BY username")
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (a Account, err error) {
		err = row.Scan(&a.ID, &a.Username, &a.Role, &a.GroupID, &a.Active)
		return a, err
	})
}

// DisableUser stops an account and ends its sign-ins.
func (s *Store) DisableUser(ctx context.Context, id int64) error {
	return s.inTx(ctx, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, "UPDATE users SET active = false WHERE id = $1", id)
		if err == nil && tag.RowsAffected() == 0 {
			return ErrNotFound
		}
		if err == nil {
			_, err = tx.Exec(ctx, "DELETE FROM auth_sessions WHERE user_id = $1", id)
		}
		return err
	})
}

// SetMasterHash gives a whole admin a new manual admin password.
func (s *Store) SetMasterHash(ctx context.Context, username string, hash []byte) error {
	tag, err := s.db.Exec(ctx, "UPDATE users SET master_hash = $2 WHERE username = $1 AND role = 'admin' AND active", username, hash)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

// ScreenAdminName finds the account that signs in with a screen group's name.
func (s *Store) ScreenAdminName(ctx context.Context, screenName string) (username string, err error) {
	err = s.db.QueryRow(ctx, "SELECT u.username FROM users u JOIN screen_groups g ON g.id = u.group_id "+
		"WHERE lower(g.name) = lower($1) AND u.role = 'screen_admin' AND u.active", screenName).Scan(&username)
	return username, translate(err)
}

// CheckSecret verifies a password or PIN and counts wrong tries. The user row is
// locked while checking, so tries sent at the same moment cannot skip the limit.
func (s *Store) CheckSecret(ctx context.Context, username string, kind SecretKind, now time.Time,
	matches func(hash string, user User, masterHash []byte) bool) (User, error) {
	column := "password"
	if kind == PIN {
		column = "pin"
	}
	var user User
	var verdict error
	err := s.inTx(ctx, func(tx pgx.Tx) error {
		var hash string
		var failures int
		var lockedUntil *time.Time
		var master []byte
		err := tx.QueryRow(ctx, "SELECT id, username, role, coalesce(group_id, 0), master_hash, "+column+"_hash, "+column+"_failures, "+
			column+"_locked_until FROM users WHERE username = $1 AND active FOR UPDATE", username).
			Scan(&user.ID, &user.Username, &user.Role, &user.GroupID, &master, &hash, &failures, &lockedUntil)
		if errors.Is(err, pgx.ErrNoRows) {
			matches("", User{}, nil) // spend the same time as a real check
			verdict = ErrWrongSecret
			return nil
		}
		if err != nil {
			return err
		}
		if lockedUntil != nil && now.Before(*lockedUntil) {
			verdict = ErrLocked
			return nil
		}
		if matches(hash, user, master) {
			failures, lockedUntil = 0, nil
		} else {
			verdict = ErrWrongSecret
			failures, lockedUntil = failures+1, nil
			if failures >= maxFailures {
				until := now.Add(lockFor)
				failures, lockedUntil = 0, &until
			}
		}
		_, err = tx.Exec(ctx, "UPDATE users SET "+column+"_failures = $1, "+column+"_locked_until = $2 WHERE id = $3",
			failures, lockedUntil, user.ID)
		return err
	})
	if err == nil {
		err = verdict
	}
	if err != nil {
		return User{}, err
	}
	return user, nil
}

func (s *Store) CreateSession(ctx context.Context, tokenHash []byte, userID int64, now, expires time.Time) error {
	if _, err := s.db.Exec(ctx, "DELETE FROM auth_sessions WHERE expires_at <= $1", now); err != nil {
		return err
	}
	_, err := s.db.Exec(ctx, "INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
		tokenHash, userID, expires)
	return err
}

func (s *Store) SessionUser(ctx context.Context, tokenHash []byte, now time.Time) (User, error) {
	var user User
	err := s.db.QueryRow(ctx, "SELECT u.id, u.username, u.role, coalesce(u.group_id, 0) FROM auth_sessions a JOIN users u ON u.id = a.user_id "+
		"WHERE a.token_hash = $1 AND a.expires_at > $2 AND u.active", tokenHash, now).
		Scan(&user.ID, &user.Username, &user.Role, &user.GroupID)
	return user, translate(err)
}

func (s *Store) DeleteSession(ctx context.Context, tokenHash []byte) error {
	_, err := s.db.Exec(ctx, "DELETE FROM auth_sessions WHERE token_hash = $1", tokenHash)
	return err
}
