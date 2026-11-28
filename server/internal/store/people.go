package store

import (
	"context"

	"github.com/jackc/pgx/v5"
)

type Staff struct {
	ID         int64  `json:"id"`
	GroupID    int64  `json:"groupId"` // the screen group, fixed when the person is added
	Code       string `json:"code"`
	Name       string `json:"name"`
	Section    string `json:"section"`
	Active     bool   `json:"active"`
	CardNumber string `json:"cardNumber"`
}

// StaffPatch changes only the fields that are set. An empty card number removes the card.
type StaffPatch struct {
	Name       *string `json:"name"`
	Section    *string `json:"section"`
	Active     *bool   `json:"active"`
	CardNumber *string `json:"cardNumber"`
}

const staffColumns = "s.id, s.group_id, s.staff_code, s.name, s.section, s.active, coalesce(c.card_number, '') " +
	"FROM staff s LEFT JOIN cards c ON c.staff_id = s.id "

func scanStaff(row pgx.Row) (Staff, error) {
	var p Staff
	err := row.Scan(&p.ID, &p.GroupID, &p.Code, &p.Name, &p.Section, &p.Active, &p.CardNumber)
	return p, translate(err)
}

func setCard(ctx context.Context, tx pgx.Tx, staffID int64, number string) error {
	if _, err := tx.Exec(ctx, "DELETE FROM cards WHERE staff_id = $1", staffID); err != nil || number == "" {
		return err
	}
	_, err := tx.Exec(ctx, "INSERT INTO cards (card_number, staff_id) VALUES ($1, $2)", number, staffID)
	return translate(err)
}

func (s *Store) CreateStaff(ctx context.Context, p Staff) (int64, error) {
	var id int64
	err := s.inTx(ctx, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, "INSERT INTO staff (staff_code, name, section, group_id) VALUES ($1, $2, $3, $4) RETURNING id",
			p.Code, p.Name, p.Section, p.GroupID).Scan(&id)
		if err != nil {
			return translate(err)
		}
		return setCard(ctx, tx, id, p.CardNumber)
	})
	return id, err
}

func (s *Store) UpdateStaff(ctx context.Context, id int64, patch StaffPatch) error {
	return s.inTx(ctx, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, "UPDATE staff SET name = coalesce($1, name), section = coalesce($2, section), "+
			"active = coalesce($3, active) WHERE id = $4", patch.Name, patch.Section, patch.Active, id)
		if err != nil {
			return translate(err)
		}
		if tag.RowsAffected() == 0 {
			return ErrNotFound
		}
		if patch.CardNumber == nil {
			return nil
		}
		return setCard(ctx, tx, id, *patch.CardNumber)
	})
}

func (s *Store) StaffByID(ctx context.Context, id int64) (Staff, error) {
	return scanStaff(s.db.QueryRow(ctx, "SELECT "+staffColumns+"WHERE s.id = $1", id))
}

func (s *Store) ListStaff(ctx context.Context, group int64, search string, limit, offset int) ([]Staff, int, error) {
	const where = "WHERE s.group_id = $1 AND ($2 = '' OR strpos(lower(s.staff_code || ' ' || s.name), lower($2)) > 0) "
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

// ActiveStaffByCard and ActiveStaffByCode only find people of the screen's own group.
func (s *Store) ActiveStaffByCard(ctx context.Context, group int64, number string) (Staff, error) {
	return scanStaff(s.db.QueryRow(ctx, "SELECT "+staffColumns+"WHERE c.card_number = $2 AND s.group_id = $1 AND s.active", group, number))
}

func (s *Store) ActiveStaffByCode(ctx context.Context, group int64, code string) (Staff, error) {
	return scanStaff(s.db.QueryRow(ctx, "SELECT "+staffColumns+"WHERE s.staff_code = $2 AND s.group_id = $1 AND s.active", group, code))
}
