package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestErroresImpresos(t *testing.T) {
	for _, tc := range []struct{ query, accept, lang string }{
		{"", "", "en"}, {"", "pt,fr-CA;q=0.4,es-ES;q=0.9", "es"}, {"?lang=de", "es", "de"}, {"?lang=xx", "de;q=0, fr", "fr"},
	} {
		for _, msg := range []mensajeError{pausado, caducado, sinRedireccion, noEncontrado, falloTemporal, falloPagina} {
			r := httptest.NewRequest(http.MethodGet, "/r/cartel"+tc.query, nil)
			r.Header.Set("Accept-Language", tc.accept)
			rec := httptest.NewRecorder()
			new(Server).errorHTML(rec, r, http.StatusGone, msg)
			body := rec.Body.String()
			if rec.Code != 410 || rec.Header().Get("Cache-Control") != "no-store" || rec.Header().Get("Content-Language") != tc.lang || !strings.Contains(body, `lang="`+tc.lang+`"`) || msg[tc.lang].Titulo == "" || !strings.Contains(body, msg[tc.lang].Titulo) || !strings.Contains(body, volver[tc.lang]) || strings.Contains(body, "<script") {
				t.Fatalf("invalid printed error in %s: %s", tc.lang, body)
			}
		}
	}
}

func TestMetadatosDeInicioFichaYErrores(t *testing.T) {
	_, s, _, _ := banco(t)
	for _, lang := range []string{"en", "es", "de", "fr"} {
		catalogo := metadatos[lang]
		for _, page := range []string{"landing", "new", "dashboard", "detail", "notfound"} {
			r := httptest.NewRequest("GET", "/?lang="+lang, nil)
			r.Header.Set("Accept-Language", "pt,en;q=0.2")
			rec := httptest.NewRecorder()
			d := datos{Pagina: page, Titulo: "Código de uso privado", NoIndex: page != "landing"}
			s.documento(rec, r, d)
			body := rec.Body.String()
			want := http.StatusOK
			if page == "notfound" {
				want = http.StatusNotFound
			}
			if rec.Code != want || rec.Header().Get("Content-Language") != lang || rec.Header().Get("Cache-Control") != "no-store" {
				t.Fatalf("idioma o estado en %s/%s: %d", lang, page, rec.Code)
			}
			for _, part := range []string{`<html lang="` + lang + `"`, `<meta property="og:locale" content="` + catalogo.Locale + `">`,
				`<meta property="og:title" content="` + catalogo.Portada + `">`, catalogo.Descripcion} {
				if part == "" || !strings.Contains(body, part) {
					t.Errorf("falta %q en %s/%s", part, lang, page)
				}
			}
			if page != "landing" && !strings.Contains(body, `name="robots" content="noindex, nofollow"`) {
				t.Errorf("indexable %s/%s", lang, page)
			}
		}
	}
}
