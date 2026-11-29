package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

type Staff struct {
	ID       int64  `json:"id"`
	GroupID  int64  `json:"groupId"` // the screen group, fixed when the person is added
	Code     string `json:"code"`
	Name     string `json:"name"`
	Class    string `json:"class"`
	Active   bool   `json:"active"`
	CardCode string `json:"cardCode"`
	HasFace  bool   `json:"hasFace"`
	// When and by whom consent for the face data was recorded; empty if it never was.
	FaceConsentAt *time.Time `json:"faceConsentAt"`
	FaceConsentBy string     `json:"faceConsentBy"`
	// Photo changes whenever the photo does; empty means there is none.
	Photo string `json:"photo"`
}

// FaceUsable reports whether check-in may use this person's face data.
func (p Staff) FaceUsable() bool { return p.HasFace && p.FaceConsentAt != nil }

// StaffPatch changes only the fields that are set.
type StaffPatch struct {
	Name     *string `json:"name"`
	Class    *string `json:"class"`
	Active   *bool   `json:"active"`
	CardCode *string `json:"cardCode"`
}

const staffColumns = "s.id, s.group_id, s.staff_code, s.name, s.class, s.active, coalesce(c.card_number, ''), " +
	"EXISTS (SELECT 1 FROM face_data f WHERE f.staff_id = s.id), " +
	"(SELECT max(f.consented_at) FROM face_data f WHERE f.staff_id = s.id), " +
	"coalesce((SELECT max(f.consent_recorded_by) FROM face_data f WHERE f.staff_id = s.id), ''), " +
	"coalesce((SELECT (extract(epoch FROM ph.updated_at) * 1000000)::bigint::text FROM staff_photos ph WHERE ph.staff_id = s.id), '') " +
	"FROM staff s LEFT JOIN cards c ON c.staff_id = s.id "

func scanStaff(row pgx.Row) (Staff, error) {
	var p Staff
	err := row.Scan(&p.ID, &p.GroupID, &p.Code, &p.Name, &p.Class, &p.Active, &p.CardCode, &p.HasFace, &p.FaceConsentAt, &p.FaceConsentBy, &p.Photo)
	return p, translate(err)
}

func setCard(ctx context.Context, tx pgx.Tx, staffID int64, code string) error {
	if code == "" {
		return errors.New("card code is required")
	}
	if _, err := tx.Exec(ctx, "DELETE FROM cards WHERE staff_id = $1", staffID); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, "INSERT INTO cards (card_number, staff_id) VALUES ($1, $2)", code, staffID)
	return translate(err)
}

func (s *Store) CreateStaff(ctx context.Context, p Staff) (int64, error) {
	var id int64
	err := s.inTx(ctx, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, "INSERT INTO staff (staff_code, name, class, group_id) VALUES ($1, $2, $3, $4) RETURNING id",
			p.Code, p.Name, p.Class, p.GroupID).Scan(&id)
		if err != nil {
			return translate(err)
		}
		return setCard(ctx, tx, id, p.CardCode)
	})
	return id, err
}

func (s *Store) UpdateStaff(ctx context.Context, id int64, patch StaffPatch) error {
	return s.inTx(ctx, func(tx pgx.Tx) error {
		// Turning a person off deletes their face data (decision P-06) and their photo. Only
		// the change from on to off does this; data left from before is for the owner to
		// decide about.
		if patch.Active != nil && !*patch.Active {
			for _, table := range []string{"face_data", "staff_photos"} {
				if _, err := tx.Exec(ctx, "DELETE FROM "+table+" WHERE staff_id = "+
					"(SELECT id FROM staff WHERE id = $1 AND active FOR UPDATE)", id); err != nil {
					return err
				}
			}
		}
		tag, err := tx.Exec(ctx, "UPDATE staff SET name = coalesce($1, name), class = coalesce($2, class), "+
			"active = coalesce($3, active) WHERE id = $4", patch.Name, patch.Class, patch.Active, id)
		if err != nil {
			return translate(err)
		}
		if tag.RowsAffected() == 0 {
			return ErrNotFound
		}
		if patch.CardCode == nil {
			return nil
		}
		return setCard(ctx, tx, id, *patch.CardCode)
	})
}

func (s *Store) StaffByID(ctx context.Context, id int64) (Staff, error) {
	return scanStaff(s.db.QueryRow(ctx, "SELECT "+staffColumns+"WHERE s.id = $1", id))
}

func (s *Store) ListStaff(ctx context.Context, group int64, search string, limit, offset int) ([]Staff, int, error) {
	const where = "WHERE s.group_id = $1 AND ($2 = '' OR strpos(lower(s.staff_code || ' ' || s.name || ' ' || s.class), lower($2)) > 0) "
	var total int
	if err := s.db.QueryRow(ctx, "SELECT count(*) FROM staff s "+where, group, search).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.Query(ctx, "SELECT "+staffColumns+where+"ORDER BY s.staff_code LIMIT $3 OFFSET $4", group, search, limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	list := []Staff{}
	for rows.Next() {
		p, err := scanStaff(rows)
		if err != nil {
			return nil, 0, err
		}
		list = append(list, p)
	}
	return list, total, rows.Err()
}

// ActiveStaffByCard only finds people of the screen's own group.
func (s *Store) ActiveStaffByCard(ctx context.Context, group int64, number string) (Staff, error) {
	return scanStaff(s.db.QueryRow(ctx, "SELECT "+staffColumns+"WHERE c.card_number = $2 AND s.group_id = $1 AND s.active", group, number))
}

func (s *Store) ActiveStaffByID(ctx context.Context, group, id int64) (Staff, error) {
	return scanStaff(s.db.QueryRow(ctx, "SELECT "+staffColumns+"WHERE s.id = $2 AND s.group_id = $1 AND s.active", group, id))
}

type FaceRecord struct {
	StaffID  int64
	Name     string
	Template []byte
}

func (s *Store) GroupFaceData(ctx context.Context, group int64) ([]FaceRecord, error) {
	rows, err := s.db.Query(ctx, "SELECT s.id, s.name, f.template FROM face_data f JOIN staff s ON s.id = f.staff_id "+
		"WHERE s.group_id = $1 AND s.active AND f.consented_at IS NOT NULL ORDER BY s.id", group)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []FaceRecord{}
	for rows.Next() {
		var r FaceRecord
		if err := rows.Scan(&r.StaffID, &r.Name, &r.Template); err != nil {
			return nil, err
		}
		list = append(list, r)
	}
	return list, rows.Err()
}

// lockActive holds the person's row, so that they cannot be turned off while their face
// data is being saved.
func lockActive(ctx context.Context, tx pgx.Tx, staffID int64) error {
	var active bool
	if err := tx.QueryRow(ctx, "SELECT active FROM staff WHERE id = $1 FOR UPDATE", staffID).Scan(&active); err != nil {
		return translate(err)
	}
	if !active {
		return ErrInactive
	}
	return nil
}

// SaveFaceData replaces a person's face data. The caller has been told that the person
// consented; who recorded that, and when, is kept with the data.
func (s *Store) SaveFaceData(ctx context.Context, staffID int64, template []byte, recordedBy string, at time.Time) error {
	return s.inTx(ctx, func(tx pgx.Tx) error {
		if err := lockActive(ctx, tx, staffID); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, "DELETE FROM face_data WHERE staff_id = $1", staffID); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, "INSERT INTO face_data (staff_id, template, consented_at, consent_recorded_by) VALUES ($1, $2, $3, $4)",
			staffID, template, at, recordedBy)
		return err
	})
}

// ConfirmFaceConsent records consent for face data saved without it. A record that
// already exists is not changed.
func (s *Store) ConfirmFaceConsent(ctx context.Context, staffID int64, recordedBy string, at time.Time) error {
	return s.inTx(ctx, func(tx pgx.Tx) error {
		if err := lockActive(ctx, tx, staffID); err != nil {
			return err
		}
		var has bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM face_data WHERE staff_id = $1)", staffID).Scan(&has); err != nil {
			return err
		}
		if !has {
			return ErrNotFound
		}
		_, err := tx.Exec(ctx, "UPDATE face_data SET consented_at = $2, consent_recorded_by = $3 WHERE staff_id = $1 AND consented_at IS NULL",
			staffID, at, recordedBy)
		return err
	})
}

func (s *Store) DeleteFaceData(ctx context.Context, staffID int64) error {
	_, err := s.db.Exec(ctx, "DELETE FROM face_data WHERE staff_id = $1", staffID)
	return err
}
