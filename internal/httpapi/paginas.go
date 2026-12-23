package httpapi

import (
	"html/template"
	"net/http"
	"net/url"
	"os"
	"strings"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

// datos es todo lo que la plantilla necesita. Va escapado por contexto con
// html/template: ni una variable de entorno rara ni un título con comillas
// pueden salirse de su atributo.
type datos struct {
	Idioma   string
	Pagina   string
	Titulo   string
	Meta     metadatosQR
	Canonica string
	Imagen   string
	NoIndex  bool
	Nonce    string
	JS       string
	CSS      []string
	// Lo que el navegador necesita saber y no puede deducir: quién es, a dónde
	// apunta la cuenta, cuál es la URL impresa y qué QR se está mirando.
	Email       string
	CuentaURL   string
	SessionURL  string
	PublicURL   string
	LinkUpURL   string
	QrID        string
	ReportOwner string
	Footer      bool
	// Intención de LinkUp, ya validada por el servidor.
	IntentURL   string
	IntentTitle string
	IntentFrom  string
}

func (s *Server) documento(w http.ResponseWriter, r *http.Request, d datos) {
	sessionURL, sessionOrigin := s.sesionURL()
	politica, nonce := csp(sessionOrigin)
	if nonce == "" {
		http.Error(w, "no random available", http.StatusServiceUnavailable)
		return
	}
	h := w.Header()
	h.Set("Content-Security-Policy", politica)
	h.Set("Content-Type", "text/html; charset=utf-8")
	// El HTML es privado: enseña el correo de quien entra y sus códigos.
	h.Set("Cache-Control", "no-store")
	// Una ficha abierta antes de pasar por la portada también necesita un
	// idioma inicial. La preferencia guardada sigue en manos de la cabecera.
	d.Idioma = idiomaPeticion(r)
	d.Nonce = nonce
	d.JS, d.CSS = s.recursos.JS, s.recursos.CSS
	d.CuentaURL = cuentaURL()
	d.SessionURL = sessionURL
	d.PublicURL = s.publicURL
	if d.Email != "" && (d.Pagina == "new" || d.Pagina == "detail" || d.Pagina == "edit" || d.Pagina == "dashboard") {
		d.LinkUpURL = linkUpOrigin(s.publicURL)
	}
	d.Footer = strings.TrimSpace(os.Getenv("KAICORP_FOOTER_LINKS")) != ""
	d.Meta = metadatos[d.Idioma]
	h.Set("Content-Language", d.Idioma)
	h.Add("Vary", "Accept-Language")
	estado := http.StatusOK
	switch d.Pagina {
	case "workshop":
		d.Titulo = map[string]string{"en": "QR studio", "es": "Estudio QR", "fr": "Studio QR", "de": "QR-Studio"}[d.Idioma] + " — QR-Forge"
	case "analytics":
		d.Titulo = map[string]string{"en": "Analytics", "es": "Analítica", "fr": "Analyses", "de": "Analysen"}[d.Idioma] + " — QR-Forge"
	case "new":
		d.Titulo = d.Meta.Nuevo + " — QR-Forge"
	case "notfound":
		d.Titulo = d.Meta.Ausente + " — QR-Forge"
		estado = http.StatusNotFound
	case "dashboard":
		d.Titulo = d.Meta.Codigos + " — QR-Forge"
	case "landing":
		d.Titulo = d.Meta.Portada
	}
	if s.publicURL != "" && d.Canonica != "" {
		d.Imagen = s.publicURL + "/og.jpg"
	}
	w.WriteHeader(estado)
	if r.Method != http.MethodHead {
		_ = plantilla.Execute(w, d)
	}
}

func urlExternaValida(nombre string) (string, string) {
	crudo := strings.TrimSpace(os.Getenv(nombre))
	if crudo == "" {
		return "", ""
	}
	u, err := url.Parse(crudo)
	if err != nil || u.User != nil || u.Host == "" {
		return "", ""
	}
	loopback := u.Hostname() == "127.0.0.1" || u.Hostname() == "localhost" || u.Hostname() == "::1"
	if u.Scheme != "https" && !(loopback && u.Scheme == "http") {
		return "", ""
	}
	return u.String(), u.Scheme + "://" + u.Host
}

// Only the operator can enable return links. Never derive an administration
// origin from an inbound URL, from=linkup or the HTTP Host header.
func linkUpOrigin(publicURL string) string {
	if _, configured := os.LookupEnv("QRFORGE_LINKUP_URL"); !configured {
		if strings.TrimSuffix(publicURL, "/") == "https://qr.kaicorplabs.com" {
			return "https://link.kaicorplabs.com"
		}
		return ""
	}
	full, origin := urlExternaValida("QRFORGE_LINKUP_URL")
	if origin == "" || (full != origin && full != origin+"/") || strings.ContainsAny(os.Getenv("QRFORGE_LINKUP_URL"), "?#\\") {
		return ""
	}
	u, err := url.Parse(origin)
	if err != nil || u.Hostname() == "" {
		return ""
	}
	return origin
}

// cuentaURL es la página de la cuenta EN EL PROVEEDOR: correo, contraseña,
// segundo factor, sesiones. Nada de eso lo lleva esta aplicación. Sin la
// variable, el menú no enlaza a ninguna parte.
func cuentaURL() string {
	full, _ := urlExternaValida("QRFORGE_ACCOUNT_URL")
	return full
}

func (s *Server) sesionURL() (string, string) {
	if s.oidc == nil {
		return "", ""
	}
	return urlExternaValida("QRFORGE_ACCOUNT_SESSION_URL")
}

// aLogin manda a entrar conservando a dónde iba, incluida la query: es lo que
// permite que un enlace de LinkUp con `?url=…` sobreviva al login.
func aLogin(w http.ResponseWriter, r *http.Request) {
	destino := r.URL.Path
	if r.URL.RawQuery != "" {
		destino += "?" + r.URL.RawQuery
	}
	http.Redirect(w, r, "/api/auth/login?next="+url.QueryEscape(destino), http.StatusFound)
}

func (s *Server) portada(w http.ResponseWriter, r *http.Request) {
	u := s.usuario(r)
	if r.URL.Query().Get("sso") == "1" {
		if u != nil {
			http.Redirect(w, r, "/", http.StatusFound)
			return
		}
		if s.oidc != nil {
			http.Redirect(w, r, "/api/auth/login", http.StatusFound)
			return
		}
	}
	pantalla, correo, owner := "landing", "", ""
	if u != nil {
		pantalla, correo, owner = "dashboard", u.Email, u.ID
	}
	s.documento(w, r, datos{Pagina: pantalla, Email: correo, ReportOwner: owner, Canonica: s.canonica("/"), NoIndex: u != nil})
}

func (s *Server) paginaNueva(w http.ResponseWriter, r *http.Request) {
	u := s.usuario(r)
	if u == nil {
		aLogin(w, r)
		return
	}
	d := datos{Pagina: "new", ReportOwner: u.ID, Email: u.Email, NoIndex: true}
	// La intención la valida el servidor. Una inválida se ignora en silencio:
	// es un enlace que llega de fuera, no una petición de quien entra.
	if intent := parseIntencion(r.URL.Query()); intent != nil {
		d.IntentURL, d.IntentTitle, d.IntentFrom = intent.URL, intent.Title, intent.From
	}
	s.documento(w, r, d)
}

func (s *Server) paginaDetalle(w http.ResponseWriter, r *http.Request) {
	s.paginaDeQR(w, r, "detail")
}

func (s *Server) paginaEditar(w http.ResponseWriter, r *http.Request) {
	s.paginaDeQR(w, r, "edit")
}

func (s *Server) paginaDeQR(w http.ResponseWriter, r *http.Request, pantalla string) {
	u := s.usuario(r)
	if u == nil {
		aLogin(w, r)
		return
	}
	id := r.PathValue("id")
	ctx, cancel := contextoBreve(r)
	defer cancel()
	qr, err := s.almacen.QRDelDueno(ctx, id, u.ID)
	if err != nil {
		// Un QR ajeno y uno inexistente son la misma pantalla: quien pregunta no
		// debe poder distinguirlos.
		s.noEncontrado(w, r, u.Email)
		return
	}
	s.documento(w, r, datos{Pagina: pantalla, Email: u.Email, QrID: qr.ID, NoIndex: true,
		Titulo: qr.Title + " — QR-Forge"})
}

func (s *Server) noEncontrado(w http.ResponseWriter, r *http.Request, correo string) {
	s.documento(w, r, datos{Pagina: "notfound", Email: correo, NoIndex: true})
}

func (s *Server) errorHTML(w http.ResponseWriter, r *http.Request, estado int, textos mensajeError) {
	idioma := idiomaPeticion(r)
	w.Header().Set("Content-Language", idioma)
	w.Header().Add("Vary", "Accept-Language")
	h := w.Header()
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'")
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	w.WriteHeader(estado)
	if r.Method == http.MethodHead {
		return
	}
	_ = errorPlantilla.Execute(w, struct {
		Estado int
		Idioma string
		Volver string
		textoError
	}{Estado: estado, Idioma: idioma, Volver: volver[idioma], textoError: textos[idioma]})
}

func (s *Server) canonica(ruta string) string {
	if s.publicURL == "" {
		return ""
	}
	return s.publicURL + ruta
}

type intencion struct{ URL, Title, From string }

// parseIntencion valida el enlace de integración. Sin URL válida no hay
// intención: el formulario se abre vacío, como si nadie hubiera pasado nada.
func parseIntencion(q url.Values) *intencion {
	crudo := q.Get("url")
	if crudo == "" || len(crudo) > 2000 || !urlDestinoValida(crudo) {
		return nil
	}
	i := &intencion{URL: crudo}
	if t := strings.TrimSpace(q.Get("title")); t != "" {
		if len([]rune(t)) > 100 {
			t = string([]rune(t)[:100])
		}
		i.Title = t
	}
	if q.Get("from") == "linkup" {
		i.From = "linkup"
	}
	return i
}

var plantilla = template.Must(template.New("doc").Parse(
	`<!doctype html><html lang="{{.Idioma}}" class="h-full antialiased" data-kc-host="qr-forge"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<script nonce="{{.Nonce}}">(function(){try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){var m=document.querySelector('meta[name="color-scheme"]');if(m)m.content=s;}}catch(_){}})();</script>
<title>{{.Titulo}}</title>
<meta name="description" content="{{.Meta.Descripcion}}">
{{if .NoIndex}}<meta name="robots" content="noindex, nofollow">{{end}}
{{if .Canonica}}<link rel="canonical" href="{{.Canonica}}">
<meta property="og:url" content="{{.Canonica}}">{{end}}
<meta property="og:title" content="{{.Meta.Portada}}">
<meta property="og:description" content="{{.Meta.Descripcion}}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="QR-Forge">
<meta property="og:locale" content="{{.Meta.Locale}}">
{{if .Imagen}}<meta property="og:image" content="{{.Imagen}}">
<meta property="og:image:width" content="760">
<meta property="og:image:height" content="475">
<meta property="og:image:alt" content="{{.Meta.Imagen}}">
{{end}}<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/kaicorp-mark.png">
{{range .CSS}}<link rel="stylesheet" href="{{.}}">
{{end}}</head>
<body class="min-h-full flex flex-col">
<div id="app" data-page="{{.Pagina}}"{{if .ReportOwner}} data-report-owner="{{.ReportOwner}}"{{end}}{{if .Email}} data-email="{{.Email}}"{{end}}{{if .QrID}} data-qr-id="{{.QrID}}"{{end}}{{if .CuentaURL}} data-account-url="{{.CuentaURL}}"{{end}}{{if .SessionURL}} data-session-url="{{.SessionURL}}"{{end}}{{if .PublicURL}} data-public-url="{{.PublicURL}}"{{end}}{{if .Footer}} data-footer-links="on"{{end}}{{if .LinkUpURL}} data-linkup-url="{{.LinkUpURL}}"{{end}}{{if .IntentURL}} data-intent-url="{{.IntentURL}}"{{end}}{{if .IntentTitle}} data-intent-title="{{.IntentTitle}}"{{end}}{{if .IntentFrom}} data-intent-from="{{.IntentFrom}}"{{end}}></div>
{{if .JS}}<script type="module" nonce="{{.Nonce}}" src="{{.JS}}"></script>{{end}}
</body></html>
`))

var errorPlantilla = template.Must(template.New("error").Parse(`<!doctype html><html lang="{{.Idioma}}"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>{{.Estado}} — {{.Titulo}} — QR-Forge</title>
<link rel="icon" href="/kaicorp-mark.png">
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    min-height: 100svh; display: grid; place-items: center; padding: 24px;
    background: #090d14; color: #ebedf2;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  main {
    width: 100%; max-width: 480px; border: 1px solid rgba(255,255,255,0.1);
    background: #131a24; border-radius: 16px; padding: 28px;
  }
  .brand { font-size: 13px; color: #9aa3b2; margin-bottom: 12px; }
  .code { font-size: 12px; font-weight: 600; letter-spacing: 0.1em; color: #ff8964; margin-bottom: 8px; }
  h1 { font-size: 24px; line-height: 1.2; margin-bottom: 10px; }
  p { font-size: 14px; line-height: 1.6; color: #b7c0cf; margin-bottom: 20px; }
  a {
    display: inline-flex; align-items: center; padding: 10px 16px;
    border-radius: 10px; background: #ebedf2; color: #090d14;
    font-size: 14px; font-weight: 600; text-decoration: none;
  }
  a:hover { opacity: 0.92; }
  @media (prefers-color-scheme: light) {
    body { background: #f8fafc; color: #0f172a; }
    main { background: #ffffff; border-color: #e2e8f0; }
    .brand { color: #64748b; }
    .code { color: #a2320c; }
    p { color: #475569; }
    a { background: #0f172a; color: #ffffff; }
  }
</style>
</head><body>
<main>
  <p class="brand">QR-Forge · KaiCorp Labs</p>
  <p class="code">HTTP {{.Estado}}</p>
  <h1>{{.Titulo}}</h1>
  <p>{{.Mensaje}}</p>
  <a href="/?lang={{.Idioma}}">{{.Volver}}</a>
</main>
</body></html>
`))

// paginas resuelve `/`, `/{id}` y `/{id}/edit` partiendo la ruta a mano.
//
// Va así y no con comodines del enrutador porque `/{id}/edit` colisiona con
// `/assets/` y con `/r/{slug}`: «/assets/edit» y «/r/edit» encajan en los dos
// patrones, ninguno es más específico, y Go se niega a registrarlos. Las URL
// impresas no se tocan; sólo cambia quién las resuelve.
func (s *Server) paginas(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path == "/api" || strings.HasPrefix(r.URL.Path, "/api/") {
		errorJSON(w, http.StatusNotFound, "Not found")
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, http.StatusText(http.StatusMethodNotAllowed), http.StatusMethodNotAllowed)
		return
	}
	ruta := strings.Trim(r.URL.Path, "/")
	if ruta == "" {
		s.portada(w, r)
		return
	}
	// The two-segment path leaves every existing QR slug available.
	if ruta == "reports/scans" || ruta == "studio/codes" {
		u := s.usuario(r)
		if u == nil {
			aLogin(w, r)
			return
		}
		page := "analytics"
		if ruta == "studio/codes" {
			page = "workshop"
		}
		s.documento(w, r, datos{Pagina: page, ReportOwner: u.ID, Email: u.Email, NoIndex: true})
		return
	}
	partes := strings.Split(ruta, "/")
	if partes[0] == "new" && len(partes) == 1 {
		s.paginaNueva(w, r)
		return
	}
	// Un id tiene la forma de un slug; cualquier otra cosa no es una página.
	if !reSlug.MatchString(partes[0]) {
		s.noEncontrado(w, r, correoDe(s.usuario(r)))
		return
	}
	r.SetPathValue("id", partes[0])
	switch {
	case len(partes) == 1:
		s.paginaDetalle(w, r)
	case len(partes) == 2 && partes[1] == "edit":
		s.paginaEditar(w, r)
	case len(partes) == 2 && partes[1] == "design":
		s.paginaDeQR(w, r, "design")
	default:
		s.noEncontrado(w, r, correoDe(s.usuario(r)))
	}
}

func correoDe(u *store.User) string {
	if u == nil {
		return ""
	}
	return u.Email
}
