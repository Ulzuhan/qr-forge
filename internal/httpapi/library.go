package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

var libraryTag = regexp.MustCompile("^[a-f0-9]{64}$")
var folderTag = regexp.MustCompile("^[a-f0-9]{32}$")

func decodeLibrary(w http.ResponseWriter, r *http.Request, dst any, limit int64) bool {
	typ, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || typ != "application/json" {
		errorJSON(w, 400, "Expected JSON")
		return false
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, limit))
	if err != nil {
		errorJSON(w, 413, "Request body too large")
		return false
	}
	if !strictObject(raw, dst) {
		errorJSON(w, 400, "Invalid library request")
		return false
	}
	return true
}
func strictObject(raw []byte, dst any) bool {
	raw = bytes.TrimSpace(raw)
	if len(raw) == 0 || raw[0] != '{' || !utf8.Valid(raw) {
		return false
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	return decoder.Decode(dst) == nil && decoder.Decode(new(any)) == io.EOF
}
func objectValue(v any, dst any) bool {
	b, err := json.Marshal(v)
	return err == nil && strictObject(b, dst)
}
func cleanLabel(value string, limit int) bool {
	return value != "" && value == strings.TrimSpace(value) && utf8.RuneCountInString(value) <= limit && strings.IndexFunc(value, unicode.IsControl) < 0
}
func normalTags(tags []string) bool {
	if len(tags) > 12 {
		return false
	}
	for i, v := range tags {
		if !cleanLabel(v, 24) || strings.ContainsAny(v, ",;") || strings.HasPrefix(v, "#") {
			return false
		}
		for _, x := range tags[:i] {
			if strings.EqualFold(x, v) {
				return false
			}
		}
	}
	return true
}
func organizationField(body map[string]any, edit bool) (*store.Organization, bool) {
	v, ok := body["library"]
	if !ok {
		return nil, true
	}
	var o struct {
		FolderID *string  `json:"folderId"`
		Tags     []string `json:"tags"`
		Revision string   `json:"revision"`
	}
	if !objectValue(v, &o) || o.FolderID == nil || o.Tags == nil || !normalTags(o.Tags) || *o.FolderID != "" && !reSlug.MatchString(*o.FolderID) ||
		(edit && !libraryTag.MatchString(o.Revision)) || (!edit && o.Revision != "") {
		return nil, false
	}
	return &store.Organization{FolderID: *o.FolderID, Tags: o.Tags, Revision: o.Revision}, true
}
func validRef(ref store.Reference) bool {
	return reSlug.MatchString(ref.ID) && libraryTag.MatchString(ref.Revision)
}

func (s *Server) library(w http.ResponseWriter, r *http.Request) {
	u := s.exigirUsuario(w, r)
	if u == nil {
		return
	}
	ctx, cancel := contextoBreve(r)
	defer cancel()
	lib, err := s.almacen.ReadLibrary(ctx, u.ID)
	if err != nil {
		libraryFailure(w, err)
		return
	}
	codes := make([]map[string]any, 0, len(lib.Codes))
	for _, q := range lib.Codes {
		row := qrJSON(q.QR)
		row["scanCount"] = q.ScanCount
		row["hasDesign"] = q.HasDesign
		row["library"] = lib.Entries[q.ID]
		codes = append(codes, row)
	}
	escribirJSON(w, 200, map[string]any{"qrs": codes, "folders": lib.Folders, "owner": u.ID})
}
func libraryFailure(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, store.ErrNoEncontrado), errors.Is(err, store.ErrFolderMissing):
		errorJSON(w, 404, "Not available")
	case errors.Is(err, store.ErrModificado):
		errorJSON(w, 412, "QR changed")
	case errors.Is(err, store.ErrFolderExists):
		errorJSON(w, 409, "Folder already exists")
	case errors.Is(err, store.ErrFolderLimit):
		errorJSON(w, 507, "Folder limit")
	case errors.Is(err, store.ErrLibraryValue):
		errorJSON(w, 400, "Invalid library request")
	default:
		errorJSON(w, 500, "Library unavailable")
	}
}

func (s *Server) folder(w http.ResponseWriter, r *http.Request) {
	u := s.exigirUsuario(w, r)
	if u == nil || !s.exigirOrigen(w, r) {
		return
	}
	var f store.Folder
	remove := r.Method == "DELETE"
	if !remove {
		var fields struct {
			Label string `json:"label"`
			Color string `json:"color"`
		}
		if !decodeLibrary(w, r, &fields, 2048) {
			return
		}
		f.Label = strings.TrimSpace(fields.Label)
		f.Color = fields.Color
		if !cleanLabel(f.Label, 40) || !hexColor.MatchString(f.Color) {
			errorJSON(w, 400, "Invalid folder")
			return
		}
	}
	status := 200
	if r.Method == "POST" {
		status = 201
	} else {
		f.ID = r.PathValue("id")
		if !reSlug.MatchString(f.ID) {
			libraryFailure(w, store.ErrNoEncontrado)
			return
		}
		tag, err := strconv.Unquote(r.Header.Get("If-Match"))
		if err != nil || !folderTag.MatchString(tag) {
			errorJSON(w, 428, "Folder revision required")
			return
		}
		f.Revision = tag
	}
	ctx, cancel := contextoBreve(r)
	defer cancel()
	saved, err := s.almacen.SaveFolder(ctx, u.ID, f, remove)
	if err != nil {
		libraryFailure(w, err)
		return
	}
	if remove {
		escribirJSON(w, 200, map[string]bool{"ok": true})
		return
	}
	w.Header().Set("ETag", strconv.Quote(saved.Revision))
	escribirJSON(w, status, saved)
}

func validBatch(b store.Batch) bool {
	if len(b.Items) == 0 || len(b.Items) > 1000 || !slices.Contains([]string{"move", "tag", "assign", "pause", "resume", "star", "unstar", "download", "assets"}, b.Op) {
		return false
	}
	if b.Op == "assets" && (len(b.Items) > 24 || b.Apply) || b.Op == "download" && b.Apply {
		return false
	}
	if b.Op == "tag" {
		if len(b.Tags) == 0 || !normalTags(b.Tags) {
			return false
		}
	} else if b.Tags != nil {
		return false
	}
	if b.Value != "" {
		switch b.Op {
		case "move":
			if !reSlug.MatchString(b.Value) {
				return false
			}
		case "assign":
			if !cleanLabel(b.Value, 200) {
				return false
			}
		default:
			return false
		}
	}
	seen := make(map[string]bool, len(b.Items))
	for _, ref := range b.Items {
		if !validRef(ref) || seen[ref.ID] {
			return false
		}
		seen[ref.ID] = true
	}
	return true
}
func (s *Server) batch(w http.ResponseWriter, r *http.Request) {
	user := s.exigirUsuario(w, r)
	if user == nil || !s.exigirOrigen(w, r) {
		return
	}
	// Clearing a folder or campaign requires an explicit empty string.
	var wire struct {
		Items []store.Reference `json:"items"`
		Op    string            `json:"op"`
		Value *string           `json:"value"`
		Tags  []string          `json:"tags"`
		Apply bool              `json:"apply"`
	}
	if !decodeLibrary(w, r, &wire, 192*1024) {
		return
	}
	if (wire.Op == "move" || wire.Op == "assign") != (wire.Value != nil) {
		errorJSON(w, 400, "Invalid library value")
		return
	}
	b := store.Batch{Items: wire.Items, Op: wire.Op, Tags: wire.Tags, Apply: wire.Apply}
	if wire.Value != nil {
		b.Value = *wire.Value
	}
	if !validBatch(b) {
		errorJSON(w, 400, "Invalid library operation")
		return
	}
	ctx, cancel := contextoBreve(r)
	defer cancel()
	rows, err := s.almacen.LibraryBatch(ctx, user.ID, b)
	if err != nil {
		libraryFailure(w, err)
		return
	}
	for i, row := range rows {
		if len(row.Style) == 0 {
			continue
		}
		var a artwork
		if json.Unmarshal(row.Style, &a) != nil || !a.valid() {
			rows[i].Result = "unreadable"
			rows[i].Style = nil
		} else {
			rows[i].Style, _ = json.Marshal(a)
		}
	}
	escribirJSON(w, 200, map[string]any{"results": rows})
}

func (s *Server) folderOptions(w http.ResponseWriter, r *http.Request) {
	u := s.exigirUsuario(w, r)
	if u == nil {
		return
	}
	ctx, cancel := contextoBreve(r)
	defer cancel()
	folders, entry, err := s.almacen.FolderOptions(ctx, u.ID, r.URL.Query().Get("qr"))
	if err != nil {
		libraryFailure(w, err)
		return
	}
	escribirJSON(w, 200, map[string]any{"owner": u.ID, "folders": folders, "library": entry})
}
