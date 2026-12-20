package store

import (
	"context"
	"database/sql"
	"errors"
	"path/filepath"
	"testing"
	"time"
)

func TestImpresosSoloLeenDatosConfirmados(t *testing.T) {
	s, err := Open(filepath.Join(t.TempDir(), "panel #1 con espacios.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	ctx := context.Background()
	u := usuario(t, s, "impresos")
	id, err := s.CrearQR(ctx, NuevoQR{UserID: u.ID, Type: "dynamic", Title: "Museo", DestinationURL: ptr("https://old.example/")}, 5)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.impresos.Exec("UPDATE qr_codes SET title='otro' WHERE id=?", id); err == nil {
		t.Fatal("el lector consiguió escribir")
	}
	// El ocupante del panel mantiene la única conexión de gestión y una
	// escritura pendiente. El enlace impreso ve el último valor confirmado.
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if _, err = tx.Exec("UPDATE qr_codes SET destination_url=? WHERE id=?", "https://new.example/", id); err != nil {
		t.Fatal(err)
	}
	for i, want := range []string{"https://old.example/", "https://new.example/"} {
		wait, cancel := context.WithTimeout(ctx, time.Second)
		got, err := s.QRPorSlug(wait, id)
		cancel()
		if err != nil || got.DestinationURL == nil || *got.DestinationURL != want || got.ID != id {
			t.Fatalf("lectura %d: %+v %v", i, got, err)
		}
		if i == 0 {
			if err := tx.Commit(); err != nil {
				t.Fatal(err)
			}
		}
	}
	if err := s.BorrarQR(ctx, id, u.ID, nil); err != nil {
		t.Fatal(err)
	}
	if _, err := s.QRPorSlug(ctx, id); !errors.Is(err, ErrNoEncontrado) {
		t.Fatalf("lectura tras borrar: %v", err)
	}
}

func TestImpresosConfirmanWALUnaSolaConexionDeEscritura(t *testing.T) {
	s := abrir(t)
	for i, db := range []*sql.DB{s.db, s.impresos} {
		if db.Stats().MaxOpenConnections != 1 {
			t.Fatal("número de conexiones inesperado")
		}
		var fk, ro, sync, timeout int
		var journal string
		if err := db.QueryRow(`SELECT * FROM pragma_foreign_keys, pragma_query_only, pragma_synchronous, pragma_busy_timeout, pragma_journal_mode`).Scan(&fk, &ro, &sync, &timeout, &journal); err != nil {
			t.Fatal(err)
		}
		if fk != 1 || ro != i || sync != 1 || timeout != 5000 || journal != "wal" {
			t.Fatalf("conexión %d: %d %d %d %d %s", i, fk, ro, sync, timeout, journal)
		}
	}
	if err := s.Vivo(context.Background()); err != nil {
		t.Fatal(err)
	}
}

func TestSerie30FechasUTCPaisesYAcumulado(t *testing.T) {
	s := abrir(t)
	ctx := context.Background()
	ahora := time.Date(2028, 3, 29, 0, 0, 0, 0, time.UTC)
	s.AhoraCon(func() time.Time { return ahora })
	u := usuario(t, s, "serie")
	id, err := s.CrearQR(ctx, NuevoQR{UserID: u.ID, Type: "dynamic", Title: "Cartel", DestinationURL: ptr("https://event.example/")}, 4)
	if err != nil {
		t.Fatal(err)
	}
	inicio := time.Date(2028, 2, 29, 0, 0, 0, 0, time.UTC)
	insertarEscaneo(t, s, id, inicio.Add(-time.Second), "IT")
	for i, pais := range []string{"ES", "FR", "DE", "PT", "GB", "NL", "DK", "BE", "FI", "US", "CA", "JP"} {
		insertarEscaneo(t, s, id, inicio.Add(time.Duration(i)*24*time.Hour), pais)
	}
	insertarEscaneo(t, s, id, ahora, "ES")
	for _, hora := range []time.Time{ahora, ahora.Add(23*time.Hour + 59*time.Minute)} {
		s.AhoraCon(func() time.Time { return hora })
		e, err := s.Estadisticas(ctx, id, u.ID)
		if err != nil {
			t.Fatal(err)
		}
		if !e.Desde.Equal(inicio) || e.Total != 14 || len(e.Daily) != 13 || e.Daily[0].Day != "2028-02-29" || e.Daily[12].Day != "2028-03-29" {
			t.Fatalf("ventana %+v", e)
		}
		if e.CountryCount != 13 || len(e.Countries) != 10 || e.Countries[0] != (Pais{"ES", 2}) {
			t.Fatalf("países %+v", e)
		}
	}
	lista, err := s.ListarQR(ctx, u.ID)
	if err != nil || len(lista) != 1 || lista[0].ScanCount != 14 {
		t.Fatalf("recuento panel %+v %v", lista, err)
	}
}
