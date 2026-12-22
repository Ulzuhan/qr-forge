package store

import (
	"context"
	"errors"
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
