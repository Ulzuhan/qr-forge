package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

func TestSenalesDeVistaPrevia(t *testing.T) {
	for _, caso := range []struct {
		ua              string
		usuario, cuenta bool
	}{
		{"Slackbot-LinkExpanding 1.0 (+https://example.invalid)", false, false},
		{"Mozilla/5.0 (compatible; Googlebot/2.1; +https://example.invalid)", false, false},
		{"Mozilla/5.0 (compatible; Googlebot-Image/1.0)", false, false},
		{"Mozilla/5.0 (compatible; Google-InspectionTool/1.0)", false, false},
		{"Mozilla/5.0 (compatible; Bingbot/1.0)", false, false},
		{"Mozilla/5.0 (compatible; BingPreview/1.0)", false, false},
		{"Mozilla/5.0 (compatible; Pinterestbot/1.0)", false, false},
		{"Mozilla/5.0 (compatible; Redditbot/1.0)", false, false},
		{"Mozilla/5.0 (compatible; SnapchatURLPreview/1.0)", false, false},
		{"Mozilla/5.0 (compatible; Signalbot/1.0)", false, false},
		{"Client/1.0,Redditbot/2.0", false, false},
		{"NotGooglebot/2.1", false, true}, {"Pinterest/1.0", false, true},
		{"Mozilla/5.0 (compatible; Applebot/0.1)", false, false},
		{"facebookexternalhit/1.1", false, false}, {"TwitterBot/1.0", false, false},
		{"Discordbot/2.0", false, false}, {"TelegramBot (like TwitterBot)", false, false},
		{"LinkedInBot/1.0", false, false}, {"Meta-ExternalFetcher/1.1", false, false},
		{"WhatsApp/2.0", false, false}, {"WhatsApp/2.0", true, true},
		{"Mozilla/5.0 (iPhone; like Mac OS X) Safari/601.1 WhatsApp/2.0", false, true},
		{"Mozilla/5.0 (Linux; Android 14) Chrome/137.0", false, true},
		{"NotSlackbot/1.0", false, true}, {"", false, true},
	} {
		req := httptest.NewRequest(http.MethodGet, "/r/prueba", nil)
		req.Header.Set("User-Agent", caso.ua)
		if caso.usuario {
			req.Header.Set("Sec-Fetch-User", "?1")
		}
		if got := cuentaVisita(req); got != caso.cuenta {
			t.Errorf("agente %q, usuario=%t, cuenta=%t", caso.ua, caso.usuario, got)
		}
	}
	for _, campo := range []string{"Purpose", "Sec-Purpose", "X-Purpose", "X-Moz"} {
		for _, valor := range []string{"PrEfEtCh;anonymous-client-ip", "other, preview", "prerender"} {
			req := httptest.NewRequest(http.MethodGet, "/r/prueba", nil)
			req.Header.Add(campo, "preconnect")
			req.Header.Add(campo, valor)
			if cuentaVisita(req) {
				t.Errorf("contó %s %q", campo, valor)
			}
		}
	}
}

func TestResumenAgenteSeguroEIdempotente(t *testing.T) {
	for _, caso := range []struct{ ua, etiqueta string }{
		{"Mozilla/5.0 (iPhone; secreto) Version/17.2 Safari/604.1", "iPhone · Safari"},
		{"Mozilla/5.0 (iPad) CriOS/119.0 Mobile Safari/604.1", "iPad · Chrome"},
		{"Mozilla/5.0 (Macintosh) Firefox/2.3", "Mac · Firefox"},
		{"Mozilla/5.0 (Linux; Android 14; modelo privado) Chrome/133.0 SamsungBrowser/20.1 Safari/537.36", "Android · Samsung Internet"},
		{"Mozilla/5.0 (Windows NT) Chrome/123.4 Safari/537 Edg/123", "Windows · Edge"},
		{"Mozilla/5.0 (X11; CrOS) Chrome/133.0", "ChromeOS · Chrome"},
		{"Mozilla/5.0 (Linux) Chrome/133.0 OPR/93.0", "Linux · Opera"},
		{"Mozilla/5.0 (compatible; Googlebot/2.1) Chrome/121.0", "Bot"},
		{"Chrome/133.0", "Chrome"}, {"Sistema sin identificar", ""}, {"", ""},
		{"Mac · datos privados", ""}, {strings.Repeat("a", 1025) + "Safari", ""},
	} {
		agente := resumenAgente(caso.ua)
		if caso.etiqueta == "" {
			if agente != nil {
				t.Errorf("etiqueta inesperada %q", *agente)
			}
			continue
		}
		if agente == nil || *agente != caso.etiqueta {
			t.Errorf("etiqueta para %q, se esperaba %q", caso.ua, caso.etiqueta)
			continue
		}
		if segunda := resumenAgente(*agente); segunda == nil || *segunda != *agente {
			t.Errorf("el resumen %q cambia al leerlo", *agente)
		}
	}
}

func TestUnaVisitaRealConservaSuTurno(t *testing.T) {
	almacen, s, user, id := banco(t)
	handler := s.Handler()
	instante := time.Date(2026, 12, 30, 23, 59, 59, 0, time.UTC)
	s.AhoraCon(func() time.Time { return instante })
	almacen.AhoraCon(func() time.Time { return instante.Add(2 * time.Second) })
	const ip = "192.0.2.8"
	visitar := func(metodo, origen, ua, purpose string) {
		req := httptest.NewRequest(metodo, "/r/"+id, nil)
		req.Header.Set("CF-Connecting-IP", origen)
		req.Header.Set("CF-IPCountry", "ES")
		req.Header.Set("Sec-Purpose", purpose)
		req.Header.Set("User-Agent", ua)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusFound || rec.Header().Get("Location") != "https://example.com" || !strings.Contains(rec.Header().Get("Cache-Control"), "no-store") || !strings.Contains(rec.Header().Get("X-Robots-Tag"), "noindex") || rec.Header().Get("Referrer-Policy") != "no-referrer" || rec.Body.Len() != 0 {
			t.Errorf("respuesta %d a %s, %v", rec.Code, metodo, rec.Header())
		}
	}
	for i := 0; i < 36; i++ {
		visitar(http.MethodHead, ip, "", "")
		visitar(http.MethodGet, ip, "", "prefetch")
		visitar(http.MethodGet, ip, "Slackbot-LinkExpanding 1.0", "")
	}
	if len(s.escaneos) != 0 || len(s.limitador.cubos) != 0 {
		t.Fatal("una comprobación pasiva consumió cuota o sumó una visita")
	}
	var wg sync.WaitGroup
	for i := 0; i < 64; i++ {
		wg.Go(func() { visitar(http.MethodGet, ip, "Android Chrome/105.9 (modelo privado)", "") })
	}
	wg.Wait()
	if len(s.escaneos) != 30 {
		t.Fatalf("se registraron %d visitas de la misma IP", len(s.escaneos))
	}
	visitar(http.MethodGet, "192.0.2.9", "Android Chrome/106.1", "")
	if len(s.escaneos) != 31 || len(s.limitador.cubos) != 2 || s.descartados.Load() != 0 {
		t.Fatal("otro origen comparte cuota")
	}
	for k := range s.limitador.cubos {
		if !strings.HasPrefix(k, "scan:") || strings.ContainsAny(k[len("scan:"):], ".:") {
			t.Fatal("el limitador conserva IP o slug en claro")
		}
	}
	if d := s.DrenarEscaneos(4 * time.Second); d.Escritos != 31 || d.Fallidos != 0 {
		t.Fatalf("drenaje %+v", d)
	}
	e, err := almacen.Estadisticas(t.Context(), id, user)
	if err != nil || e.Total != 31 || len(e.Daily) != 1 || e.Daily[0].Day != "2026-12-30" || e.CountryCount != 1 {
		t.Fatalf("histórico después de medianoche %+v %v", e, err)
	}
	for _, v := range e.Recent {
		if v.UserAgent == nil || *v.UserAgent != "Android · Chrome" || !v.ScannedAt.Equal(instante) {
			t.Fatal("agente o fecha de la visita incorrectos")
		}
	}
}

func TestElRegistroNoCambiaDeCuenta(t *testing.T) {
	a, s, user, id := banco(t)
	ctx := t.Context()
	rec := httptest.NewRecorder()
	s.Handler().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/r/"+id, nil))
	if rec.Code != 302 || len(s.escaneos) != 1 {
		t.Fatal("no se encoló la visita")
	}
	if err := a.BorrarQR(ctx, id, user, nil); err != nil {
		t.Fatal(err)
	}
	otro, err := a.UpsertUser(ctx, "otra-cuenta", "otra@example.invalid", nil)
	if err != nil {
		t.Fatal(err)
	}
	nuevo, err := a.CrearQR(ctx, store.NuevoQR{UserID: otro.ID, SlugPedido: id, Type: "dynamic", DestinationURL: puntero("https://nuevo.example/"), Title: "nuevo"}, 10)
	if err != nil || nuevo != id {
		t.Fatalf("reutilizar el slug %q %v", nuevo, err)
	}
	if d := s.DrenarEscaneos(time.Second); d.Fallidos != 1 || d.Escritos != 0 {
		t.Fatalf("drenaje %+v", d)
	}
	e, err := a.Estadisticas(ctx, nuevo, otro.ID)
	if err != nil || e.Total != 0 {
		t.Fatalf("una visita ajena pasó a la otra cuenta %v %v", e, err)
	}
}

func TestCaducidadExactaYColaLlena(t *testing.T) {
	a, s, user, id := banco(t)
	fin := time.Date(2027, 1, 1, 12, 15, 0, 0, time.UTC)
	if _, err := a.ActualizarQR(t.Context(), id, user, store.Cambios{ExpiresAt: puntero(&fin)}); err != nil {
		t.Fatal(err)
	}
	h := s.Handler()
	s.AhoraCon(func() time.Time { return fin })
	for _, metodo := range []string{"GET", "HEAD"} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(metodo, "/r/"+id+"?lang=de", nil))
		if rec.Code != 410 || rec.Header().Get("Location") != "" || rec.Header().Get("Content-Language") != "de" || len(s.escaneos) != 0 {
			t.Fatal("el código seguía activo al caducar")
		}
	}
	s.AhoraCon(func() time.Time { return fin.Add(-time.Second) })
	for len(s.escaneos) < cap(s.escaneos) {
		s.escaneos <- store.Visita{}
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/r/"+id, nil))
	if rec.Code != 302 || rec.Header().Get("Location") != "https://example.com" {
		t.Fatal("la analítica bloqueó el enlace")
	}
	if s.descartados.Load() != 1 {
		t.Fatal("no se detectó la saturación de la cola")
	}
	s.informarDescartados()
	if s.descartados.Load() != 0 {
		t.Fatal("el siguiente informe volvería a contar el mismo descarte")
	}
}
