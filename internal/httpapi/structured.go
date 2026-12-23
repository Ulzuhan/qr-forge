package httpapi

import (
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

// The three new formats use the explicit subset emitted by the editor.
// Never accept an arbitrary event attachment, alarm or second contact.
var geoPair = regexp.MustCompile(`^geo:(-?[0-9]{1,3}(?:\.[0-9]{1,9})?),(-?[0-9]{1,3}(?:\.[0-9]{1,9})?)$`)
var eventUID = regexp.MustCompile(`^[0-9a-f]{20}@qr\.invalid$`)
var contactMail = regexp.MustCompile(`(?i)^[a-z0-9.!$'+_~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$`)
var contactPhone = regexp.MustCompile(`^\+?[0-9 .()/-]+$`)
var contactName = regexp.MustCompile(`^((?:[^;\\]|\\.)*);((?:[^;\\]|\\.)+);;;$`)
var contactAddress = regexp.MustCompile(`^;;(?:[^;\\]|\\.)+;;;;$`)

func structuredPayload(kind, payload string) bool {
	if len(payload) > 1200 || !utf8.ValidString(payload) {
		return false
	}
	if kind == "location" {
		m := geoPair.FindStringSubmatch(payload)
		if m == nil {
			return false
		}
		lat, _ := strconv.ParseFloat(m[1], 64)
		lon, _ := strconv.ParseFloat(m[2], 64)
		return math.Abs(lat) <= 90 && math.Abs(lon) <= 180
	}
	if !strings.HasSuffix(payload, "\r\n") {
		return false
	}
	for _, line := range strings.Split(payload, "\r\n") {
		if len(line) > 75 {
			return false
		}
	}
	lines := strings.Split(strings.TrimSuffix(strings.ReplaceAll(payload, "\r\n ", ""), "\r\n"), "\r\n")
	if kind == "contact" {
		if len(lines) < 5 || lines[0] != "BEGIN:VCARD" || lines[1] != "VERSION:3.0" || lines[len(lines)-1] != "END:VCARD" {
			return false
		}
		fields := recordFields(lines[2:len(lines)-1], "N", "FN", "ORG", "TEL;TYPE=CELL", "EMAIL", "ADR;TYPE=WORK")
		name := contactName.FindStringSubmatch(fields["N"])
		if name == nil || fields["FN"] == "" || strings.TrimSpace(name[2]+" "+name[1]) != fields["FN"] {
			return false
		}
		if v := fields["ADR;TYPE=WORK"]; v != "" && !contactAddress.MatchString(v) {
			return false
		}
		if v := fields["EMAIL"]; v != "" && !contactMail.MatchString(v) {
			return false
		}
		if v := fields["TEL;TYPE=CELL"]; v != "" {
			digits := 0
			for _, r := range v {
				if r >= '0' && r <= '9' {
					digits++
				}
			}
			if digits < 5 || digits > 18 || !contactPhone.MatchString(v) {
				return false
			}
		}
		return true
	}
	if kind != "event" || len(lines) < 11 || lines[0] != "BEGIN:VCALENDAR" || lines[1] != "VERSION:2.0" ||
		lines[2] != "PRODID:-//QR-Forge//Studio//EN" || lines[3] != "BEGIN:VEVENT" ||
		lines[len(lines)-2] != "END:VEVENT" || lines[len(lines)-1] != "END:VCALENDAR" {
		return false
	}
	fields := recordFields(lines[4:len(lines)-2], "UID", "DTSTAMP", "DTSTART", "DTEND", "SUMMARY", "LOCATION", "DESCRIPTION")
	const layout = "20060102T150405Z"
	_, e1 := time.Parse(layout, fields["DTSTAMP"])
	start, e2 := time.Parse(layout, fields["DTSTART"])
	end, e3 := time.Parse(layout, fields["DTEND"])
	// The editor represents instants to the minute and emits canonical UTC.
	// time.Parse can silently accept fractional seconds without a layout token.
	return eventUID.MatchString(fields["UID"]) && fields["SUMMARY"] != "" &&
		e1 == nil && len(fields["DTSTAMP"]) == len(layout) &&
		e2 == nil && e3 == nil && start.Second() == 0 && end.Second() == 0 &&
		len(fields["DTSTART"]) == len(layout) && len(fields["DTEND"]) == len(layout) && end.After(start)
}

func recordFields(lines []string, allowed ...string) map[string]string {
	fields := make(map[string]string, len(lines))
	for _, line := range lines {
		key, value, ok := strings.Cut(line, ":")
		if !ok || !cleanRecord(value) || fields[key] != "" {
			return nil
		}
		for len(allowed) > 0 && allowed[0] != key {
			allowed = allowed[1:]
		}
		if len(allowed) == 0 {
			return nil
		}
		allowed = allowed[1:]
		fields[key] = value
	}
	return fields
}

func cleanRecord(value string) bool {
	escape := false
	for _, r := range value {
		if r < 32 && r != '\t' || r == 127 {
			return false
		}
		if escape {
			if !strings.ContainsRune(`\;,n`, r) {
				return false
			}
			escape = false
		} else if r == '\\' {
			escape = true
		}
	}
	return !escape && strings.TrimSpace(value) != ""
}
