package httpapi

import (
	"net/http"
	"regexp"
	"strconv"
	"time"

	"github.com/Ulzuhan/qr-forge/internal/store"
	"golang.org/x/text/unicode/norm"
)

var importAlias = regexp.MustCompile(`^[\p{L}0-9][\p{L}\p{M}0-9_-]{0,59}$`)
var importID = regexp.MustCompile(`^b-[a-f0-9]{32}$`)

func (s *Server) importStatic(w http.ResponseWriter, r *http.Request) {
	u := s.exigirUsuario(w, r)
	if u == nil || !s.exigirOrigen(w, r) {
		return
	}
	if r.Header.Get("X-QR-Owner") != u.ID {
		errorJSON(w, 403, "Account required")
		return
	}
	var in struct {
		Campaign string             `json:"campaign"`
		Single   bool               `json:"single"`
		Items    []store.ImportItem `json:"items"`
	}
	if !decodeLibrary(w, r, &in, maxJSON) {
		return
	}
	if len(in.Items) < 1 || len(in.Items) > 16 || (in.Single && len(in.Items) != 1) ||
		(in.Campaign != "" && !cleanLabel(in.Campaign, 200)) {
		errorJSON(w, 400, "Invalid import")
		return
	}
	seen := make(map[string]bool)
	for i, item := range in.Items {
		if !importID.MatchString(item.ID) || seen[item.ID] {
			errorJSON(w, 400, "Invalid import key")
			return
		}
		seen[item.ID] = true
		if !cleanLabel(item.Title, 100) || (!in.Single && !importAlias.MatchString(norm.NFKC.String(item.Title))) ||
			!tiposEstaticos[item.Kind] || len(item.Payload) > 1200 || validarEstatico(item.Kind, item.Payload) != "" {
			in.Items[i].Kind = ""
		}
	}
	var retry int
	bucket := "create:" + u.ID + ":" + ipCliente(r)
	limit := entero("QRFORGE_MAX_CREATES_PER_HOUR", 120, 10000)
	ctx, cancel := contextoBreve(r)
	defer cancel()
	results, err := s.almacen.ImportStatic(ctx, u.ID, in.Campaign, in.Items, entero("QRFORGE_MAX_QRS_PER_USER", 1000, 100000), func() bool {
		if retry > 0 {
			return false
		}
		result := s.limitador.permitir(bucket, limit, time.Hour)
		retry = result.Espera
		return result.Permitido
	})
	if err != nil {
		libraryFailure(w, err)
		return
	}
	if retry > 0 {
		w.Header().Set("Retry-After", strconv.Itoa(retry))
	}
	escribirJSON(w, 200, map[string]any{"results": results, "retryAfter": retry})
}
