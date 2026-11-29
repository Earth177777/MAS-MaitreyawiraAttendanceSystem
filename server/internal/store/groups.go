package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// Settings are what each screen group decides for itself.
type Settings struct {
	ScheduleName string `json:"scheduleName"`
	Opens        string `json:"opens"`
	LateAfter    string `json:"lateAfter"`
	CheckoutFrom string `json:"checkoutFrom"`
	ShowFace     bool   `json:"showFace"`
	AllowCard    bool   `json:"allowCard"`
	AllowManual  bool   `json:"allowManual"`
	IdleSeconds  int    `json:"idleSeconds"`
}

var DefaultSettings = Settings{"Work day", "06:00", "07:30", "16:00", true, true, true, 45}

type Group struct {
	ID        int64    `json:"id"`
	Name      string   `json:"name"`
	HasKey    bool     `json:"hasKey"`
	Settings  Settings `json:"settings"`
	People    int      `json:"people"`
	Computers int      `json:"computers"`
	Banners   int      `json:"banners"`
}

const groupColumns = "g.id, g.name, EXISTS (SELECT 1 FROM group_keys k WHERE k.group_id = g.id AND k.revoked_at IS NULL), g.schedule_name, g.opens, g.late_after, g.checkout_from, g.show_face, " +
	"g.allow_card, g.allow_manual, g.idle_seconds, " +
	"(SELECT count(*) FROM staff s WHERE s.group_id = g.id AND s.active), " +
	"(SELECT count(*) FROM devices d WHERE d.group_id = g.id AND d.revoked_at IS NULL), " +
	"(SELECT count(*) FROM banners b WHERE b.group_id = g.id) FROM screen_groups g "

func scanGroup(row pgx.Row) (Group, error) {
	var g Group
	s := &g.Settings
	err := row.Scan(&g.ID, &g.Name, &g.HasKey, &s.ScheduleName, &s.Opens, &s.LateAfter, &s.CheckoutFrom, &s.ShowFace,
		&s.AllowCard, &s.AllowManual, &s.IdleSeconds, &g.People, &g.Computers, &g.Banners)
	return g, translate(err)
}

func (s *Store) Group(ctx context.Context, id int64) (Group, error) {
	return scanGroup(s.db.QueryRow(ctx, "SELECT "+groupColumns+"WHERE g.id = $1", id))
}

func (s *Store) Groups(ctx context.Context) ([]Group, error) {
	rows, err := s.db.Query(ctx, "SELECT "+groupColumns+"ORDER BY g.id")
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (Group, error) { return scanGroup(row) })
}

// CreateGroup saves a new group. With copyBannersFrom set, that group's banners are
// copied too. People, records, computers and keys are never copied.
func (s *Store) CreateGroup(ctx context.Context, name string, c Settings, copyBannersFrom int64) (id int64, err error) {
	err = s.inTx(ctx, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, "INSERT INTO screen_groups (name, schedule_name, opens, late_after, checkout_from, show_face, "+
			"allow_card, allow_manual, idle_seconds) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id",
			name, c.ScheduleName, c.Opens, c.LateAfter, c.CheckoutFrom, c.ShowFace, c.AllowCard, c.AllowManual, c.IdleSeconds).Scan(&id)
		if err != nil || copyBannersFrom == 0 {
			return translate(err)
		}
		_, err = tx.Exec(ctx, "INSERT INTO banners (group_id, content_type, image) "+
			"SELECT $1, content_type, image FROM banners WHERE group_id = $2 ORDER BY id", id, copyBannersFrom)
		return err
	})
	return id, err
}

func (s *Store) UpdateGroup(ctx context.Context, id int64, name string, c Settings) error {
	tag, err := s.db.Exec(ctx, "UPDATE screen_groups SET name=$2, schedule_name=$3, opens=$4, late_after=$5, checkout_from=$6, "+
		"show_face=$7, allow_card=$8, allow_manual=$9, idle_seconds=$10 WHERE id = $1",
		id, name, c.ScheduleName, c.Opens, c.LateAfter, c.CheckoutFrom, c.ShowFace, c.AllowCard, c.AllowManual, c.IdleSeconds)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return translate(err)
}

// GroupKey is one TOTP authenticator key belonging to a screen group.
type GroupKey struct {
	ID         int64      `json:"id"`
	Label      string     `json:"label"`
	CreatedAt  time.Time  `json:"createdAt"`
	LastUsedAt *time.Time `json:"lastUsedAt"`
	Revoked    bool       `json:"revoked"`
}

// AddGroupKey adds an active password-app key for a group without affecting existing keys or connected computers.
func (s *Store) AddGroupKey(ctx context.Context, groupID int64, label string, totpSecret []byte) (id int64, err error) {
	err = s.db.QueryRow(ctx, "INSERT INTO group_keys (group_id, label, totp_secret) "+
		"SELECT id, $2, $3 FROM screen_groups WHERE id = $1 RETURNING id", groupID, label, totpSecret).Scan(&id)
	return id, translate(err)
}

// ListGroupKeys returns a group's keys (active first, then revoked) without exposing TOTP secrets.
func (s *Store) ListGroupKeys(ctx context.Context, groupID int64) ([]GroupKey, error) {
	rows, err := s.db.Query(ctx, "SELECT id, label, created_at, last_used_at, revoked_at IS NOT NULL "+
		"FROM group_keys WHERE group_id = $1 ORDER BY revoked_at IS NOT NULL, id DESC", groupID)
	if err != nil {
		return nil, err
	}
	list, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (k GroupKey, err error) {
		err = row.Scan(&k.ID, &k.Label, &k.CreatedAt, &k.LastUsedAt, &k.Revoked)
		return k, err
	})
	if list == nil {
		list = []GroupKey{}
	}
	return list, err
}

// RevokeGroupKey disables one group key so it can no longer connect new computers.
func (s *Store) RevokeGroupKey(ctx context.Context, groupID, keyID int64, now time.Time) error {
	tag, err := s.db.Exec(ctx, "UPDATE group_keys SET revoked_at = coalesce(revoked_at, $3) WHERE id = $1 AND group_id = $2", keyID, groupID, now)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

// Timezone is shared by the whole institution. ErrNotFound means it is not set yet.
func (s *Store) Timezone(ctx context.Context) (zone string, err error) {
	err = s.db.QueryRow(ctx, "SELECT timezone FROM institution").Scan(&zone)
	return zone, translate(err)
}

func (s *Store) SaveTimezone(ctx context.Context, zone string) error {
	_, err := s.db.Exec(ctx, "INSERT INTO institution (timezone) VALUES ($1) ON CONFLICT (only_row) DO UPDATE SET timezone = $1", zone)
	return err
}

// Connected is a computer that has just been given its own key.
type Connected struct {
	ComputerID int64
	Screen     string
}

func addComputer(ctx context.Context, tx pgx.Tx, groupID int64, tokenHash []byte, now time.Time) (id int64, err error) {
	err = tx.QueryRow(ctx, "INSERT INTO devices (name, token_hash, group_id, last_seen_at) VALUES ('Computer', $1, $2, $3) RETURNING id",
		tokenHash, groupID, now).Scan(&id)
	return id, err
}

type activeGroupKey struct {
	id       int64
	secret   []byte
	lastStep int64
}

// ConnectByCode checks a password-app code against all active keys for the named group. The group
// is locked while checking, so codes sent together cannot pass the limit of wrong tries, and one
// code cannot connect two computers.
func (s *Store) ConnectByCode(ctx context.Context, name string, now time.Time, tokenHash []byte,
	verify func(secret []byte, lastStep int64) (int64, bool)) (c Connected, err error) {
	var verdict error
	err = s.inTx(ctx, func(tx pgx.Tx) error {
		var group int64
		var failures int
		var lockedUntil *time.Time
		err := tx.QueryRow(ctx, "SELECT id, name, totp_failures, totp_locked_until FROM screen_groups "+
			"WHERE lower(name) = lower($1) FOR UPDATE", name).
			Scan(&group, &c.Screen, &failures, &lockedUntil)
		if errors.Is(err, pgx.ErrNoRows) {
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
		keyRows, err := tx.Query(ctx, "SELECT id, totp_secret, totp_last_step FROM group_keys "+
			"WHERE group_id = $1 AND revoked_at IS NULL ORDER BY id FOR UPDATE", group)
		if err != nil {
			return err
		}
		keys, err := pgx.CollectRows(keyRows, func(row pgx.CollectableRow) (k activeGroupKey, err error) {
			err = row.Scan(&k.id, &k.secret, &k.lastStep)
			return k, err
		})
		if err != nil {
			return err
		}
		if len(keys) == 0 {
			verdict = ErrWrongSecret
			return nil
		}
		for _, k := range keys {
			step, ok := verify(k.secret, k.lastStep)
			if !ok {
				continue
			}
			if _, err := tx.Exec(ctx, "UPDATE group_keys SET totp_last_step = $1, last_used_at = $2 WHERE id = $3", step, now, k.id); err != nil {
				return err
			}
			if _, err := tx.Exec(ctx, "UPDATE screen_groups SET totp_failures = 0, totp_locked_until = NULL WHERE id = $1", group); err != nil {
				return err
			}
			c.ComputerID, err = addComputer(ctx, tx, group, tokenHash, now)
			return err
		}
		verdict = ErrWrongSecret
		failures, lockedUntil = failures+1, nil
		if failures >= maxFailures {
			until := now.Add(lockFor)
			failures, lockedUntil = 0, &until
		}
		_, err = tx.Exec(ctx, "UPDATE screen_groups SET totp_failures = $1, totp_locked_until = $2 WHERE id = $3", failures, lockedUntil, group)
		return err
	})
	if err == nil {
		err = verdict
	}
	return c, err
}
