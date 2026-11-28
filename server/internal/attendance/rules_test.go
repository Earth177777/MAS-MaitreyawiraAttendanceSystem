package attendance

import (
	"testing"
	"time"
)

// A fixed UTC+8 zone, so the tests do not depend on the computer's time zone data.
var zone = time.FixedZone("UTC+8", 8*60*60)

func rules(t *testing.T) DayRules {
	t.Helper()
	return DayRules{LateAfter: clock(t, "07:30"), CheckoutFrom: clock(t, "16:00"), Location: zone}
}

func clock(t *testing.T, s string) Clock {
	t.Helper()
	c, err := ParseClock(s)
	if err != nil {
		t.Fatalf("ParseClock(%q): %v", s, err)
	}
	return c
}

func at(hhmmss string) time.Time {
	v, err := time.ParseInLocation("2006-01-02 15:04:05", "2026-11-30 "+hhmmss, zone)
	if err != nil {
		panic(err)
	}
	return v
}

func show(c *Clock) string {
	if c == nil {
		return "-"
	}
	return c.String()
}

func check(t *testing.T, got Record, status Status, in, out string) {
	t.Helper()
	if got.Status != status || show(got.TimeIn) != in || show(got.TimeOut) != out {
		t.Fatalf("got %s in=%s out=%s, want %s in=%s out=%s",
			got.Status, show(got.TimeIn), show(got.TimeOut), status, in, out)
	}
}

func TestWorkDateUsesScheduleTimeZoneNotUTC(t *testing.T) {
	// 07:00 on 30 November in UTC+8 is still 29 November in UTC.
	if got := WorkDate(at("07:00:00").UTC(), zone); got != "2026-11-30" {
		t.Fatalf("work date = %s, want 2026-11-30", got)
	}
}

func TestNoEventsIsNotCheckedIn(t *testing.T) {
	check(t, Derive(nil, rules(t), nil), NotCheckedIn, "-", "-")
}

func TestLateAfterMinuteIsStillOnTime(t *testing.T) {
	check(t, Derive([]time.Time{at("07:30:59")}, rules(t), nil), OnTime, "07:30", "-")
}

func TestMinuteAfterLateAfterIsLate(t *testing.T) {
	check(t, Derive([]time.Time{at("07:31:00")}, rules(t), nil), Late, "07:31", "-")
}

func TestArrivalOrderDoesNotChangeTheRecord(t *testing.T) {
	events := []time.Time{at("17:05:00"), at("07:40:00"), at("16:10:00"), at("07:10:00")}
	reversed := []time.Time{events[3], events[2], events[1], events[0]}
	check(t, Derive(events, rules(t), nil), OnTime, "07:10", "17:05")
	check(t, Derive(reversed, rules(t), nil), OnTime, "07:10", "17:05")
}

func TestCheckOutFromMinuteCountsAsTimeOut(t *testing.T) {
	check(t, Derive([]time.Time{at("07:00:00"), at("16:00:00")}, rules(t), nil), OnTime, "07:00", "16:00")
	if Direction(at("15:59:59"), rules(t)) != "in" || Direction(at("16:00:00"), rules(t)) != "out" {
		t.Fatal("direction must change exactly at check-out from")
	}
}

func TestOnlyCheckOutStaysNotCheckedIn(t *testing.T) {
	check(t, Derive([]time.Time{at("17:00:00")}, rules(t), nil), NotCheckedIn, "-", "17:00")
}

func TestEventsGivenInUTCAreReadInScheduleZone(t *testing.T) {
	check(t, Derive([]time.Time{at("07:45:00").UTC()}, rules(t), nil), Late, "07:45", "-")
}

func TestAdminValueWinsOverEvents(t *testing.T) {
	override := &Override{Status: Excused}
	got := Derive([]time.Time{at("07:05:00"), at("17:00:00")}, rules(t), override)
	check(t, got, Excused, "-", "-")
	if !got.Edited {
		t.Fatal("a record with an admin value must be marked edited")
	}
}

func TestParseClockRejectsBadValues(t *testing.T) {
	for _, bad := range []string{"", "7:30", "24:00", "07:60", "07:30:00", "ab:cd"} {
		if _, err := ParseClock(bad); err == nil {
			t.Errorf("ParseClock(%q) accepted a bad value", bad)
		}
	}
}
