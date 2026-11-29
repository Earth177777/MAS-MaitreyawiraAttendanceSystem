package httpapi

import (
	"bytes"
	"context"
	"fmt"
	"math"
	"net/http"
	"slices"
	"strings"
	"time"

	"mas/server/internal/attendance"
	"mas/server/internal/store"
	"mas/server/internal/xlsx"
)

type analyticsSummary struct {
	GroupName          string                    `json:"groupName"`
	Today              string                    `json:"today"`
	From               string                    `json:"from"`
	To                 string                    `json:"to"`
	DaysInRange        int                       `json:"daysInRange"`
	ActiveDays         int                       `json:"activeDays"`
	TotalPeople        int                       `json:"totalPeople"`
	FaceEnrolled       int                       `json:"faceEnrolled"`
	FaceCoveragePct    float64                   `json:"faceCoveragePct"`
	CardCoveragePct    float64                   `json:"cardCoveragePct"`
	Totals             map[attendance.Status]int `json:"totals"`
	AttendanceRatePct  float64                   `json:"attendanceRatePct"`
	PunctualityRatePct float64                   `json:"punctualityRatePct"`
	AvgCheckIn         string                    `json:"avgCheckIn"`
	AvgCheckOut        string                    `json:"avgCheckOut"`
	AvgLateMinutes     float64                   `json:"avgLateMinutes"`
	Methods            map[string]int            `json:"methods"`
	Exceptions         analyticsExceptions       `json:"exceptions"`
}

type analyticsExceptions struct {
	ManualEntries   int `json:"manualEntries"`
	AdminOverrides  int `json:"adminOverrides"`
	AdminEdits      int `json:"adminEdits"`
	ClockWarnings   int `json:"clockWarnings"`
	UnmatchedEvents int `json:"unmatchedEvents"`
}

type dailyTrend struct {
	Date               string  `json:"date"`
	OnTime             int     `json:"onTime"`
	Late               int     `json:"late"`
	Excused            int     `json:"excused"`
	Absent             int     `json:"absent"`
	NotCheckedIn       int     `json:"notCheckedIn"`
	AttendanceRatePct  float64 `json:"attendanceRatePct"`
	PunctualityRatePct float64 `json:"punctualityRatePct"`
	Face               int     `json:"face"`
	Card               int     `json:"card"`
	Manual             int     `json:"manual"`
	Admin              int     `json:"admin"`
	Unmatched          int     `json:"unmatched"`
}

type arrivalBucket struct {
	Label     string `json:"label"`
	Count     int    `json:"count"`
	LateCount int    `json:"lateCount"`
}

type classStat struct {
	Class              string  `json:"class"`
	People             int     `json:"people"`
	OnTime             int     `json:"onTime"`
	Late               int     `json:"late"`
	Excused            int     `json:"excused"`
	Absent             int     `json:"absent"`
	AttendanceRatePct  float64 `json:"attendanceRatePct"`
	PunctualityRatePct float64 `json:"punctualityRatePct"`
	AvgLateMinutes     float64 `json:"avgLateMinutes"`
}

type personStat struct {
	StaffID            int64   `json:"staffId"`
	Code               string  `json:"code"`
	Name               string  `json:"name"`
	Class              string  `json:"class"`
	HasFace            bool    `json:"hasFace"`
	OnTime             int     `json:"onTime"`
	Late               int     `json:"late"`
	Excused            int     `json:"excused"`
	Absent             int     `json:"absent"`
	NotCheckedIn       int     `json:"notCheckedIn"`
	AttendanceRatePct  float64 `json:"attendanceRatePct"`
	PunctualityRatePct float64 `json:"punctualityRatePct"`
	AvgCheckIn         string  `json:"avgCheckIn"`
	AvgLateMinutes     float64 `json:"avgLateMinutes"`
	ManualCount        int     `json:"manualCount"`
	EditCount          int     `json:"editCount"`
}

type logEntry struct {
	Date         string
	Code         string
	Name         string
	Class        string
	Status       string
	TimeIn       string
	TimeOut      string
	Method       string
	MinutesLate  int
	Edited       bool
	ClockWarning bool
}

type analyticsReport struct {
	Summary        analyticsSummary `json:"summary"`
	Daily          []dailyTrend     `json:"daily"`
	ArrivalBuckets []arrivalBucket  `json:"arrivalBuckets"`
	Classes        []classStat      `json:"classes"`
	People         []personStat     `json:"people"`
	Previous       *periodSummary   `json:"previous,omitempty"`
	log            []logEntry
	zone           *time.Location
}

// periodSummary is the headline numbers of the same length of time just before the range.
type periodSummary struct {
	From               string  `json:"from"`
	To                 string  `json:"to"`
	ActiveDays         int     `json:"activeDays"`
	AttendanceRatePct  float64 `json:"attendanceRatePct"`
	PunctualityRatePct float64 `json:"punctualityRatePct"`
	AvgLateMinutes     float64 `json:"avgLateMinutes"`
	Late               int     `json:"late"`
	Absent             int     `json:"absent"`
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }

func pct(num, den int) float64 {
	if den <= 0 {
		return 0
	}
	return round1(float64(num) * 100 / float64(den))
}

func avgClock(sum, count int) string {
	if count <= 0 {
		return ""
	}
	return attendance.Clock(math.Round(float64(sum) / float64(count))).String()
}

func (s *server) buildAnalytics(w http.ResponseWriter, r *http.Request) (store.Group, analyticsReport, bool) {
	group, ok := s.queryGroup(w, r)
	if !ok {
		return group, analyticsReport{}, false
	}
	_, currentRules, ok := s.schedule(w, r, group.ID)
	if !ok {
		return group, analyticsReport{}, false
	}

	from := r.URL.Query().Get("from")
	to := r.URL.Query().Get("to")
	if from == "" && to == "" {
		today := attendance.WorkDate(s.opts.Now(), currentRules.Location)
		t, _ := time.Parse(time.DateOnly, today)
		to = today
		from = t.AddDate(0, 0, -13).Format(time.DateOnly)
	}
	if !validDate(from) || !validDate(to) {
		fail(w, 400, "Choose a valid start and end date.")
		return group, analyticsReport{}, false
	}
	fromT, _ := time.Parse(time.DateOnly, from)
	toT, _ := time.Parse(time.DateOnly, to)
	if fromT.After(toT) {
		fail(w, 400, "The start date must be on or before the end date.")
		return group, analyticsReport{}, false
	}
	daysInRange := int(toT.Sub(fromT)/(24*time.Hour)) + 1
	if daysInRange > 366 {
		fail(w, 400, "Choose a range of 366 days or fewer.")
		return group, analyticsReport{}, false
	}

	report, err := s.reportFor(r.Context(), group, currentRules, from, to, daysInRange)
	if err != nil {
		failStore(w, err)
		return group, analyticsReport{}, false
	}
	return group, report, true
}

func (s *server) reportFor(ctx context.Context, group store.Group, currentRules attendance.DayRules, from, to string, daysInRange int) (analyticsReport, error) {
	data, err := s.store.RangeData(ctx, group.ID, from, to)
	if err != nil {
		return analyticsReport{}, err
	}

	dateSet := map[string]bool{}
	for d := range data.Workdays {
		dateSet[d] = true
	}
	for d := range data.Overrides {
		dateSet[d] = true
	}
	for d := range data.UnmatchedByDay {
		dateSet[d] = true
	}
	timesByDayStaff := map[string]map[int64][]time.Time{}
	firstMethodByDayStaff := map[string]map[int64]string{}
	flaggedByDayStaff := map[string]map[int64]bool{}
	hasEventByDayStaff := map[string]map[int64]bool{}
	for _, ev := range data.Events {
		d := ev.WorkDate
		dateSet[d] = true
		rules := currentRules
		if r2, ok := data.Workdays[d]; ok {
			rules = r2
		}
		sid := *ev.StaffID
		if timesByDayStaff[d] == nil {
			timesByDayStaff[d] = map[int64][]time.Time{}
			firstMethodByDayStaff[d] = map[int64]string{}
			flaggedByDayStaff[d] = map[int64]bool{}
			hasEventByDayStaff[d] = map[int64]bool{}
		}
		timesByDayStaff[d][sid] = append(timesByDayStaff[d][sid], ev.CapturedAt)
		flaggedByDayStaff[d][sid] = flaggedByDayStaff[d][sid] || ev.ClockFlag
		hasEventByDayStaff[d][sid] = true
		if firstMethodByDayStaff[d][sid] == "" && attendance.Direction(ev.CapturedAt, rules) == "in" {
			firstMethodByDayStaff[d][sid] = ev.Method
		}
	}

	dates := make([]string, 0, len(dateSet))
	for d := range dateSet {
		dates = append(dates, d)
	}
	slices.Sort(dates)

	totals := map[attendance.Status]int{
		attendance.OnTime: 0, attendance.Late: 0, attendance.Excused: 0, attendance.Absent: 0, attendance.NotCheckedIn: 0,
	}
	methods := map[string]int{"face": 0, "card": 0, "manual": 0, "admin": 0}
	var sumIn, countIn, sumOut, countOut, sumLateMin, lateEvents int
	var exceptions analyticsExceptions
	exceptions.AdminEdits = data.TotalEdits

	bucketMap := map[int]*arrivalBucket{}

	type classAcc struct {
		people  map[int64]bool
		onTime  int
		late    int
		excused int
		absent  int
		notIn   int
		lateMin int
		lateCnt int
	}
	classMap := map[string]*classAcc{}

	type personAcc struct {
		staff   store.Staff
		onTime  int
		late    int
		excused int
		absent  int
		notIn   int
		inSum   int
		inCnt   int
		lateMin int
		lateCnt int
		manual  int
	}
	personMap := map[int64]*personAcc{}
	var faceCount, cardCount int
	for _, p := range data.Staff {
		if p.HasFace {
			faceCount++
		}
		if p.CardCode != "" {
			cardCount++
		}
		personMap[p.ID] = &personAcc{staff: p}
	}

	daily := make([]dailyTrend, 0, len(dates))
	var logEntries []logEntry

	for _, d := range dates {
		rules := currentRules
		if r2, ok := data.Workdays[d]; ok {
			rules = r2
		}
		dt := dailyTrend{Date: d, Unmatched: data.UnmatchedByDay[d]}
		exceptions.UnmatchedEvents += dt.Unmatched

		for _, p := range data.Staff {
			var ovr *attendance.Override
			if o, ok := data.Overrides[d][p.ID]; ok {
				copyOvr := o
				ovr = &copyOvr
			}
			hasEv := hasEventByDayStaff[d][p.ID]
			if !p.Active && ovr == nil && !hasEv {
				continue
			}

			rec := attendance.Derive(timesByDayStaff[d][p.ID], rules, ovr)
			method := firstMethodByDayStaff[d][p.ID]
			if ovr != nil {
				exceptions.AdminOverrides++
				method = ""
				if rec.TimeIn != nil {
					method = "admin"
				}
			}
			flagged := flaggedByDayStaff[d][p.ID]
			if flagged {
				exceptions.ClockWarnings++
			}

			totals[rec.Status]++
			if method != "" {
				methods[method]++
			}
			switch rec.Status {
			case attendance.OnTime:
				dt.OnTime++
			case attendance.Late:
				dt.Late++
			case attendance.Excused:
				dt.Excused++
			case attendance.Absent:
				dt.Absent++
			case attendance.NotCheckedIn:
				dt.NotCheckedIn++
			}
			switch method {
			case "face":
				dt.Face++
			case "card":
				dt.Card++
			case "manual":
				dt.Manual++
				exceptions.ManualEntries++
			case "admin":
				dt.Admin++
			}

			minLate := 0
			if rec.Status == attendance.Late && rec.TimeIn != nil && *rec.TimeIn > rules.LateAfter {
				minLate = int(*rec.TimeIn - rules.LateAfter)
				sumLateMin += minLate
				lateEvents++
			}
			if rec.TimeIn != nil {
				sumIn += int(*rec.TimeIn)
				countIn++
				bMin := (int(*rec.TimeIn) / 15) * 15
				b := bucketMap[bMin]
				if b == nil {
					b = &arrivalBucket{Label: attendance.Clock(bMin).String()}
					bucketMap[bMin] = b
				}
				b.Count++
				if rec.Status == attendance.Late {
					b.LateCount++
				}
			}
			if rec.TimeOut != nil {
				sumOut += int(*rec.TimeOut)
				countOut++
			}

			clsName := strings.TrimSpace(p.Class)
			if clsName == "" {
				clsName = "Unassigned"
			}
			ca := classMap[clsName]
			if ca == nil {
				ca = &classAcc{people: map[int64]bool{}}
				classMap[clsName] = ca
			}
			ca.people[p.ID] = true
			pa := personMap[p.ID]
			if method == "manual" {
				pa.manual++
			}
			if rec.TimeIn != nil {
				pa.inSum += int(*rec.TimeIn)
				pa.inCnt++
			}
			switch rec.Status {
			case attendance.OnTime:
				ca.onTime++
				pa.onTime++
			case attendance.Late:
				ca.late++
				pa.late++
				ca.lateMin += minLate
				ca.lateCnt++
				pa.lateMin += minLate
				pa.lateCnt++
			case attendance.Excused:
				ca.excused++
				pa.excused++
			case attendance.Absent:
				ca.absent++
				pa.absent++
			case attendance.NotCheckedIn:
				ca.notIn++
				pa.notIn++
			}

			logEntries = append(logEntries, logEntry{
				Date:         d,
				Code:         p.Code,
				Name:         p.Name,
				Class:        clsName,
				Status:       string(rec.Status),
				TimeIn:       store.ClockText(rec.TimeIn),
				TimeOut:      store.ClockText(rec.TimeOut),
				Method:       method,
				MinutesLate:  minLate,
				Edited:       rec.Edited,
				ClockWarning: flagged,
			})
		}

		dtTotal := dt.OnTime + dt.Late + dt.Excused + dt.Absent + dt.NotCheckedIn
		dt.AttendanceRatePct = pct(dt.OnTime+dt.Late+dt.Excused, dtTotal)
		dt.PunctualityRatePct = pct(dt.OnTime, dt.OnTime+dt.Late)
		daily = append(daily, dt)
	}

	bucketKeys := make([]int, 0, len(bucketMap))
	for k := range bucketMap {
		bucketKeys = append(bucketKeys, k)
	}
	slices.Sort(bucketKeys)
	buckets := make([]arrivalBucket, 0, len(bucketKeys))
	for _, k := range bucketKeys {
		buckets = append(buckets, *bucketMap[k])
	}

	classes := make([]classStat, 0, len(classMap))
	for name, ca := range classMap {
		tot := ca.onTime + ca.late + ca.excused + ca.absent + ca.notIn
		avgLate := 0.0
		if ca.lateCnt > 0 {
			avgLate = round1(float64(ca.lateMin) / float64(ca.lateCnt))
		}
		classes = append(classes, classStat{
			Class:              name,
			People:             len(ca.people),
			OnTime:             ca.onTime,
			Late:               ca.late,
			Excused:            ca.excused,
			Absent:             ca.absent,
			AttendanceRatePct:  pct(ca.onTime+ca.late+ca.excused, tot),
			PunctualityRatePct: pct(ca.onTime, ca.onTime+ca.late),
			AvgLateMinutes:     avgLate,
		})
	}
	slices.SortFunc(classes, func(a, b classStat) int {
		if a.PunctualityRatePct != b.PunctualityRatePct {
			if a.PunctualityRatePct < b.PunctualityRatePct {
				return -1
			}
			return 1
		}
		return strings.Compare(a.Class, b.Class)
	})

	people := make([]personStat, 0, len(data.Staff))
	for _, p := range data.Staff {
		pa := personMap[p.ID]
		tot := pa.onTime + pa.late + pa.excused + pa.absent + pa.notIn
		avgLate := 0.0
		if pa.lateCnt > 0 {
			avgLate = round1(float64(pa.lateMin) / float64(pa.lateCnt))
		}
		clsName := strings.TrimSpace(p.Class)
		if clsName == "" {
			clsName = "Unassigned"
		}
		people = append(people, personStat{
			StaffID:            p.ID,
			Code:               p.Code,
			Name:               p.Name,
			Class:              clsName,
			HasFace:            p.HasFace,
			OnTime:             pa.onTime,
			Late:               pa.late,
			Excused:            pa.excused,
			Absent:             pa.absent,
			NotCheckedIn:       pa.notIn,
			AttendanceRatePct:  pct(pa.onTime+pa.late+pa.excused, tot),
			PunctualityRatePct: pct(pa.onTime, pa.onTime+pa.late),
			AvgCheckIn:         avgClock(pa.inSum, pa.inCnt),
			AvgLateMinutes:     avgLate,
			ManualCount:        pa.manual,
			EditCount:          data.EditCounts[p.ID],
		})
	}
	slices.SortFunc(people, func(a, b personStat) int {
		aRisk, bRisk := a.Late+a.Absent, b.Late+b.Absent
		if aRisk != bRisk {
			return bRisk - aRisk
		}
		if a.AvgLateMinutes != b.AvgLateMinutes {
			if a.AvgLateMinutes > b.AvgLateMinutes {
				return -1
			}
			return 1
		}
		return strings.Compare(a.Code, b.Code)
	})

	allTotal := totals[attendance.OnTime] + totals[attendance.Late] + totals[attendance.Excused] + totals[attendance.Absent] + totals[attendance.NotCheckedIn]
	avgLate := 0.0
	if lateEvents > 0 {
		avgLate = round1(float64(sumLateMin) / float64(lateEvents))
	}

	return analyticsReport{
		zone: currentRules.Location,
		Summary: analyticsSummary{
			GroupName:          group.Name,
			Today:              attendance.WorkDate(s.opts.Now(), currentRules.Location),
			From:               from,
			To:                 to,
			DaysInRange:        daysInRange,
			ActiveDays:         len(dates),
			TotalPeople:        len(data.Staff),
			FaceEnrolled:       faceCount,
			FaceCoveragePct:    pct(faceCount, len(data.Staff)),
			CardCoveragePct:    pct(cardCount, len(data.Staff)),
			Totals:             totals,
			AttendanceRatePct:  pct(totals[attendance.OnTime]+totals[attendance.Late]+totals[attendance.Excused], allTotal),
			PunctualityRatePct: pct(totals[attendance.OnTime], totals[attendance.OnTime]+totals[attendance.Late]),
			AvgCheckIn:         avgClock(sumIn, countIn),
			AvgCheckOut:        avgClock(sumOut, countOut),
			AvgLateMinutes:     avgLate,
			Methods:            methods,
			Exceptions:         exceptions,
		},
		Daily:          daily,
		ArrivalBuckets: buckets,
		Classes:        classes,
		People:         people,
		log:            logEntries,
	}, nil
}

func (s *server) analytics(w http.ResponseWriter, r *http.Request) {
	group, report, ok := s.buildAnalytics(w, r)
	if !ok {
		return
	}
	// The same number of days, ending the day before the range starts.
	start, _ := time.Parse(time.DateOnly, report.Summary.From)
	to := start.AddDate(0, 0, -1)
	from := to.AddDate(0, 0, 1-report.Summary.DaysInRange)
	_, rules, ok := s.schedule(w, r, group.ID)
	if !ok {
		return
	}
	before, err := s.reportFor(r.Context(), group, rules, from.Format(time.DateOnly), to.Format(time.DateOnly), report.Summary.DaysInRange)
	if err != nil {
		failStore(w, err)
		return
	}
	sum := before.Summary
	report.Previous = &periodSummary{sum.From, sum.To, sum.ActiveDays, sum.AttendanceRatePct, sum.PunctualityRatePct,
		sum.AvgLateMinutes, sum.Totals[attendance.Late], sum.Totals[attendance.Absent]}
	writeJSON(w, 200, report)
}

func safeFilenameSlug(name string) string {
	var b strings.Builder
	prevDash := false
	for _, r := range strings.ToLower(name) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			prevDash = false
		} else if !prevDash {
			b.WriteByte('-')
			prevDash = true
		}
	}
	slug := strings.Trim(b.String(), "-")
	if slug == "" {
		return "screen"
	}
	return slug
}

func (s *server) exportAnalytics(w http.ResponseWriter, r *http.Request) {
	group, report, ok := s.buildAnalytics(w, r)
	if !ok {
		return
	}
	sum := report.Summary
	var sheets []xlsx.Sheet
	for _, sheet := range []struct {
		name  string
		table reportTable
	}{{"Summary", report.summaryTable()}, {"Daily Trends", report.dailyTable()}, {"Class Breakdown", report.classTable()},
		{"People Performance", report.peopleTable()}, {"Attendance Log", report.attendanceTable()}} {
		sheets = append(sheets, xlsx.Sheet{Name: sheet.name, Headers: sheet.table.headers, Rows: sheet.table.rows})
	}

	var buf bytes.Buffer
	if err := xlsx.Write(&buf, sheets); err != nil {
		failStore(w, err)
		return
	}
	filename := fmt.Sprintf("mas-report-%s-%s-to-%s.xlsx", safeFilenameSlug(group.Name), sum.From, sum.To)
	w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.Write(buf.Bytes())
}
