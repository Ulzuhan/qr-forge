package store

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"
)

func TestScanReportLeavesPrintedLinksAndWritesIndependent(t *testing.T) {
	s := abrir(t)
	ctx := t.Context()
	user := usuario(t, s, "reader")
	id, err := s.CrearQR(ctx, NuevoQR{UserID: user.ID, Title: "Lobby", Type: "dynamic", DestinationURL: ptr("https://example.invalid"), Campaign: ptr("Open")}, 10)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.informes.Exec("UPDATE qr_codes SET title='bad' WHERE id=?", id); err == nil {
		t.Fatal("reports can write")
	}
	if s.informes.Stats().MaxOpenConnections != 1 {
		t.Fatal("unbounded reader")
	}
	now := time.Now().UTC().Truncate(time.Second)
	insertarEscaneo(t, s, id, now, "XX")
	window := ScanWindow{Since: now.Add(-time.Hour), From: now, Until: now.Add(time.Hour)}
	read := func(ctx context.Context, f func(string) (string, string)) ([]ScanSeries, error) {
		return s.ScanReport(ctx, user.ID, window, f)
	}
	// Keep SQLite rows open while changing campaigns and recording the next scan.
	started := make(chan struct{})
	release := make(chan struct{})
	done := make(chan error, 1)
	go func() {
		records, err := read(ctx, func(string) (string, string) {
			close(started)
			<-release
			return "", ""
		})
		if err == nil && (len(records) != 1 || records[0].Campaign != "Open" || records[0].Current.Countries[""] != 1 || records[0].Current.Countries["GB"] != 0) {
			err = errors.New("mixed snapshots")
		}
		done <- err
	}()
	defer func() {
		select {
		case <-release:
		default:
			close(release)
		}
	}()
	select {
	case <-started:
	case err := <-done:
		t.Fatalf("stopped early: %v", err)
	case <-time.After(3 * time.Second):
		t.Fatal("reader did not open")
	}
	wait, cancel := context.WithTimeout(ctx, time.Second)
	defer cancel()
	link, err := s.QRPorSlug(wait, id)
	if err != nil || link.ID != id {
		t.Fatalf("printed url unavailable: %v", err)
	}
	if _, err = s.db.ExecContext(wait, "UPDATE qr_codes SET campaign='Next' WHERE id=?", id); err != nil {
		t.Fatal(err)
	}
	if err = s.RegistrarEscaneo(wait, Visita{OrigenQR: link.OrigenQR, Instante: now, Pais: ptr("GB")}); err != nil {
		t.Fatal(err)
	}
	cancelled, stop := context.WithCancel(ctx)
	stop()
	if _, err = read(cancelled, nil); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancel not propagated: %v", err)
	}
	close(release)
	if err = <-done; err != nil {
		t.Fatal(err)
	}
	records, err := read(ctx, func(string) (string, string) { return "", "" })
	if err != nil || len(records) != 1 || records[0].Campaign != "Next" || records[0].Days[now.Unix()/86400] != 2 {
		t.Fatalf("history: %v %+v", err, records)
	}
}

func TestScanReportNeverForwardsMalformedCountry(t *testing.T) {
	s := abrir(t)
	ctx := t.Context()
	user := usuario(t, s, "labels")
	id, err := s.CrearQR(ctx, NuevoQR{UserID: user.ID, Title: "Print", Type: "dynamic", DestinationURL: ptr("https://example.invalid")}, 10)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	for _, country := range []string{"ES", "FR\x00legacy", "XX", "us", "TOOLONG"} {
		insertarEscaneo(t, s, id, now, country)
	}
	records, err := s.ScanReport(ctx, user.ID, ScanWindow{Since: now, From: now, Until: now.Add(time.Second)}, func(string) (string, string) { return "", "" })
	if err != nil || len(records) != 1 {
		t.Fatalf("snapshot: %v", err)
	}
	got := records[0].Current.Countries
	if len(got) != 2 || got["ES"] != 1 || got[""] != 4 {
		t.Fatalf("country validation: %v", got)
	}
}

func TestScanReportImportedRowsShareUTCDayAcrossTheCut(t *testing.T) {
	s := abrir(t)
	ctx := t.Context()
	owner := usuario(t, s, "local")
	create := func(user string) string {
		id, err := s.CrearQR(ctx, NuevoQR{UserID: user, Title: "Fixture", Type: "dynamic", DestinationURL: ptr("https://example.invalid")}, 10)
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	id, other := create(owner.ID), create(usuario(t, s, "elsewhere").ID)
	cut := time.Date(2027, 2, 20, 12, 35, 0, 0, time.UTC)
	start, end := cut.Add(-24*time.Hour), cut.Add(24*time.Hour)
	for _, row := range []struct {
		when    time.Time
		country string
	}{
		{end, "IT"}, {cut, "FR"}, {start, "DE"}, {cut.Add(-time.Second), "DE"},
		{start.Add(-time.Second), "IT"}, {end.Add(-time.Second), "FR"}, {cut, "GB"},
	} {
		insertarEscaneo(t, s, id, row.when, row.country)
	}
	insertarEscaneo(t, s, other, cut, "IT")
	got, err := s.ScanReport(ctx, owner.ID, ScanWindow{Since: start, From: cut, Until: end}, func(string) (string, string) { return "device", "browser" })
	if err != nil || len(got) != 1 {
		t.Fatal(err, got)
	}
	q, day := got[0], cut.Unix()/86400
	if q.ID != id || len(q.Days) != 3 || q.Days[day-1] != 1 || q.Days[day] != 3 || q.Days[day+1] != 1 ||
		len(q.Current.Countries) != 2 || q.Current.Countries["FR"] != 2 || q.Current.Countries["GB"] != 1 ||
		len(q.Previous.Countries) != 1 || q.Previous.Countries["DE"] != 2 ||
		q.Previous.Devices["device"] != 2 || q.Current.Browsers["browser"] != 3 {
		t.Fatalf("different time windows: %+v", q)
	}
}

// Run with go test -run '^$' -bench '^BenchmarkScanReport$' -benchmem ./internal/store.
// Populate the database once. Only the read and the validation are timed.
func BenchmarkScanReport(b *testing.B) {
	s, err := Open(filepath.Join(b.TempDir(), "reports.db"))
	if err != nil {
		b.Fatal(err)
	}
	b.Cleanup(func() { s.Close() })
	ctx := b.Context()
	u, err := s.UpsertUser(ctx, "reports", "reports@example.invalid", nil)
	if err != nil {
		b.Fatal(err)
	}
	id, err := s.CrearQR(ctx, NuevoQR{UserID: u.ID, Title: "Local", Type: "dynamic", DestinationURL: ptr("https://example.invalid")}, 10)
	if err != nil {
		b.Fatal(err)
	}
	const visits = 100000
	cut := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	_, err = s.db.ExecContext(ctx, `WITH RECURSIVE v(i) AS (VALUES(0) UNION ALL SELECT i+1 FROM v WHERE i+1<?)
		INSERT INTO qr_scans(qr_id,scanned_at,country,user_agent)
		SELECT ?,?+i,'ES','Android' FROM v`, visits, id, cut.Unix()-visits/2)
	if err != nil {
		b.Fatal(err)
	}
	window := ScanWindow{Since: cut.Add(-24 * time.Hour), From: cut, Until: cut.Add(24 * time.Hour)}
	classify := func(agent string) (string, string) { return agent, "" }
	b.ReportAllocs()
	for b.Loop() {
		data, err := s.ScanReport(ctx, u.ID, window, classify)
		if err != nil {
			b.Fatal(err)
		}
		if len(data) != 1 || data[0].Current.Countries["ES"] != visits/2 || data[0].Previous.Countries["ES"] != visits/2 {
			b.Fatal("unexpected totals")
		}
	}
	b.ReportMetric(visits, "visits/op")
}
