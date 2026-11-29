package xlsx_test

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"io"
	"strings"
	"testing"

	"mas/server/internal/xlsx"
)

func TestWriteMultiSheetAndFormulaSafety(t *testing.T) {
	var buf bytes.Buffer
	err := xlsx.Write(&buf, []xlsx.Sheet{
		{
			Name:    "Summary",
			Headers: []string{"Metric", "Value"},
			Rows: [][]any{
				{"Total People", 42},
				{"Attendance %", 94.5},
				{"Dangerous", "=SUM(A1:A2)"},
			},
		},
		{
			Name:    "Class/Breakdown:Long*Sheet?Name",
			Headers: []string{"Class", "On Time"},
			Rows:    [][]any{{"Class A", 12}},
		},
	})
	if err != nil {
		t.Fatalf("Write: %v", err)
	}

	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		t.Fatalf("open zip: %v", err)
	}
	files := map[string]string{}
	for _, f := range zr.File {
		rc, err := f.Open()
		if err != nil {
			t.Fatalf("open %s: %v", f.Name, err)
		}
		raw, _ := io.ReadAll(rc)
		rc.Close()
		var dummy any
		if err := xml.Unmarshal(raw, &dummy); err != nil {
			t.Fatalf("invalid xml in %s: %v\n%s", f.Name, err, raw)
		}
		files[f.Name] = string(raw)
	}

	for _, want := range []string{"[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"} {
		if _, ok := files[want]; !ok {
			t.Fatalf("missing %s in xlsx archive", want)
		}
	}
	sheet1 := files["xl/worksheets/sheet1.xml"]
	if !strings.Contains(sheet1, `<v>42</v>`) || !strings.Contains(sheet1, `<v>94.5</v>`) {
		t.Fatalf("numeric values missing from sheet1: %s", sheet1)
	}
	if !strings.Contains(sheet1, `&#39;=SUM(A1:A2)`) {
		t.Fatalf("formula injection was not neutralized: %s", sheet1)
	}
	if !strings.Contains(files["xl/workbook.xml"], `ClassBreakdownLongSheetName`) {
		t.Fatalf("sheet name not sanitized: %s", files["xl/workbook.xml"])
	}
}
