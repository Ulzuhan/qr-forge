package httpapi

import (
	"hash/maphash"
	"net"
	"net/http"
	"net/netip"
	"regexp"
	"strconv"
	"strings"
)

// Una clave efímera por proceso evita retener el texto de la IP en el mapa
// de escaneos. La clave solo sirve para el límite de ese código en memoria.
var semillaEscaneo = maphash.MakeSeed()

func claveEscaneo(slug string, r *http.Request) string {
	var h maphash.Hash
	h.SetSeed(semillaEscaneo)
	h.WriteString(slug)
	h.WriteByte(0)
	fuente := ipCliente(r)
	if fuente == "direct" {
		// Las instalaciones directas no siempre tienen un proxy delante.
		if ip, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
			fuente = ip
		}
	}
	if addr, err := netip.ParseAddr(fuente); err == nil {
		fuente = addr.Unmap().String()
	}
	h.WriteString(fuente)
	return "scan:" + strconv.FormatUint(h.Sum64(), 16)
}

// Las señales explícitas de precarga y de vista previa afectan solo a la
// medición. Un GET sin señales conserva el comportamiento de una visita.
func cuentaVisita(r *http.Request) bool {
	if r.Method != http.MethodGet {
		return false
	}
	for _, nombre := range []string{"Sec-Purpose", "Purpose", "X-Purpose", "X-Moz"} {
		for _, v := range r.Header.Values(nombre) {
			for palabra := range strings.FieldsFuncSeq(v, separador) {
				switch strings.ToLower(palabra) {
				case "prefetch", "prerender", "preview":
					return false
				}
			}
		}
	}
	ua := agenteBreve(r.UserAgent())
	// El navegador integrado puede incluir WhatsApp al final de una cadena
	// Mozilla. Una navegación del usuario debe seguir contando.
	if ua == "whatsapp" || strings.HasPrefix(ua, "whatsapp/") {
		return r.Header.Get("Sec-Fetch-User") == "?1"
	}
	for palabra := range strings.FieldsFuncSeq(ua, separador) {
		producto, _, _ := strings.Cut(palabra, "/")
		switch producto {
		case "slackbot", "slackbot-linkexpanding", "slack-imgproxy", "discordbot", "telegrambot",
			"twitterbot", "facebookexternalhit", "facebot", "linkedinbot", "skypeuripreview",
			"microsoftpreview", "teamsbot", "meta-externalagent", "meta-externalfetcher",
			"applebot", "googlebot", "googlebot-image", "google-inspectiontool", "bingbot",
			"bingpreview", "pinterestbot", "redditbot", "snapchaturlpreview", "signalbot":
			return false
		}
	}
	return true
}

// Acotar el trabajo antes de convertir a minúsculas. El texto no se
// conserva ni se incorpora a la visita encolada.
func agenteBreve(v string) string {
	return strings.ToLower(strings.TrimSpace(v[:min(len(v), 1024)]))
}

func separador(r rune) bool {
	switch r {
	case ' ', '\t', ',', ';', '(', ')':
		return true
	}
	return false
}

const equipos = `(iPhone|iPad|Android|Windows|Mac|ChromeOS|Linux)`
const navegadores = `(Edge|Opera|Samsung Internet|Firefox|Chrome|Safari)`

var etiquetaAgente = regexp.MustCompile(`^(` + equipos + `( · ` + navegadores + `)?|` + navegadores + `|Bot)$`)

// Resúmenes estables para filas antiguas y nuevas. Solo salen etiquetas de
// estas listas, sin versiones, modelos concretos ni texto libre del cliente.
func resumenAgente(ua string) *string {
	if ua == "" {
		return nil
	}
	lower := agenteBreve(ua)
	// Los registros ya resumidos son idempotentes. Solo se aceptan las
	// combinaciones cerradas, nunca un sufijo de texto del cliente.
	if etiquetaAgente.MatchString(ua) {
		return &ua
	}
	for _, marca := range []string{"bot", "crawl", "spider", "slurp", "curl/", "wget/", "python-requests", "httpclient", "facebookexternalhit"} {
		if strings.Contains(lower, marca) {
			tipo := "Bot"
			return &tipo
		}
	}
	var equipo, navegador string
	switch {
	case strings.Contains(lower, "iphone"):
		equipo = "iPhone"
	case strings.Contains(lower, "ipad"):
		equipo = "iPad"
	case strings.Contains(lower, "android"):
		equipo = "Android"
	case strings.Contains(lower, "windows"):
		equipo = "Windows"
	case strings.Contains(lower, "macintosh"), strings.Contains(lower, "mac os x"):
		equipo = "Mac"
	case strings.Contains(lower, "cros"):
		equipo = "ChromeOS"
	case strings.Contains(lower, "linux"):
		equipo = "Linux"
	}
	switch {
	case strings.Contains(lower, "edg/"), strings.Contains(lower, "edga/"), strings.Contains(lower, "edgios/"):
		navegador = "Edge"
	case strings.Contains(lower, "opr/"), strings.Contains(lower, "opera"):
		navegador = "Opera"
	case strings.Contains(lower, "samsungbrowser"), strings.Contains(lower, "samsung internet"):
		navegador = "Samsung Internet"
	case strings.Contains(lower, "firefox"), strings.Contains(lower, "fxios"):
		navegador = "Firefox"
	case strings.Contains(lower, "crios"), strings.Contains(lower, "chrome/"):
		navegador = "Chrome"
	case strings.Contains(lower, "safari"):
		navegador = "Safari"
	}
	if equipo == "" && navegador == "" {
		return nil
	}
	label := equipo
	if equipo == "" {
		label = navegador
	} else if navegador != "" {
		label += " · " + navegador
	}
	return &label
}
