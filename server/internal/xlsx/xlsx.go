// Package xlsx writes multi-sheet OOXML spreadsheets (.xlsx) using only the Go standard library.
package xlsx

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"io"
	"strconv"
	"strings"
)

type Sheet struct {
	Name    string
	Headers []string
	Rows    [][]any
}

var sheetBadChars = strings.NewReplacer("[", "", "]", "", ":", "", "*", "", "?", "", "/", "", "\\", "")

func sanitizeSheetName(name string, index int) string {
	clean := strings.TrimSpace(sheetBadChars.Replace(name))
	if clean == "" {
		clean = fmt.Sprintf("Sheet%d", index+1)
	}
	runes := []rune(clean)
	if len(runes) > 31 {
		clean = string(runes[:31])
	}
	return clean
}

// SafeText makes typed text harmless in any spreadsheet, for CSV files too.
func SafeText(s string) string { return escapeFormula(s) }

// escapeFormula neutralizes spreadsheet formula injection on text cells.
func escapeFormula(s string) string {
	if s == "" {
		return s
	}
	switch s[0] {
	case '=', '+', '-', '@', '\t', '\r':
		return "'" + s
	}
	return s
}

func colRef(colIndex, rowNum int) string {
	col := ""
	n := colIndex + 1
	for n > 0 {
		n--
		col = string(rune('A'+(n%26))) + col
		n /= 26
	}
	return col + strconv.Itoa(rowNum)
}

func xmlText(s string) string {
	var buf bytes.Buffer
	xml.EscapeText(&buf, []byte(s))
	return buf.String()
}

func cellText(v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case string:
		return x
	case bool:
		if x {
			return "Yes"
		}
		return "No"
	case int:
		return strconv.Itoa(x)
	case int64:
		return strconv.FormatInt(x, 10)
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	default:
		return fmt.Sprint(x)
	}
}

func writeInlineCell(b *strings.Builder, ref, text string, style int) {
	safe := escapeFormula(text)
	b.WriteString(`<c r="`)
	b.WriteString(ref)
	b.WriteString(`" s="`)
	b.WriteString(strconv.Itoa(style))
	b.WriteString(`" t="inlineStr"><is><t xml:space="preserve">`)
	b.WriteString(xmlText(safe))
	b.WriteString(`</t></is></c>`)
}

func writeCell(b *strings.Builder, ref string, v any) {
	switch x := v.(type) {
	case int:
		b.WriteString(`<c r="` + ref + `" t="n"><v>` + strconv.Itoa(x) + `</v></c>`)
	case int64:
		b.WriteString(`<c r="` + ref + `" t="n"><v>` + strconv.FormatInt(x, 10) + `</v></c>`)
	case float64:
		b.WriteString(`<c r="` + ref + `" t="n"><v>` + strconv.FormatFloat(x, 'f', -1, 64) + `</v></c>`)
	default:
		writeInlineCell(b, ref, cellText(v), 0)
	}
}

func buildSheetXML(s Sheet) []byte {
	colCount := len(s.Headers)
	for _, row := range s.Rows {
		if len(row) > colCount {
			colCount = len(row)
		}
	}
	widths := make([]int, colCount)
	for i, h := range s.Headers {
		widths[i] = len([]rune(h)) + 4
	}
	for _, row := range s.Rows {
		for i, v := range row {
			if w := len([]rune(cellText(v))) + 3; w > widths[i] {
				widths[i] = w
			}
		}
	}

	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`)
	b.WriteString(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`)
	if colCount > 0 {
		b.WriteString(`<cols>`)
		for i, w := range widths {
			clamped := max(10, min(w, 42))
			col := strconv.Itoa(i + 1)
			b.WriteString(`<col min="` + col + `" max="` + col + `" width="` + strconv.Itoa(clamped) + `" customWidth="1"/>`)
		}
		b.WriteString(`</cols>`)
	}
	b.WriteString(`<sheetData>`)
	rowNum := 1
	if len(s.Headers) > 0 {
		b.WriteString(`<row r="1">`)
		for c, h := range s.Headers {
			writeInlineCell(&b, colRef(c, 1), h, 1)
		}
		b.WriteString(`</row>`)
		rowNum++
	}
	for _, row := range s.Rows {
		rStr := strconv.Itoa(rowNum)
		b.WriteString(`<row r="` + rStr + `">`)
		for c, v := range row {
			writeCell(&b, colRef(c, rowNum), v)
		}
		b.WriteString(`</row>`)
		rowNum++
	}
	b.WriteString(`</sheetData></worksheet>`)
	return []byte(b.String())
}

func writeZipFile(zw *zip.Writer, name string, data []byte) error {
	w, err := zw.Create(name)
	if err != nil {
		return err
	}
	_, err = w.Write(data)
	return err
}

// Write generates an OOXML .xlsx workbook with the supplied sheets.
func Write(w io.Writer, sheets []Sheet) error {
	zw := zip.NewWriter(w)

	var ct strings.Builder
	ct.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`)
	ct.WriteString(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`)
	ct.WriteString(`<Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>`)
	ct.WriteString(`<Default Extension="xml" ContentType="application/xml"/>`)
	ct.WriteString(`<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`)
	ct.WriteString(`<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`)

	var wb strings.Builder
	wb.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`)
	wb.WriteString(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>`)

	var wbRels strings.Builder
	wbRels.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`)
	wbRels.WriteString(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`)
	wbRels.WriteString(`<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`)

	usedNames := map[string]bool{}
	for i, s := range sheets {
		n := i + 1
		name := sanitizeSheetName(s.Name, i)
		for usedNames[name] {
			suffix := strconv.Itoa(n)
			base := []rune(name)
			if len(base)+len(suffix) > 31 {
				base = base[:31-len(suffix)]
			}
			name = string(base) + suffix
		}
		usedNames[name] = true

		part := fmt.Sprintf("/xl/worksheets/sheet%d.xml", n)
		relID := fmt.Sprintf("rId%d", n)
		ct.WriteString(`<Override PartName="` + part + `" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
		wb.WriteString(`<sheet name="` + xmlText(name) + `" sheetId="` + strconv.Itoa(n) + `" r:id="` + relID + `"/>`)
		wbRels.WriteString(`<Relationship Id="` + relID + `" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet` + strconv.Itoa(n) + `.xml"/>`)

		if err := writeZipFile(zw, "xl/worksheets/sheet"+strconv.Itoa(n)+".xml", buildSheetXML(s)); err != nil {
			return err
		}
	}

	ct.WriteString(`</Types>`)
	wb.WriteString(`</sheets></workbook>`)
	wbRels.WriteString(`</Relationships>`)

	const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
		`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
		`</Relationships>`

	const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
		`<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
		`<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
		`<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
		`<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
		`<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
		`<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
		`</styleSheet>`

	for _, f := range []struct {
		name string
		data []byte
	}{
		{"[Content_Types].xml", []byte(ct.String())},
		{"_rels/.rels", []byte(rootRels)},
		{"xl/workbook.xml", []byte(wb.String())},
		{"xl/_rels/workbook.xml.rels", []byte(wbRels.String())},
		{"xl/styles.xml", []byte(styles)},
	} {
		if err := writeZipFile(zw, f.name, f.data); err != nil {
			return err
		}
	}
	return zw.Close()
}
