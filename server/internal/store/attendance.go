package store

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"mas/server/internal/attendance"
)

// Schedule is what the attendance rules need: a group's times and the institution's time zone.
type Schedule struct {
	LateAfter    string
	CheckoutFrom string
	Timezone     string
}

// Rules turns the stored text values into the values the attendance rules use.
func (c Schedule) Rules() (attendance.DayRules, error) {
	late, err1 := attendance.ParseClock(c.LateAfter)
	out, err2 := attendance.ParseClock(c.CheckoutFrom)
	zone, err3 := time.LoadLocation(c.Timezone)
	if c.Timezone == "" || c.Timezone == "Local" {
		err3 = errors.New("a named time zone is required")
	}
	return attendance.DayRules{LateAfter: late, CheckoutFrom: out, Location: zone}, errors.Join(err1, err2, err3)
}

type querier interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

// CurrentSchedule is a group's rules as they are now. ErrNotFound: no time zone yet.
func (s *Store) CurrentSchedule(ctx context.Context, group int64) (Schedule, error) {
	var c Schedule
	err := s.db.QueryRow(ctx, "SELECT g.late_after, g.checkout_from, i.timezone FROM screen_groups g, institution i WHERE g.id = $1", group).
		Scan(&c.LateAfter, &c.CheckoutFrom, &c.Timezone)
	return c, translate(err)
}

func dayCopy(ctx context.Context, q querier, group int64, date string) (Schedule, error) {
	var c Schedule
	err := q.QueryRow(ctx, "SELECT late_after, checkout_from, timezone FROM workdays WHERE group_id = $1 AND work_date = $2", group, date).
		Scan(&c.LateAfter, &c.CheckoutFrom, &c.Timezone)
	return c, translate(err)
}

// useDay copies the group's rules onto a date the first time the date is written to.
func useDay(ctx context.Context, tx pgx.Tx, group int64, date string, current Schedule) error {
	_, err := tx.Exec(ctx, "INSERT INTO workdays (group_id, work_date, late_after, checkout_from, timezone) VALUES ($1,$2,$3,$4,$5) "+
		"ON CONFLICT DO NOTHING", group, date, current.LateAfter, current.CheckoutFrom, current.Timezone)
	return err
}

// DayRules returns a date's own copy of the rules, or the current ones if the date is unused.
func (s *Store) DayRules(ctx context.Context, group int64, date string) (attendance.DayRules, error) {
	c, err := dayCopy(ctx, s.db, group, date)
	if errors.Is(err, ErrNotFound) {
		c, err = s.CurrentSchedule(ctx, group)
	}
	if err != nil {
		return attendance.DayRules{}, err
	}
	return c.Rules()
}

type Event struct {
	ID         string
	DeviceID   int64
	StaffID    *int64
	Method     string
	Submitted  string
	CapturedAt time.Time
	ReceivedAt time.Time
	WorkDate   string
	ApproverID *int64
	Reason     string
	ClockFlag  bool
}

type SavedEvent struct {
	StaffID    *int64
	Name       string
	Method     string
	CapturedAt time.Time
	WorkDate   string
}

// AddEvent stores an event once. For an ID already stored it changes nothing and
// returns the earlier event with added=false.
func (s *Store) AddEvent(ctx context.Context, group int64, e Event, current Schedule) (saved SavedEvent, added bool, err error) {
	err = s.inTx(ctx, func(tx pgx.Tx) error {
		if err := useDay(ctx, tx, group, e.WorkDate, current); err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, "INSERT INTO checkin_events (id, device_id, staff_id, method, submitted, captured_at, "+
			"received_at, work_date, approver_id, reason, clock_flag) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) "+
			"ON CONFLICT (id) DO NOTHING", e.ID, e.DeviceID, e.StaffID, e.Method, e.Submitted, e.CapturedAt,
			e.ReceivedAt, e.WorkDate, e.ApproverID, e.Reason, e.ClockFlag)
		if err != nil {
			return err
		}
		added = tag.RowsAffected() == 1
		return tx.QueryRow(ctx, "SELECT e.staff_id, coalesce(s.name, ''), e.method, e.captured_at, e.work_date::text "+
			"FROM checkin_events e LEFT JOIN staff s ON s.id = e.staff_id WHERE e.id = $1", e.ID).
			Scan(&saved.StaffID, &saved.Name, &saved.Method, &saved.CapturedAt, &saved.WorkDate)
	})
	return saved, added, translate(err)
}

func (s *Store) RecentEvents(ctx context.Context, group int64, date string, limit int) ([]SavedEvent, error) {
	rows, err := s.db.Query(ctx, "SELECT e.staff_id, s.name, e.method, e.captured_at, e.work_date::text "+
		"FROM checkin_events e JOIN staff s ON s.id = e.staff_id WHERE e.work_date = $1 AND s.group_id = $3 "+
		"ORDER BY e.captured_at DESC, e.id LIMIT $2", date, limit, group)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []SavedEvent{}
	for rows.Next() {
		var e SavedEvent
		if err := rows.Scan(&e.StaffID, &e.Name, &e.Method, &e.CapturedAt, &e.WorkDate); err != nil {
			return nil, err
		}
		list = append(list, e)
	}
	return list, rows.Err()
}

func (s *Store) CountUnmatched(ctx context.Context, group int64, date string) (n int, err error) {
	err = s.db.QueryRow(ctx, "SELECT count(*) FROM checkin_events e JOIN devices d ON d.id = e.device_id "+
		"WHERE e.work_date = $1 AND e.staff_id IS NULL AND d.group_id = $2", date, group).Scan(&n)
	return n, err
}

// DayRow is one person's record for one day.
type DayRow struct {
	StaffID      int64
	Code         string
	Name         string
	Section      string
	Record       attendance.Record
	Method       string // how the time in was captured: card, manual, admin or empty
	ClockWarning bool
}

type queryer interface {
	querier
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

// dayRows builds the records for a date. With ids set, only those people are returned.
func dayRows(ctx context.Context, q queryer, group int64, date string, rules attendance.DayRules, ids []int64) ([]DayRow, error) {
	// Removed staff stay visible on days where they have events or an admin value.
	people, err := q.Query(ctx, "SELECT s.id, s.staff_code, s.name, s.section, o.status, o.time_in, o.time_out "+
		"FROM staff s LEFT JOIN record_overrides o ON o.staff_id = s.id AND o.work_date = $1 "+
		"WHERE (s.active OR o.staff_id IS NOT NULL OR EXISTS (SELECT 1 FROM checkin_events e "+
		"WHERE e.staff_id = s.id AND e.work_date = $1)) AND ($2::bigint[] IS NULL OR s.id = ANY($2)) AND s.group_id = $3 "+
		"ORDER BY s.staff_code", date, ids, group)
	if err != nil {
		return nil, err
	}
	defer people.Close()
	list := []DayRow{}
	overrides := map[int64]*attendance.Override{}
	for people.Next() {
		var row DayRow
		var status, timeIn, timeOut *string
		if err := people.Scan(&row.StaffID, &row.Code, &row.Name, &row.Section, &status, &timeIn, &timeOut); err != nil {
			return nil, err
		}
		if status != nil {
			overrides[row.StaffID] = &attendance.Override{
				Status: attendance.Status(*status), TimeIn: optionalClock(*timeIn), TimeOut: optionalClock(*timeOut),
			}
		}
		list = append(list, row)
	}
	if err := people.Err(); err != nil {
		return nil, err
	}

	events, err := q.Query(ctx, "SELECT staff_id, method, captured_at, clock_flag FROM checkin_events "+
		"WHERE work_date = $1 AND staff_id IS NOT NULL AND ($2::bigint[] IS NULL OR staff_id = ANY($2)) "+
		"ORDER BY captured_at, id", date, ids)
	if err != nil {
		return nil, err
	}
	defer events.Close()
	times := map[int64][]time.Time{}
	firstMethod := map[int64]string{}
	flagged := map[int64]bool{}
	for events.Next() {
		var id int64
		var method string
		var captured time.Time
		var flag bool
		if err := events.Scan(&id, &method, &captured, &flag); err != nil {
			return nil, err
		}
		times[id] = append(times[id], captured)
		flagged[id] = flagged[id] || flag
		if firstMethod[id] == "" && attendance.Direction(captured, rules) == "in" {
			firstMethod[id] = method
		}
	}
	for i := range list {
		id := list[i].StaffID
		list[i].Record = attendance.Derive(times[id], rules, overrides[id])
		list[i].ClockWarning = flagged[id]
		list[i].Method = firstMethod[id]
		if overrides[id] != nil {
			list[i].Method = ""
			if list[i].Record.TimeIn != nil {
				list[i].Method = "admin"
			}
		}
	}
	return list, events.Err()
}

func optionalClock(s string) *attendance.Clock {
	c, err := attendance.ParseClock(s)
	if err != nil {
		return nil
	}
	return &c
}

// ClockText is "" for a missing time.
func ClockText(c *attendance.Clock) string {
	if c == nil {
		return ""
	}
	return c.String()
}

func (s *Store) DayRows(ctx context.Context, group int64, date string, rules attendance.DayRules) ([]DayRow, error) {
	return dayRows(ctx, s.db, group, date, rules, nil)
}

// PersonDay reads one person's record without building everyone else's.
func (s *Store) PersonDay(ctx context.Context, group int64, date string, rules attendance.DayRules, staffID int64) (DayRow, error) {
	rows, err := dayRows(ctx, s.db, group, date, rules, []int64{staffID})
	if err != nil {
		return DayRow{}, err
	}
	if len(rows) != 1 {
		return DayRow{}, ErrNotFound
	}
	return rows[0], nil
}

type RecordValue struct {
	Status  attendance.Status `json:"status"`
	TimeIn  string            `json:"timeIn"`
	TimeOut string            `json:"timeOut"`
}

type Change struct {
	GroupID  int64
	Date     string
	StaffIDs []int64
	UserID   int64
	Status   attendance.Status
	// A nil time keeps the person's current time.
	TimeIn, TimeOut *string
	Reason          string
	At              time.Time
}

// ChangeRecords sets an admin value for several people, with history, or changes nothing.
func (s *Store) ChangeRecords(ctx context.Context, change Change, current Schedule) error {
	return s.inTx(ctx, func(tx pgx.Tx) error {
		// Locking the people makes two admins take turns, so each history entry has the true old value.
		var found int
		err := tx.QueryRow(ctx, "SELECT count(*) FROM (SELECT id FROM staff WHERE id = ANY($1) AND group_id = $2 ORDER BY id FOR UPDATE) locked",
			change.StaffIDs, change.GroupID).Scan(&found)
		if err != nil {
			return err
		}
		if found != len(change.StaffIDs) {
			return ErrNotFound
		}
		if err := useDay(ctx, tx, change.GroupID, change.Date, current); err != nil {
			return err
		}
		copied, err := dayCopy(ctx, tx, change.GroupID, change.Date)
		if err != nil {
			return err
		}
		rules, err := copied.Rules()
		if err != nil {
			return err
		}
		rows, err := dayRows(ctx, tx, change.GroupID, change.Date, rules, change.StaffIDs)
		if err != nil {
			return err
		}
		if len(rows) != len(change.StaffIDs) {
			return ErrNotFound
		}
		came := change.Status == attendance.OnTime || change.Status == attendance.Late
		for _, row := range rows {
			old := RecordValue{row.Record.Status, ClockText(row.Record.TimeIn), ClockText(row.Record.TimeOut)}
			next := RecordValue{Status: change.Status}
			if came {
				next.TimeIn, next.TimeOut = old.TimeIn, old.TimeOut
				if change.TimeIn != nil {
					next.TimeIn = *change.TimeIn
				}
				if change.TimeOut != nil {
					next.TimeOut = *change.TimeOut
				}
			}
			_, err := tx.Exec(ctx, "INSERT INTO record_overrides (staff_id, work_date, status, time_in, time_out) "+
				"VALUES ($1,$2,$3,$4,$5) ON CONFLICT (staff_id, work_date) DO UPDATE SET status = $3, time_in = $4, time_out = $5",
				row.StaffID, change.Date, next.Status, next.TimeIn, next.TimeOut)
			if err != nil {
				return err
			}
			_, err = tx.Exec(ctx, "INSERT INTO record_changes (staff_id, work_date, user_id, changed_at, old_value, new_value, reason) "+
				"VALUES ($1,$2,$3,$4,$5,$6,$7)", row.StaffID, change.Date, change.UserID, change.At, old, next, change.Reason)
			if err != nil {
				return err
			}
		}
		return nil
	})
}

type HistoryEntry struct {
	At     time.Time   `json:"at"`
	By     string      `json:"by"`
	Reason string      `json:"reason"`
	Old    RecordValue `json:"old"`
	New    RecordValue `json:"new"`
}

func (s *Store) History(ctx context.Context, date string, staffID int64) ([]HistoryEntry, error) {
	rows, err := s.db.Query(ctx, "SELECT c.changed_at, u.username, c.reason, c.old_value, c.new_value FROM record_changes c "+
		"JOIN users u ON u.id = c.user_id WHERE c.work_date = $1 AND c.staff_id = $2 ORDER BY c.id DESC LIMIT 100", date, staffID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []HistoryEntry{}
	for rows.Next() {
		var h HistoryEntry
		if err := rows.Scan(&h.At, &h.By, &h.Reason, &h.Old, &h.New); err != nil {
			return nil, err
		}
		list = append(list, h)
	}
	return list, rows.Err()
}
