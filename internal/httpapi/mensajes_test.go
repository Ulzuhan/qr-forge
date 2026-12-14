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
