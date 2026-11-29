package httpapi

// The report's data as tables, and the CSV downloads made from them. The Excel workbook
// uses the same tables, so both always show the same numbers.
//
// Card codes are left out of every download, because a card code opens the check-in.
// Face data is never read here.

import (
	"archive/zip"
	"bytes"
	"encoding/csv"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"time"

	"mas/server/internal/attendance"
	"mas/server/internal/store"
	"mas/server/internal/xlsx"
)

type reportTable struct {
	headers []string
	rows    [][]any
}

// The order the datasets appear in the ZIP.
var csvDatasets = []string{"attendance", "checkins", "changes", "people", "classes", "daily", "summary"}

const stampLayout = "2006-01-02 15:04:05"

func (report analyticsReport) summaryTable() reportTable {
	sum := report.Summary
	return reportTable{[]string{"Metric", "Value"}, [][]any{
		{"Screen Group", sum.GroupName},
		{"From", sum.From},
		{"To", sum.To},
		{"Days in Range", sum.DaysInRange},
		{"Active Days", sum.ActiveDays},
		{"Total People", sum.TotalPeople},
		{"Face Enrolled", sum.FaceEnrolled},
		{"Face Coverage %", sum.FaceCoveragePct},
		{"Card Coverage %", sum.CardCoveragePct},
		{"Attendance Rate %", sum.AttendanceRatePct},
		{"Punctuality Rate %", sum.PunctualityRatePct},
		{"Average Check-in", sum.AvgCheckIn},
		{"Average Check-out", sum.AvgCheckOut},
		{"Average Late (min)", sum.AvgLateMinutes},
		{"On Time", sum.Totals[attendance.OnTime]},
		{"Late", sum.Totals[attendance.Late]},
		{"Excused", sum.Totals[attendance.Excused]},
		{"Absent", sum.Totals[attendance.Absent]},
		{"Not Checked In", sum.Totals[attendance.NotCheckedIn]},
		{"Face Check-ins", sum.Methods["face"]},
		{"Card Check-ins", sum.Methods["card"]},
		{"Manual Check-ins", sum.Methods["manual"]},
		{"Admin Set", sum.Methods["admin"]},
		{"Admin Overrides", sum.Exceptions.AdminOverrides},
		{"Admin Edits", sum.Exceptions.AdminEdits},
		{"Clock Warnings", sum.Exceptions.ClockWarnings},
		{"Unmatched Events", sum.Exceptions.UnmatchedEvents},
	}}
}

func (report analyticsReport) dailyTable() reportTable {
	t := reportTable{headers: []string{"Date", "On Time", "Late", "Excused", "Absent", "Not Checked In", "Attendance %", "Punctuality %", "Face", "Card", "Manual", "Unmatched"}}
	for _, d := range report.Daily {
		t.rows = append(t.rows, []any{d.Date, d.OnTime, d.Late, d.Excused, d.Absent, d.NotCheckedIn,
			d.AttendanceRatePct, d.PunctualityRatePct, d.Face, d.Card, d.Manual, d.Unmatched})
	}
	return t
}

func (report analyticsReport) classTable() reportTable {
	t := reportTable{headers: []string{"Class", "People", "On Time", "Late", "Excused", "Absent", "Attendance %", "Punctuality %", "Avg Late (min)"}}
	for _, c := range report.Classes {
		t.rows = append(t.rows, []any{c.Class, c.People, c.OnTime, c.Late, c.Excused, c.Absent,
			c.AttendanceRatePct, c.PunctualityRatePct, c.AvgLateMinutes})
	}
	return t
}

func (report analyticsReport) peopleTable() reportTable {
	t := reportTable{headers: []string{"ID", "Name", "Class", "Face Enrolled", "On Time", "Late", "Excused", "Absent", "Not Checked In", "Attendance %", "Punctuality %", "Avg Check-in", "Avg Late (min)", "Manual Check-ins", "Admin Edits"}}
	for _, p := range report.People {
		t.rows = append(t.rows, []any{p.Code, p.Name, p.Class, p.HasFace, p.OnTime, p.Late, p.Excused, p.Absent, p.NotCheckedIn,
			p.AttendanceRatePct, p.PunctualityRatePct, p.AvgCheckIn, p.AvgLateMinutes, p.ManualCount, p.EditCount})
	}
	return t
}

func (report analyticsReport) attendanceTable() reportTable {
	t := reportTable{headers: []string{"Date", "ID", "Name", "Class", "Status", "Time In", "Time Out", "Method", "Minutes Late", "Edited", "Clock Warning"}}
	for _, l := range report.log {
		t.rows = append(t.rows, []any{l.Date, l.Code, l.Name, l.Class, l.Status, l.TimeIn, l.TimeOut, l.Method, l.MinutesLate, l.Edited, l.ClockWarning})
	}
	return t
}

func checkinTable(list []store.CheckinRow, zone *time.Location) reportTable {
	t := reportTable{headers: []string{"Date", "Captured At", "Received At", "ID", "Name", "Class", "Method", "Matched", "Computer", "Approver", "Reason", "Clock Warning"}}
	for _, c := range list {
		t.rows = append(t.rows, []any{c.WorkDate, c.CapturedAt.In(zone).Format(stampLayout), c.ReceivedAt.In(zone).Format(stampLayout),
			c.Code, c.Name, c.Class, c.Method, c.Matched, c.Computer, c.Approver, c.Reason, c.ClockFlag})
	}
	return t
}

func changeTable(list []store.ChangeRow, zone *time.Location) reportTable {
	t := reportTable{headers: []string{"Date", "ID", "Name", "Class", "Old Status", "Old Time In", "Old Time Out", "New Status", "New Time In", "New Time Out", "Reason", "Changed By", "Changed At"}}
	for _, c := range list {
		t.rows = append(t.rows, []any{c.WorkDate, c.Code, c.Name, c.Class, c.Old.Status, c.Old.TimeIn, c.Old.TimeOut,
			c.New.Status, c.New.TimeIn, c.New.TimeOut, c.Reason, c.By, c.At.In(zone).Format(stampLayout)})
	}
	return t
}

func csvCell(value any) string {
	switch v := value.(type) {
	case string:
		return xlsx.SafeText(v) // a spreadsheet must not run typed text as a formula
	case bool:
		if v {
			return "Yes"
		}
		return "No"
	case float64:
		return strconv.FormatFloat(v, 'f', -1, 64)
	default:
		return fmt.Sprint(v)
	}
}

// file writes the table as CSV. The mark at the start tells Excel the text is UTF-8.
func (t reportTable) file() ([]byte, error) {
	out := bytes.NewBufferString("\xEF\xBB\xBF")
	w := csv.NewWriter(out)
	w.UseCRLF = true
	if err := w.Write(t.headers); err != nil {
		return nil, err
	}
	for _, row := range t.rows {
		record := make([]string, len(row))
		for i, value := range row {
			record[i] = csvCell(value)
		}
		if err := w.Write(record); err != nil {
			return nil, err
		}
	}
	w.Flush()
	return out.Bytes(), w.Error()
}

// exportCSV downloads one dataset of the report, or all of them in a ZIP.
func (s *server) exportCSV(w http.ResponseWriter, r *http.Request) {
	dataset := r.URL.Query().Get("dataset")
	if dataset != "all" && !slices.Contains(csvDatasets, dataset) {
		fail(w, 400, "Choose which data to download.")
		return
	}
	group, report, ok := s.buildAnalytics(w, r)
	if !ok {
		return
	}
	from, to, zone := report.Summary.From, report.Summary.To, report.zone
	stamp := s.opts.Now().In(zone).Format("20060102-150405")
	name := func(part, extension string) string {
		return fmt.Sprintf("mas-report_%s_%s_%s_to_%s_%s.%s", safeFilenameSlug(group.Name), part, from, to, stamp, extension)
	}
	make1 := func(part string) ([]byte, error) {
		switch part {
		case "attendance":
			return report.attendanceTable().file()
		case "people":
			return report.peopleTable().file()
		case "classes":
			return report.classTable().file()
		case "daily":
			return report.dailyTable().file()
		case "checkins":
			list, err := s.store.CheckinLog(r.Context(), group.ID, from, to)
			if err != nil {
				return nil, err
			}
			return checkinTable(list, zone).file()
		case "changes":
			list, err := s.store.ChangeLog(r.Context(), group.ID, from, to)
			if err != nil {
				return nil, err
			}
			return changeTable(list, zone).file()
		default:
			summary := report.summaryTable()
			summary.rows = append(summary.rows, []any{"Generated At", s.opts.Now().In(zone).Format(stampLayout) + " (" + zone.String() + ")"})
			return summary.file()
		}
	}

	var body []byte
	var err error
	contentType, filename := "text/csv; charset=utf-8", name(dataset, "csv")
	if dataset == "all" {
		contentType, filename = "application/zip", name("all", "zip")
		var buf bytes.Buffer
		archive := zip.NewWriter(&buf)
		for _, part := range csvDatasets {
			file, err := make1(part)
			if err == nil {
				var entry interface{ Write([]byte) (int, error) }
				if entry, err = archive.Create(name(part, "csv")); err == nil {
					_, err = entry.Write(file)
				}
			}
			if err != nil {
				failStore(w, err)
				return
			}
		}
		err = archive.Close()
		body = buf.Bytes()
	} else {
		body, err = make1(dataset)
	}
	if err != nil {
		failStore(w, err)
		return
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.Write(body)
}
