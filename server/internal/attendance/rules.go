// Package attendance holds the attendance rules. It has no database or web code.
package attendance

import (
	"fmt"
	"time"
)

type Status string

const (
	NotCheckedIn Status = "not_checked_in"
	OnTime       Status = "on_time"
	Late         Status = "late"
	Excused      Status = "excused"
	Absent       Status = "absent"
)

// Clock is a time of day, in minutes after midnight.
type Clock int

// ParseClock reads a 24-hour "HH:MM" value.
func ParseClock(s string) (Clock, error) {
	v, err := time.Parse("15:04", s)
	if err != nil || len(s) != 5 {
		return 0, fmt.Errorf("time %q is not HH:MM", s)
	}
	return Clock(v.Hour()*60 + v.Minute()), nil
}

func (c Clock) String() string { return fmt.Sprintf("%02d:%02d", int(c)/60, int(c)%60) }

// ClockOf is the time of day of t in loc, with seconds dropped.
func ClockOf(t time.Time, loc *time.Location) Clock {
	local := t.In(loc)
	return Clock(local.Hour()*60 + local.Minute())
}

type DayRules struct {
	LateAfter    Clock
	CheckoutFrom Clock
	Location     *time.Location
}

// Override is a value set by an admin. It replaces whatever the events say.
type Override struct {
	Status          Status
	TimeIn, TimeOut *Clock
}

type Record struct {
	Status          Status
	TimeIn, TimeOut *Clock
	Edited          bool
}

// WorkDate is the calendar date of t in the schedule's time zone.
func WorkDate(t time.Time, loc *time.Location) string { return t.In(loc).Format(time.DateOnly) }

// Direction says whether an event counts toward check-in or check-out.
func Direction(t time.Time, rules DayRules) string {
	if ClockOf(t, rules.Location) < rules.CheckoutFrom {
		return "in"
	}
	return "out"
}

// Derive builds one person's record for one day. The order of events does not matter.
func Derive(events []time.Time, rules DayRules, override *Override) Record {
	if override != nil {
		return Record{Status: override.Status, TimeIn: override.TimeIn, TimeOut: override.TimeOut, Edited: true}
	}
	record := Record{Status: NotCheckedIn}
	for _, event := range events {
		c := ClockOf(event, rules.Location)
		if Direction(event, rules) == "in" {
			if record.TimeIn == nil || c < *record.TimeIn {
				record.TimeIn = &c
			}
		} else if record.TimeOut == nil || c > *record.TimeOut {
			record.TimeOut = &c
		}
	}
	if record.TimeIn != nil {
		record.Status = OnTime
		if *record.TimeIn > rules.LateAfter {
			record.Status = Late
		}
	}
	return record
}
