package httpapi

import (
	"net/http"
	"strconv"
	"strings"
)

// Las páginas de error de un QR impreso funcionan sin sesión ni JavaScript.
// El idioma sólo se consulta en un error, nunca interviene en la redirección.
type textoError struct{ Titulo, Mensaje string }
type mensajeError map[string]textoError

var volver = map[string]string{
	"en": "Back to QR-Forge", "es": "Volver a QR-Forge", "fr": "Retour à QR-Forge", "de": "Zurück zu QR-Forge",
}

var noEncontrado = mensajeError{
	"en": {"QR code not found", "This short QR link does not exist or may have been removed."},
	"es": {"Código QR no encontrado", "Este enlace no existe o se ha eliminado."},
	"fr": {"QR code introuvable", "Ce lien n’existe pas ou a été supprimé."},
	"de": {"QR-Code nicht gefunden", "Dieser Link existiert nicht oder wurde entfernt."},
}
var sinRedireccion = mensajeError{
	"en": {"Not a redirect code", "This QR code does not carry a redirect link."},
	"es": {"QR estático", "Este código no contiene un enlace de redirección."},
	"fr": {"QR code statique", "Ce code ne contient pas de lien de redirection."},
	"de": {"Statischer QR-Code", "Dieser Code enthält keine Weiterleitung."},
}
var pausado = mensajeError{
	"en": {"QR code paused", "This QR code has been disabled by its owner."},
	"es": {"Código QR en pausa", "Su propietario ha pausado la redirección."},
	"fr": {"QR code en pause", "Son propriétaire a suspendu la redirection."},
	"de": {"QR-Code pausiert", "Der Inhaber hat die Weiterleitung pausiert."},
}
var caducado = mensajeError{
	"en": {"QR code expired", "This QR code has reached its expiration date."},
	"es": {"Código QR caducado", "Este código ha alcanzado su fecha de caducidad."},
	"fr": {"QR code expiré", "Ce code a atteint sa date d’expiration."},
	"de": {"QR-Code abgelaufen", "Das Ablaufdatum dieses Codes ist erreicht."},
}
var falloTemporal = mensajeError{
	"en": {"Something went wrong", "We could not resolve this QR code right now. Try again in a moment."},
	"es": {"No se pudo abrir el código", "Vuelve a intentarlo en unos instantes."},
	"fr": {"Impossible d’ouvrir ce code", "Réessayez dans quelques instants."},
	"de": {"Code nicht verfügbar", "Versuche es gleich noch einmal."},
}
var falloPagina = mensajeError{
	"en": {"Something went wrong", "We hit an unexpected problem loading this page. Try reloading in a moment."},
	"es": {"No se pudo cargar la página", "Vuelve a intentarlo en unos instantes."},
	"fr": {"Chargement de la page impossible", "Réessayez dans quelques instants."},
	"de": {"Seite nicht verfügbar", "Versuche es gleich noch einmal."},
}

func idiomaError(r *http.Request) string {
	if lang := r.URL.Query().Get("lang"); volver[lang] != "" {
		return lang
	}
	best, weight := "en", 0.0
	for _, entry := range strings.Split(r.Header.Get("Accept-Language"), ",") {
		tag, param, hasParam := strings.Cut(strings.TrimSpace(entry), ";")
		lang, _, _ := strings.Cut(strings.ToLower(strings.TrimSpace(tag)), "-")
		if volver[lang] == "" {
			continue
		}
		q := 1.0
		if hasParam {
			value, ok := strings.CutPrefix(strings.TrimSpace(param), "q=")
			if !ok {
				continue
			}
			var err error
			q, err = strconv.ParseFloat(value, 64)
			if err != nil || q > 1 {
				continue
			}
		}
		if q > weight {
			best, weight = lang, q
		}
	}
	return best
}
