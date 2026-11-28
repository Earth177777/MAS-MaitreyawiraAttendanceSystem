package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// Device is one connected computer.
type Device struct {
	ID        int64
	GroupID   int64
	GroupName string
	Revoked   bool
	LastSeen  *time.Time
}

// SeeDevice finds a connected computer by its key and notes when it was last seen.
func (s *Store) SeeDevice(ctx context.Context, tokenHash []byte, now time.Time) (Device, error) {
	var d Device
	err := s.db.QueryRow(ctx, "UPDATE devices d SET last_seen_at = $2 FROM screen_groups g WHERE d.token_hash = $1 "+
		"AND d.revoked_at IS NULL AND g.id = d.group_id RETURNING d.id, g.id, g.name", tokenHash, now).Scan(&d.ID, &d.GroupID, &d.GroupName)
	return d, translate(err)
}

func (s *Store) Device(ctx context.Context, id int64) (Device, error) {
	var d Device
	err := s.db.QueryRow(ctx, "SELECT id, group_id FROM devices WHERE id = $1", id).Scan(&d.ID, &d.GroupID)
	return d, translate(err)
}

func (s *Store) ListDevices(ctx context.Context, group int64) ([]Device, error) {
	rows, err := s.db.Query(ctx, "SELECT id, group_id, revoked_at IS NOT NULL, last_seen_at FROM devices WHERE group_id = $1 ORDER BY id", group)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (d Device, err error) {
		err = row.Scan(&d.ID, &d.GroupID, &d.Revoked, &d.LastSeen)
		return d, err
	})
}

func (s *Store) RevokeDevice(ctx context.Context, id int64, now time.Time) error {
	tag, err := s.db.Exec(ctx, "UPDATE devices SET revoked_at = coalesce(revoked_at, $2) WHERE id = $1", id, now)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}

// MaxBanners, per group, keeps the download for each check-in screen reasonable.
const MaxBanners = 10

var ErrFull = errors.New("the list is full")

func (s *Store) AddBanner(ctx context.Context, group int64, contentType string, image []byte) (id int64, err error) {
	err = s.inTx(ctx, func(tx pgx.Tx) error {
		// Uploads take turns, so two sent at once cannot pass the limit together.
		if _, err := tx.Exec(ctx, "LOCK TABLE banners IN EXCLUSIVE MODE"); err != nil {
			return err
		}
		var count int
		if err := tx.QueryRow(ctx, "SELECT count(*) FROM banners WHERE group_id = $1", group).Scan(&count); err != nil {
			return err
		}
		if count >= MaxBanners {
			return ErrFull
		}
		return tx.QueryRow(ctx, "INSERT INTO banners (group_id, content_type, image) VALUES ($1, $2, $3) RETURNING id",
			group, contentType, image).Scan(&id)
	})
	return id, err
}

// BannerIDs lists a group's banners in the order they are shown.
func (s *Store) BannerIDs(ctx context.Context, group int64) ([]int64, error) {
	rows, err := s.db.Query(ctx, "SELECT id FROM banners WHERE group_id = $1 ORDER BY id", group)
	if err != nil {
		return nil, err
	}
	ids, err := pgx.CollectRows(rows, pgx.RowTo[int64])
	if ids == nil {
		ids = []int64{}
	}
	return ids, err
}

func (s *Store) Banner(ctx context.Context, id int64) (group int64, contentType string, image []byte, err error) {
	err = s.db.QueryRow(ctx, "SELECT group_id, content_type, image FROM banners WHERE id = $1", id).Scan(&group, &contentType, &image)
	return group, contentType, image, translate(err)
}

func (s *Store) DeleteBanner(ctx context.Context, id int64) error {
	tag, err := s.db.Exec(ctx, "DELETE FROM banners WHERE id = $1", id)
	if err == nil && tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return err
}
