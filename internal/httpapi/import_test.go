package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

const card = "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Díaz;Inés;;;\r\nFN:Inés Díaz\r\nADR;TYPE=WORK:;;Calle 1\\, 2º\\; A\\nMadrid;;;;\r\nEND:VCARD\r\n"
const event = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//QR-Forge//Studio//EN\r\nBEGIN:VEVENT\r\nUID:0123456789abcdef0123@qr.invalid\r\nDTSTAMP:20261201T120000Z\r\nDTSTART:20270310T073000Z\r\nDTEND:20270310T083000Z\r\nSUMMARY:Visita\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"

func TestStructured(t *testing.T) {
	for _, tc := range []struct {
		kind, value string
		ok          bool
	}{
		{"contact", card, true}, {"event", event, true}, {"location", "geo:-90,180", true},
		{"location", "geo:90.000000001,0", false}, {"location", "geo:1,181", false},
		{"location", "geo:0,0?url=bad", false}, {"location", "geo:NaN,0", false},
		{"event", strings.Replace(event, "0830", "0630", 1), false},
		{"event", strings.Replace(event, "083000Z", "083030Z", 1), false},
		{"event", strings.Replace(event, "073000Z", "073000.2Z", 1), false},
		{"event", strings.Replace(event, "SUMMARY:", "SUMMARY:X\r\nBEGIN:VALARM\r\nSUMMARY:", 1), false},
		{"event", strings.Replace(event, "20270310", "20270230", 1), false},
		{"event", strings.Replace(event, "Visita", "Visi\r\n ta", 1), true},
		{"contact", strings.Replace(card, "FN:", "URL:test\r\nFN:", 1), false},
		{"contact", strings.Replace(card, "FN:", "FN:a\rFN:", 1), false},
		{"contact", card + card, false}, {"contact", event, false},
	} {
		if got := validarEstatico(tc.kind, tc.value) == ""; got != tc.ok {
			t.Errorf("%s: got %v want %v", tc.kind, got, tc.ok)
		}
	}
}

func TestImport(t *testing.T) {
	db, s, owner, slug := banco(t)
	ctx := t.Context()
	token, err := db.CrearSesion(ctx, owner, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	existing, err := db.QRDelDueno(ctx, slug, owner)
	if err != nil {
		t.Fatal(err)
	}
	if err = db.RegistrarEscaneo(ctx, store.Visita{OrigenQR: store.OrigenQR{ID: slug, UserID: owner, Creado: existing.CreatedAt.Unix()}, Instante: time.Now()}); err != nil {
		t.Fatal(err)
	}
	h := s.Handler()
	const origin = "https://qr.example.invalid"
	const path = "/api/library/import"
	call := func(cookie, expected, site, url, body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", origin+url, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Origin", site)
		r.Header.Set("X-QR-Owner", expected)
		r.AddCookie(&http.Cookie{Name: cookieSesion, Value: cookie})
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	for _, tc := range []struct {
		cookie, expected, site, body string
		status                       int
	}{
		{"", owner, origin, "{}", 401}, {token, "", origin, "{}", 403}, {token, "switched", origin, "{}", 403},
		{token, owner, "https://other.invalid", "{}", 403}, {token, owner, origin, "{}", 400},
		{token, owner, origin, `{"items":[{"id":"abc"}]}`, 400},
		{token, owner, origin, strings.Repeat(" ", 65537), 413},
	} {
		w := call(tc.cookie, tc.expected, tc.site, path, tc.body)
		if w.Code != tc.status {
			t.Fatalf("expected %d, got %d", tc.status, w.Code)
		}
	}
	key := func(i int) string { return fmt.Sprintf("b-%032x", i) }
	items := []store.ImportItem{
		{ID: key(1), Title: "Visita", Kind: "event", Payload: event},
		{ID: key(2), Title: "VIＳITA", Kind: "contact", Payload: card},
		{ID: key(3), Title: "Lugar", Kind: "location", Payload: "geo:200,2"},
		{ID: key(4), Title: "Inés", Kind: "contact", Payload: card},
		{ID: key(5), Title: "Día", Kind: "location", Payload: "geo:0,0"},
	}
	send := func(rows []store.ImportItem) *httptest.ResponseRecorder {
		data, _ := json.Marshal(map[string]any{"campaign": "Muestra", "items": rows})
		return call(token, owner, origin, path, string(data))
	}
	for _, rows := range [][]store.ImportItem{{items[0], items[0]}, make([]store.ImportItem, 17)} {
		if w := send(rows); w.Code != 400 {
			t.Fatal(w.Code)
		}
	}
	check := func(w *httptest.ResponseRecorder, expected string) {
		t.Helper()
		var result struct{ Results []store.ImportResult }
		if w.Code != 200 || w.Header().Get("Cache-Control") != "no-store" || json.Unmarshal(w.Body.Bytes(), &result) != nil {
			t.Fatal(w.Code)
		}
		var states []string
		for _, out := range result.Results {
			if out.Result == "saved" && !libraryTag.MatchString(out.Revision) {
				t.Fatal("missing owner revision")
			}
			states = append(states, out.Result)
		}
		if strings.Join(states, ",") != expected {
			t.Fatalf("%v wanted %s", states, expected)
		}
	}
	t.Setenv("QRFORGE_MAX_CREATES_PER_HOUR", "2")
	w := send(items)
	check(w, "saved,exists,invalid,saved,rate")
	if w.Header().Get("Retry-After") == "" {
		t.Fatal("no cooldown")
	}
	check(send(items), "saved,exists,invalid,saved,rate")
	if w := call(token, owner, origin, "/api/qr", `{"title":"limited","type":"static","staticKind":"text","staticPayload":"test"}`); w.Code != 429 {
		t.Fatalf("shared rate: %d", w.Code)
	}
	t.Setenv("QRFORGE_MAX_CREATES_PER_HOUR", "100")
	t.Setenv("QRFORGE_MAX_QRS_PER_USER", "3")
	check(send(items), "saved,exists,invalid,saved,quota")
	items[0].Title = "Changed"
	check(send(items[:1]), "conflict")
	if after, err := db.QRDelDueno(ctx, key(1), owner); err != nil || after.Title != "Visita" || *after.StaticPayload != event {
		t.Fatal("changed on retry")
	}
	t.Setenv("QRFORGE_MAX_QRS_PER_USER", "4")
	// Simultaneous retries, including two windows with different keys for the same alias.
	responses := make(chan *httptest.ResponseRecorder, 12)
	for i := 0; i < 12; i++ {
		go func(i int) {
			row := items[4]
			row.ID = key(10 + i%2)
			responses <- send([]store.ImportItem{row})
		}(i)
	}
	saved := 0
	for range 12 {
		w := <-responses
		if strings.Contains(w.Body.String(), `"saved"`) {
			check(w, "saved")
			saved++
		} else {
			check(w, "exists")
		}
	}
	if saved != 6 {
		t.Fatal(saved)
	}
	lib, err := db.ReadLibrary(ctx, owner)
	if err != nil || len(lib.Codes) != 4 {
		t.Fatal("unexpected size", err)
	}
	for _, q := range lib.Codes {
		if q.ID == slug && (q.ScanCount != 1 || !reflect.DeepEqual(q.QR, *existing)) {
			t.Fatal("changed original")
		}
	}
	other, err := db.UpsertUser(ctx, "second", "second@example.invalid", nil)
	if err != nil {
		t.Fatal(err)
	}
	second, err := db.CrearSesion(ctx, other.ID, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	data, _ := json.Marshal(map[string]any{"items": []store.ImportItem{items[3], {ID: key(30), Title: "Inés", Kind: "contact", Payload: card}}})
	check(call(second, other.ID, origin, path, string(data)), "conflict,saved")
}
