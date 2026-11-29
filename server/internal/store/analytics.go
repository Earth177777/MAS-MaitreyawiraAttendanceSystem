package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"

	"mas/server/internal/attendance"
)

type RangeEvent struct {
	WorkDate   string
	StaffID    *int64
	Method     string
	CapturedAt time.Time
	ClockFlag  bool
}

type RangeData struct {
	Staff          []Staff
	Workdays       map[string]attendance.DayRules
	Overrides      map[string]map[int64]attendance.Override
	Events         []RangeEvent
	UnmatchedByDay map[string]int
	EditCounts     map[int64]int
	TotalEdits     int
}

// RangeData fetches all staff, rules, overrides, events, and audit counts for [from, to] in 5 batch queries.
func (s *Store) RangeData(ctx context.Context, group int64, from, to string) (RangeData, error) {
	out := RangeData{
		Workdays:       map[string]attendance.DayRules{},
		Overrides:      map[string]map[int64]attendance.Override{},
		UnmatchedByDay: map[string]int{},
		EditCounts:     map[int64]int{},
	}

	staffRows, err := s.db.Query(ctx, "SELECT "+staffColumns+
		"WHERE s.group_id = $1 AND (s.active OR EXISTS (SELECT 1 FROM record_overrides o WHERE o.staff_id = s.id AND o.work_date BETWEEN $2 AND $3) "+
		"OR EXISTS (SELECT 1 FROM checkin_events e WHERE e.staff_id = s.id AND e.work_date BETWEEN $2 AND $3)) ORDER BY s.staff_code",
		group, from, to)
	if err != nil {
		return out, err
	}
	defer staffRows.Close()
	for staffRows.Next() {
		p, err := scanStaff(staffRows)
		if err != nil {
			return out, err
		}
		out.Staff = append(out.Staff, p)
	}
	if err := staffRows.Err(); err != nil {
		return out, err
	}

	dayRows, err := s.db.Query(ctx, "SELECT work_date::text, late_after, checkout_from, timezone FROM workdays WHERE group_id = $1 AND work_date BETWEEN $2 AND $3", group, from, to)
	if err != nil {
		return out, err
	}
	defer dayRows.Close()
	for dayRows.Next() {
		var d string
		var sched Schedule
		if err := dayRows.Scan(&d, &sched.LateAfter, &sched.CheckoutFrom, &sched.Timezone); err != nil {
			return out, err
		}
		rules, err := sched.Rules()
		if err != nil {
			return out, err
		}
		out.Workdays[d] = rules
	}
	if err := dayRows.Err(); err != nil {
		return out, err
	}

	ovrRows, err := s.db.Query(ctx, "SELECT o.work_date::text, o.staff_id, o.status, o.time_in, o.time_out "+
		"FROM record_overrides o JOIN staff s ON s.id = o.staff_id WHERE s.group_id = $1 AND o.work_date BETWEEN $2 AND $3", group, from, to)
	if err != nil {
		return out, err
	}
	defer ovrRows.Close()
	for ovrRows.Next() {
		var d, status, timeIn, timeOut string
		var staffID int64
		if err := ovrRows.Scan(&d, &staffID, &status, &timeIn, &timeOut); err != nil {
			return out, err
		}
		if out.Overrides[d] == nil {
			out.Overrides[d] = map[int64]attendance.Override{}
		}
		out.Overrides[d][staffID] = attendance.Override{
			Status:  attendance.Status(status),
			TimeIn:  optionalClock(timeIn),
			TimeOut: optionalClock(timeOut),
		}
	}
	if err := ovrRows.Err(); err != nil {
		return out, err
	}

	evRows, err := s.db.Query(ctx, "SELECT e.work_date::text, e.staff_id, e.method, e.captured_at, e.clock_flag "+
		"FROM checkin_events e JOIN devices d ON d.id = e.device_id WHERE d.group_id = $1 AND e.work_date BETWEEN $2 AND $3 ORDER BY e.captured_at, e.id",
		group, from, to)
	if err != nil {
		return out, err
	}
	defer evRows.Close()
	for evRows.Next() {
		var ev RangeEvent
		if err := evRows.Scan(&ev.WorkDate, &ev.StaffID, &ev.Method, &ev.CapturedAt, &ev.ClockFlag); err != nil {
			return out, err
		}
		if ev.StaffID == nil {
			out.UnmatchedByDay[ev.WorkDate]++
		} else {
			out.Events = append(out.Events, ev)
		}
	}
	if err := evRows.Err(); err != nil {
		return out, err
	}

	editRows, err := s.db.Query(ctx, "SELECT c.staff_id, count(*) FROM record_changes c JOIN staff s ON s.id = c.staff_id "+
		"WHERE s.group_id = $1 AND c.work_date BETWEEN $2 AND $3 GROUP BY c.staff_id", group, from, to)
	if err != nil {
		return out, err
	}
	defer editRows.Close()
	for editRows.Next() {
		var staffID int64
		var n int
		if err := editRows.Scan(&staffID, &n); err != nil {
			return out, err
		}
		out.EditCounts[staffID] = n
		out.TotalEdits += n
	}
	return out, editRows.Err()
}

// CheckinRow is one check-in attempt, for the report's downloads. What was typed or tapped
// is left out, because it can be a card code.
type CheckinRow struct {
	WorkDate                                              string
	CapturedAt, ReceivedAt                                time.Time
	Code, Name, Class, Method, Computer, Approver, Reason string
	Matched, ClockFlag                                    bool
}

func (s *Store) CheckinLog(ctx context.Context, group int64, from, to string) ([]CheckinRow, error) {
	rows, err := s.db.Query(ctx, "SELECT e.work_date::text, e.captured_at, e.received_at, coalesce(p.staff_code, ''), coalesce(p.name, ''), "+
		"coalesce(p.class, ''), e.method, d.name, coalesce(u.username, ''), e.reason, e.staff_id IS NOT NULL, e.clock_flag "+
		"FROM checkin_events e JOIN devices d ON d.id = e.device_id LEFT JOIN staff p ON p.id = e.staff_id LEFT JOIN users u ON u.id = e.approver_id "+
		"WHERE d.group_id = $1 AND e.work_date BETWEEN $2 AND $3 ORDER BY e.captured_at, e.id", group, from, to)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (c CheckinRow, err error) {
		err = row.Scan(&c.WorkDate, &c.CapturedAt, &c.ReceivedAt, &c.Code, &c.Name, &c.Class, &c.Method, &c.Computer, &c.Approver, &c.Reason, &c.Matched, &c.ClockFlag)
		return c, err
	})
}

type ChangeRow struct {
	WorkDate, Code, Name, Class, Reason, By string
	At                                      time.Time
	Old, New                                RecordValue
}

// ChangeLog is every change admins made to the group's records in the date range.
func (s *Store) ChangeLog(ctx context.Context, group int64, from, to string) ([]ChangeRow, error) {
	rows, err := s.db.Query(ctx, "SELECT c.work_date::text, p.staff_code, p.name, p.class, c.reason, u.username, c.changed_at, c.old_value, c.new_value "+
		"FROM record_changes c JOIN staff p ON p.id = c.staff_id JOIN users u ON u.id = c.user_id "+
		"WHERE p.group_id = $1 AND c.work_date BETWEEN $2 AND $3 ORDER BY c.id", group, from, to)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (c ChangeRow, err error) {
		err = row.Scan(&c.WorkDate, &c.Code, &c.Name, &c.Class, &c.Reason, &c.By, &c.At, &c.Old, &c.New)
		return c, err
	})
}
