package httpapi

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image/png"
	"io"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

type artwork struct {
	Version    int    `json:"version"`
	Preset     int    `json:"preset"`
	A          string `json:"a"`
	B          string `json:"b"`
	Background string `json:"bg"`
	Gradient   bool   `json:"gradient"`
	Dots       string `json:"dots"`
	Corners    string `json:"corners"`
	Frame      string `json:"frame"`
	Caption    string `json:"cta"`
	Logo       string `json:"logo"`
	Area       int    `json:"area"`
	Image      string `json:"image"`
}

var hexColor = regexp.MustCompile(`^#[a-fA-F0-9]{6}$`)

const pngPrefix = "data:image/png;base64,"

func (a *artwork) valid() bool {
	shapes := []string{"soft", "square", "round"}
	if a.Version != 1 || a.Preset < 0 || a.Preset > 4 || !hexColor.MatchString(a.A) || !hexColor.MatchString(a.B) || !hexColor.MatchString(a.Background) ||
		!slices.Contains(shapes, a.Dots) || !slices.Contains(shapes, a.Corners) ||
		!slices.Contains([]string{"band", "outline", "none"}, a.Frame) ||
		!slices.Contains([]string{"none", "image", "brand"}, a.Logo) ||
		a.Area < 10 || a.Area > 20 || utf8.RuneCountInString(a.Caption) > 24 || strings.IndexFunc(a.Caption, unicode.IsControl) != -1 {
		return false
	}
	if a.Logo != "image" {
		return a.Image == ""
	}
	raw, ok := strings.CutPrefix(a.Image, pngPrefix)
	if !ok || len(raw) > 160000 {
		return false
	}
	buf, err := base64.StdEncoding.Strict().DecodeString(raw)
	if err != nil {
		return false
	}
	cfg, err := png.DecodeConfig(bytes.NewReader(buf))
	if err != nil || cfg.Width > 160 || cfg.Height > 160 {
		return false
	}
	img, err := png.Decode(bytes.NewReader(buf))
	if err != nil {
		return false
	}
	var clean bytes.Buffer
	if png.Encode(&clean, img) != nil {
		return false
	}
	a.Image = pngPrefix + base64.StdEncoding.EncodeToString(clean.Bytes())
	return true
}

func designTag(d store.Design) string {
	m := camposQR(d.QR)
	m["style"] = d.Style
	return revisionQR(m)
}

func (s *Server) design(w http.ResponseWriter, r *http.Request) {
	u := s.exigirUsuario(w, r)
	if u == nil {
		return
	}
	id := r.PathValue("id")
	var d store.Design
	var err error
	if r.Method == http.MethodPut {
		if !s.exigirOrigen(w, r) {
			return
		}
		match := r.Header.Get("If-Match")
		if match == "" {
			errorJSON(w, 428, "Design revision required")
			return
		}
		body, readErr := io.ReadAll(http.MaxBytesReader(w, r.Body, 196608))
		if readErr != nil {
			errorJSON(w, 413, "Request body too large")
			return
		}
		var input struct {
			Style *artwork `json:"style"`
			Reset bool     `json:"reset"`
		}
		dec := json.NewDecoder(bytes.NewReader(body))
		dec.DisallowUnknownFields()
		if dec.Decode(&input) != nil || dec.Decode(new(any)) != io.EOF || input.Reset == (input.Style != nil) || (!input.Reset && !input.Style.valid()) {
			errorJSON(w, 400, "Invalid design")
			return
		}
		style := ""
		if !input.Reset {
			b, _ := json.Marshal(input.Style)
			style = string(b)
		}
		ctx, cancel := contextoBreve(r)
		defer cancel()
		d, err = s.almacen.SaveDesign(ctx, id, u.ID, style, func(current store.Design) bool { return match == strconv.Quote(designTag(current)) })
	} else {
		ctx, cancel := contextoBreve(r)
		defer cancel()
		d, err = s.almacen.ReadDesign(ctx, id, u.ID)
	}
	if errors.Is(err, store.ErrModificado) {
		errorJSON(w, 412, "QR modified")
		return
	}
	if err != nil {
		s.noEncontradoJSON(w, err)
		return
	}
	tag := designTag(d)
	w.Header().Set("ETag", strconv.Quote(tag))
	w.Header().Set("Cache-Control", "private, no-store")
	var style *artwork
	if d.Style != "" {
		if json.Unmarshal([]byte(d.Style), &style) != nil || style == nil || !style.valid() {
			errorJSON(w, 500, "Invalid stored design")
			return
		}
	}
	escribirJSON(w, 200, map[string]any{"qr": qrJSON(d.QR), "style": style, "revision": tag})
}
