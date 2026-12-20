package httpapi

import (
	"errors"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

func TestCondicionInclusoEnElMismoSegundo(t *testing.T) {
	a, _, user, id := banco(t)
	ctx := t.Context()
	instante := time.Date(2026, 12, 17, 20, 59, 59, 0, time.UTC)
	a.AhoraCon(func() time.Time { return instante })
	inicial, err := a.ActualizarQR(ctx, id, user, store.Cambios{Title: puntero("Carta")})
	if err != nil {
		t.Fatal(err)
	}
	condicion := func(valor string) store.CondicionQR {
		req := httptest.NewRequest("PATCH", "/api/qr/"+id, nil)
		req.Header.Set("If-Match", valor)
		return condicionQR(req)
	}
	tag := strconv.Quote(revisionQR(camposQR(*inicial)))
	if condicion("W/"+tag)(*inicial) || condicion("")(*inicial) || !condicion("*")(*inicial) {
		t.Fatal("se esperaba una versión fuerte o *")
	}
	actual, err := a.ActualizarQR(ctx, id, user, store.Cambios{
		DestinationURL: puntero("https://example.com/invierno"),
		Condicion:      condicion(`"antigua", ` + tag),
	})
	if err != nil {
		t.Fatal(err)
	}
	if !inicial.UpdatedAt.Equal(actual.UpdatedAt) || condicion(tag)(*actual) {
		t.Fatal("dos destinos distintos con el mismo updatedAt necesitan versiones diferentes")
	}
	if _, err = a.ActualizarQR(ctx, id, user, store.Cambios{IsActive: puntero(false), Condicion: condicion(tag)}); !errors.Is(err, store.ErrModificado) {
		t.Fatalf("pausa desde la ficha anterior: %v", err)
	}
	if err = a.BorrarQR(ctx, id, user, condicion(tag)); !errors.Is(err, store.ErrModificado) {
		t.Fatalf("borrado desde la ficha anterior: %v", err)
	}
	q, err := a.QRDelDueno(ctx, id, user)
	if err != nil || !q.IsActive || q.DestinationURL == nil || *q.DestinationURL != "https://example.com/invierno" {
		t.Fatalf("se perdió el destino aceptado: %v", err)
	}
	if err = a.BorrarQR(ctx, id, user, condicion(strconv.Quote(revisionQR(camposQR(*q))))); err != nil {
		t.Fatalf("borrado con la revisión actual: %v", err)
	}
}
