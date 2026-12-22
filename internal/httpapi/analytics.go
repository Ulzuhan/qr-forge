package httpapi

import (
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

const reportDay = 24 * time.Hour

// SetScanRetention is configured before Serve, from the same value as cleanup.
func (s *Server) SetScanRetention(v time.Duration) {
	s.retencion = v
}

// Dates in the report are integer UTC days since 1970, including both endpoints.
// The client never needs the exact time of a scan or the server's local zone.
type scanResponse struct {
	Owner         string             `json:"owner"`
	Today         int64              `json:"today"`
	From          int64              `json:"from"`
	To            int64              `json:"to"`
	CutoffDay     int64              `json:"cutoffDay"`
	PartialCutoff bool               `json:"partialCutoff"`
	RetentionDays int                `json:"retentionDays"`
	Codes         []store.ScanSeries `json:"codes"`
}

func reportDates(raw string, today, first time.Time) (time.Time, time.Time, bool) {
	bad := time.Time{}
	p, err := url.ParseQuery(raw)
	if err != nil {
		return bad, bad, false
	}
	if len(p) == 0 || len(p) == 1 && len(p["days"]) == 1 {
		// Complete days by default. "Today" is explicitly partial.
		switch p.Get("days") {
		case "1":
			return today, today, true
		case "7":
			return today.Add(-7 * reportDay), today.Add(-reportDay), true
		case "30":
			return today.Add(-30 * reportDay), today.Add(-reportDay), true
		case "90":
			return today.Add(-90 * reportDay), today.Add(-reportDay), true
		case "":
			if len(p) == 0 {
				return today.Add(-30 * reportDay), today.Add(-reportDay), true
			}
		}
		return bad, bad, false
	}
	if len(p) != 2 || len(p["from"]) != 1 || len(p["to"]) != 1 {
		return bad, bad, false
	}
	from, err1 := time.Parse(time.DateOnly, p.Get("from"))
	to, err2 := time.Parse(time.DateOnly, p.Get("to"))
	// Permit inspecting a year beyond retention to explain absent history.
	if err1 != nil || err2 != nil || from.Before(first.Add(-365*reportDay)) || to.After(today) || to.Before(from) || to.Sub(from) >= 365*reportDay {
		return bad, bad, false
	}
	return from, to, true
}

// Use the same allowlist for already summarized labels and legacy user-agents.
func scanLabels(agent string) (string, string) {
	label := resumenAgente(agent)
	if label == nil {
		return "", ""
	}
	if d, b, ok := strings.Cut(*label, " · "); ok {
		return d, b
	}
	switch *label {
	case "iPhone", "iPad", "Android", "Windows", "Mac", "ChromeOS", "Linux":
		return *label, ""
	case "Bot":
		return "Bot", "Bot"
	default:
		return "", *label
	}
}

func (s *Server) analytics(w http.ResponseWriter, r *http.Request) {
	u := s.exigirUsuario(w, r)
	if u == nil {
		return
	}
	now := s.ahora().UTC().Truncate(time.Second)
	today := now.Truncate(reportDay)
	cutoff := now.Add(-s.retencion)
	first := cutoff.Truncate(reportDay)
	from, to, ok := reportDates(r.URL.RawQuery, today, first)
	if !ok {
		errorJSON(w, http.StatusBadRequest, "Invalid UTC date range")
		return
	}
	// Recheck the session and expected owner before a local export, without
	// repeating a potentially large report or disclosing any ownership metadata.
	if r.Method == http.MethodHead {
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusOK)
		return
	}
	until := to.Add(reportDay)
	since := from.Add(-until.Sub(from))
	if since.Before(cutoff) {
		since = cutoff
	}
	if until.After(now) {
		until = now.Add(time.Second)
	}
	ctx, cancel := contextoBreve(r)
	defer cancel()
	codes, err := s.almacen.ScanReport(ctx, u.ID, store.ScanWindow{Since: since, From: from, Until: until}, scanLabels)
	if err != nil {
		errorJSON(w, http.StatusServiceUnavailable, "Scan report unavailable")
		return
	}
	escribirJSON(w, http.StatusOK, scanResponse{
		Owner: u.ID, Today: today.Unix() / 86400, From: from.Unix() / 86400, To: to.Unix() / 86400,
		CutoffDay: first.Unix() / 86400, PartialCutoff: !first.Equal(cutoff),
		RetentionDays: int(s.retencion / reportDay), Codes: codes,
	})
}
