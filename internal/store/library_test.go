package store

import (
	"errors"
	"fmt"
	"reflect"
	"testing"
	"time"
)

func TestLibraryBatchPreservesHistoryAndScope(t *testing.T) {
	s := abrir(t)
	ctx := t.Context()
	user, other := usuario(t, s, "atlas"), usuario(t, s, "iris")
	now := time.Now().UTC().Truncate(time.Second)
	s.AhoraCon(func() time.Time { return now })
	url := "https://example.invalid/menu"
	kind, raw := "text", "Printed"
	soon := now.Add(time.Second)
	var ids []string
	for i := range 65 {
		n := NuevoQR{UserID: user.ID, Title: fmt.Sprintf("item-%02d", i), Type: "dynamic", DestinationURL: &url}
		if i == 1 {
			n.Type = "static"
			n.DestinationURL = nil
			n.StaticKind = &kind
			n.StaticPayload = &raw
		}
		if i == 2 {
			n.ExpiresAt = &soon
		}
		if i == 64 {
			n.UserID = other.ID
		}
		id, err := s.CrearQR(ctx, n, 70)
		if err != nil {
			t.Fatal(err)
		}
		ids = append(ids, id)
	}
	read := func() Library {
		t.Helper()
		data, err := s.ReadLibrary(ctx, user.ID)
		if err != nil {
			t.Fatal(err)
		}
		return data
	}
	lib := read()
	if len(lib.Codes) != 64 || len(lib.Entries) != 64 {
		t.Fatalf("invalid scope: %d codes", len(lib.Codes))
	}
	var refs []Reference
	for i, id := range ids {
		if i != 5 {
			refs = append(refs, Reference{ID: id, Revision: lib.Entries[id].Revision})
		}
	}
	b := Batch{Op: "pause", Items: refs}
	preview, err := s.LibraryBatch(ctx, user.ID, b)
	if err != nil || preview[1].Result != "fixed" || preview[2].Result != "ok" || preview[len(refs)-1].Result != "notFound" {
		t.Fatal(err, preview)
	}
	if !reflect.DeepEqual(lib, read()) {
		t.Fatal("preflight changed data")
	}
	// Edits in the same second and a style-only update both invalidate a reference.
	newTitle := "External edit"
	if _, err = s.ActualizarQR(ctx, ids[3], user.ID, Cambios{Title: &newTitle}); err != nil {
		t.Fatal(err)
	}
	if _, err = s.SaveDesign(ctx, ids[4], user.ID, `{"version":1}`, func(Design) bool { return true }); err != nil {
		t.Fatal(err)
	}
	code, err := s.QRPorSlug(ctx, ids[0])
	if err != nil {
		t.Fatal(err)
	}
	if err = s.RegistrarEscaneo(ctx, Visita{OrigenQR: code.OrigenQR, Instante: now}); err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Second)
	b.Apply = true
	results, err := s.LibraryBatch(ctx, user.ID, b)
	if err != nil {
		t.Fatal(err)
	}
	for i, want := range []string{"ok", "fixed", "renewFirst", "changed", "changed"} {
		if results[i].Result != want {
			t.Fatalf("item %d: %s != %s", i, results[i].Result, want)
		}
	}
	after := read()
	for _, row := range after.Codes {
		original := lib.Entries[row.ID]
		if row.ID == ids[0] && row.ScanCount != 1 {
			t.Fatal("lost a scan")
		}
		if row.ID == ids[5] && !reflect.DeepEqual(original, after.Entries[row.ID]) {
			t.Fatal("manual exclusion changed")
		}
		for i, id := range ids {
			if row.ID == id && row.IsActive != (i >= 1 && i <= 5) {
				t.Fatalf("unexpected state for item %d", i)
			}
		}
	}
	q, err := s.QRDelDueno(ctx, ids[64], other.ID)
	if err != nil || !q.IsActive {
		t.Fatal("foreign item changed")
	}
	replay, err := s.LibraryBatch(ctx, user.ID, b)
	if err != nil || replay[0].Result != "changed" {
		t.Fatal("stale replay", err)
	}
	// A visit queued while active is retained even if the code was paused.
	if err = s.RegistrarEscaneo(ctx, Visita{OrigenQR: code.OrigenQR, Instante: now}); err != nil {
		t.Fatal(err)
	}
	stats, err := s.Estadisticas(ctx, ids[0], user.ID)
	if err != nil || stats.Total != 2 || *stats.QR.DestinationURL != url {
		t.Fatal("missing history or wrong destination", err)
	}
}

func TestLibraryRollbackAndReuse(t *testing.T) {
	s := abrir(t)
	ctx := t.Context()
	u := usuario(t, s, "atlas")
	now := time.Now().UTC().Truncate(time.Second)
	s.AhoraCon(func() time.Time { return now })
	url := "https://example.invalid/read"
	create := func(id string) {
		t.Helper()
		if _, err := s.CrearQR(ctx, NuevoQR{UserID: u.ID, Type: "dynamic", Title: id, SlugPedido: id, DestinationURL: &url}, 10); err != nil {
			t.Fatal(err)
		}
	}
	create("one")
	create("two")
	before, err := s.ReadLibrary(ctx, u.ID)
	if err != nil {
		t.Fatal(err)
	}
	b := Batch{Op: "assign", Value: "Test", Apply: true, Items: []Reference{{ID: "one", Revision: before.Entries["one"].Revision}, {ID: "two", Revision: before.Entries["two"].Revision}}}
	if _, err = s.db.Exec(`CREATE TRIGGER stop_test BEFORE UPDATE OF campaign ON qr_codes WHEN OLD.id='two' BEGIN SELECT RAISE(ABORT,'test'); END`); err != nil {
		t.Fatal(err)
	}
	if _, err = s.LibraryBatch(ctx, u.ID, b); err == nil {
		t.Fatal("expected error")
	}
	current, err := s.ReadLibrary(ctx, u.ID)
	if err != nil || !reflect.DeepEqual(current, before) {
		t.Fatal("partial commit", err)
	}
	if err = s.BorrarQR(ctx, "one", u.ID, nil); err != nil {
		t.Fatal(err)
	}
	create("one")
	b.Items = b.Items[:1]
	results, err := s.LibraryBatch(ctx, u.ID, b)
	if err != nil || results[0].Result != "changed" {
		t.Fatal("selection applied to reused slug")
	}
	if _, err = s.CrearQR(ctx, NuevoQR{UserID: u.ID, Type: "dynamic", Title: "other", DestinationURL: &url, CopyDesign: &b.Items[0]}, 20); !errors.Is(err, ErrModificado) {
		t.Fatal(err)
	}
	if err = s.Integridad(ctx); err != nil {
		t.Fatal(err)
	}
}
