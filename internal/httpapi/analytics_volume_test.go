package httpapi

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

// QRFORGE_REPORT_VOLUME=1 go test -count=1 -v -run TestReportVolume ./internal/httpapi
// One writer at each step, a new database and loopback HTTP only.
func TestReportVolume(t *testing.T) {
	if os.Getenv("QRFORGE_REPORT_VOLUME") != "1" {
		t.Skip("opt in to the 500,000-visit test")
	}
	path := filepath.Join(t.TempDir(), "volume.db")
	a, err := store.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	ctx := t.Context()
	u, err := a.UpsertUser(ctx, "example", "example@example.invalid", nil)
	if err != nil {
		t.Fatal(err)
	}
	id, err := a.CrearQR(ctx, store.NuevoQR{UserID: u.ID, Title: "Local", Type: "dynamic", DestinationURL: puntero("https://example.invalid")}, 10)
	if err != nil {
		t.Fatal(err)
	}
	if err = a.Close(); err != nil {
		t.Fatal(err)
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	today := time.Now().UTC().Truncate(reportDay)
	for _, n := range []int{10000, 90000, 400000} {
		_, err = db.Exec(`WITH RECURSIVE v(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM v WHERE i<?)
            INSERT INTO qr_scans(qr_id,scanned_at,country,user_agent)
            SELECT ?,?-i,'ES','Android' FROM v`, n, id, today.Unix())
		if err != nil {
			t.Fatal(err)
		}
	}
	if err = db.Close(); err != nil {
		t.Fatal(err)
	}
	a, err = store.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer a.Close()
	sess, err := a.CrearSesion(ctx, u.ID, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	s, err := New(a, nil, "https://qr.example.invalid", time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(s.Handler())
	defer server.Close()
	client := server.Client()
	client.CheckRedirect = func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse }
	client.Timeout = 12 * time.Second
	fetch := func(route string, report bool) error {
		req, e := http.NewRequestWithContext(ctx, "GET", server.URL+route, nil)
		if e != nil {
			return e
		}
		if report {
			req.AddCookie(&http.Cookie{Name: cookieSesion, Value: sess})
			req.Header.Set("X-QR-Owner", u.ID)
		}
		resp, e := client.Do(req)
		if e != nil {
			return e
		}
		defer resp.Body.Close()
		if report {
			var v scanResponse
			if resp.StatusCode != 200 || json.NewDecoder(resp.Body).Decode(&v) != nil || len(v.Codes) != 1 || v.Codes[0].Current.Countries["ES"] != 500000 {
				return fmt.Errorf("incomplete report, status %d", resp.StatusCode)
			}
		} else {
			if resp.StatusCode != http.StatusFound || resp.Header.Get("Location") != "https://example.invalid" {
				return fmt.Errorf("wrong redirect, status %d", resp.StatusCode)
			}
			_, e = io.Copy(io.Discard, resp.Body)
		}
		return e
	}
	type result struct {
		elapsed int64
		err     error
	}
	reports := make(chan result, 5)
	for range 5 {
		go func() {
			start := time.Now()
			e := fetch("/api/analytics?days=30", true)
			reports <- result{time.Since(start).Milliseconds(), e}
		}()
	}
	var links, elapsed []int64
	for range 100 {
		time.Sleep(10 * time.Millisecond)
		start := time.Now()
		if err = fetch("/r/"+id, false); err != nil {
			t.Fatal(err)
		}
		links = append(links, time.Since(start).Microseconds())
	}
	for range 5 {
		res := <-reports
		if res.err != nil {
			t.Fatal(res.err)
		}
		elapsed = append(elapsed, res.elapsed)
	}
	slices.Sort(links)
	slices.Sort(elapsed)
	t.Logf("5 HTTP reports in ms: %v. 100 HTTP redirects, p95 %d us", elapsed, links[94])
}
