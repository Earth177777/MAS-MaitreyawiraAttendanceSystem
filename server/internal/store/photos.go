package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// SavePhoto sets or replaces a person's photo. The image is already a checked JPEG.
func (s *Store) SavePhoto(ctx context.Context, staffID int64, image []byte, at time.Time) error {
	return s.inTx(ctx, func(tx pgx.Tx) error {
		if err := lockActive(ctx, tx, staffID); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, "INSERT INTO staff_photos (staff_id, image, updated_at) VALUES ($1, $2, $3) "+
			"ON CONFLICT (staff_id) DO UPDATE SET image = $2, updated_at = $3", staffID, image, at)
		return err
	})
}

func (s *Store) DeletePhoto(ctx context.Context, staffID int64) error {
	_, err := s.db.Exec(ctx, "DELETE FROM staff_photos WHERE staff_id = $1", staffID)
	return err
}

func (s *Store) Photo(ctx context.Context, staffID int64) (image []byte, err error) {
	err = s.db.QueryRow(ctx, "SELECT image FROM staff_photos WHERE staff_id = $1", staffID).Scan(&image)
	return image, translate(err)
}

// ScreenPhoto is the photo a check-in screen may load: only of an active person of its
// own group who has checked in on the given day. So a screen's key cannot be used to
// collect everyone's photos.
func (s *Store) ScreenPhoto(ctx context.Context, group, staffID int64, date string) (image []byte, err error) {
	err = s.db.QueryRow(ctx, "SELECT p.image FROM staff_photos p JOIN staff s ON s.id = p.staff_id "+
		"WHERE s.id = $1 AND s.group_id = $2 AND s.active "+
		"AND EXISTS (SELECT 1 FROM checkin_events e WHERE e.staff_id = s.id AND e.work_date = $3)", staffID, group, date).Scan(&image)
	return image, translate(err)
}
