package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

func TestLibraryEndpoints(t *testing.T) {
	a, s, uid, id := banco(t)
	ctx := t.Context()
	token, err := a.CrearSesion(ctx, uid, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	user, err := a.UpsertUser(ctx, "other", "other@example.invalid", nil)
	if err != nil {
		t.Fatal(err)
	}
	other, err := a.CrearSesion(ctx, user.ID, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	h := s.Handler()
	const origin = "https://qr.example.invalid"
	call := func(cookie, method, path, body, tag string, want int) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, origin+path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Origin", origin)
		if tag == "switched" {
			r.Header.Set("X-QR-Owner", user.ID)
		} else if tag == "foreign" {
			r.Header.Set("Origin", "https://other.invalid")
		} else if tag != "" {
			r.Header.Set("If-Match", tag)
		}
		if cookie != "" {
			r.AddCookie(&http.Cookie{Name: cookieSesion, Value: cookie})
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s expected %d got %d: %.150s", method, path, want, w.Code, w.Body.String())
		}
		if w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("private response cached")
		}
		return w
	}
	const folders = "/api/library/folders"
	const batch = "/api/library/batch"
	get := func() store.Organization {
		t.Helper()
		var lib struct {
			Qrs []struct {
				ID      string
				Library store.Organization
			}
		}
		w := call(token, "GET", "/api/library", "", "", 200)
		if err := json.Unmarshal(w.Body.Bytes(), &lib); err != nil {
			t.Fatal(err)
		}
		for _, q := range lib.Qrs {
			if q.ID == id {
				return q.Library
			}
		}
		t.Fatal("code not listed")
		return store.Organization{}
	}
	send := func(cookie, op, val, version string, apply bool, want int) string {
		t.Helper()
		b := store.Batch{Op: op, Value: val, Apply: apply, Items: []store.Reference{{ID: id, Revision: version}}}
		data, _ := json.Marshal(b)
		return call(cookie, "POST", batch, string(data), "", want).Body.String()
	}
	call("", "GET", "/api/library", "", "", 401)
	call("", "POST", batch, "{}", "", 401)
	call(token, "POST", batch, "{}", "foreign", 403)
	call(token, "POST", folders, "{}", "foreign", 403)
	for _, bad := range []string{`null`, `{"op":"delete","items":[]}`, `{"items":[{}]}`, `{"op":"star","items":[{"id":"foo","revision":"*"}]}`, `{"op":"tag","tags":["#test"]}`, `{"items":[],"unexpected":1}`, `{}{}`} {
		call(token, "POST", batch, bad, "", 400)
	}
	call(token, "POST", batch, strings.Repeat("a", 192*1024+1), "", 413)
	const folder = `{"label":"Atlas","color":"#004477"}`
	call(token, "POST", folders, folder, "switched", 403)
	call(token, "GET", folders+"?qr="+id, "", "switched", 403)
	call(other, "GET", folders+"?qr="+id, "", "", 404)
	call(token, "GET", folders, "", "", 200)
	w := call(token, "POST", folders, folder, "", 201)
	var f store.Folder
	if err = json.Unmarshal(w.Body.Bytes(), &f); err != nil || f.ID == "" {
		t.Fatal(err)
	}
	fpath := folders + "/" + f.ID
	etag := w.Header().Get("ETag")
	call(token, "POST", folders, strings.Replace(folder, "Atlas", "ATLAS", 1), "", 409)
	call(token, "POST", folders, strings.Replace(folder, "#004477", "not a color", 1), "", 400)
	call(other, "PUT", fpath, folder, etag, 404)
	call(other, "DELETE", fpath, "", etag, 404)
	call(token, "PUT", fpath, folder, "", 428)
	saved := call(token, "PUT", fpath, strings.Replace(folder, "Atlas", "Oliva", 1), etag, 200)
	call(token, "DELETE", fpath, "", etag, 412)
	ref := get()
	item := `{"id":"` + id + `","revision":"` + ref.Revision + `"}`
	for _, hdr := range []string{
		`"op":"move"`, `"op":"assign"`, `"op":"download","apply":true`, `"op":"assets","apply":true`,
		`"op":"tag","tags":[]`, `"op":"tag","tags":["hola","HOLA"]`, `"op":"tag","tags":["#x"]`,
		`"op":"pause","tags":["extra"]`, `"op":"star","value":""`, `"op":"move","value":null`,
	} {
		call(token, "POST", batch, `{`+hdr+`,"items":[`+item+`]}`, "", 400)
	}
	call(token, "POST", batch, `{"op":"pause","items":[`+item+`,`+item+`]}`, "", 400)
	call(token, "POST", batch, `{"op":"assets","items":[`+item+`]}`, "switched", 403)
	for _, op := range []string{"move", "assign"} {
		call(token, "POST", batch, `{"op":"`+op+`","value":"","items":[`+item+`]}`, "", 200)
	}
	if !strings.Contains(send(other, "assets", "", ref.Revision, false, 200), "notFound") {
		t.Fatal("foreign record visible")
	}
	send(other, "move", f.ID, ref.Revision, true, 404)
	send(token, "move", f.ID, ref.Revision, true, 200)
	moved := get()
	if moved.FolderID != f.ID {
		t.Fatal("move failed")
	}
	send(token, "star", "", moved.Revision, true, 200)
	starred := get()
	if !starred.Favorite {
		t.Fatal("favorite missing")
	}
	edit := func(version string) string {
		return `{"title":"Updated","library":{"revision":"` + version + `","folderId":"` + f.ID + `","tags":["Lobby","Niños"]}}`
	}
	for _, fields := range []string{`"tags":[]`, `"folderId":null,"tags":[]`, `"folderId":""`, `"folderId":"","tags":[],"favorite":false`} {
		call(token, "PATCH", "/api/qr/"+id, `{"library":{"revision":"`+starred.Revision+`",`+fields+`}}`, "", 400)
	}
	call(token, "PATCH", "/api/qr/"+id, edit(moved.Revision), "", 412)
	call(token, "PATCH", "/api/qr/"+id, edit(starred.Revision), "", 200)
	current := get()
	if !current.Favorite || len(current.Tags) != 2 || current.FolderID != f.ID {
		t.Fatal(current)
	}
	var opts struct {
		Owner   string
		Folders []store.Folder
		Library store.Organization
	}
	opt := call(token, "GET", folders+"?qr="+id, "", "", 200)
	if err = json.Unmarshal(opt.Body.Bytes(), &opts); err != nil || opts.Owner != uid || len(opts.Folders) != 1 || opts.Folders[0].ID != f.ID || opts.Library.Revision != current.Revision || opts.Library.FolderID != f.ID || len(opts.Library.Tags) != 2 {
		t.Fatal("editor options do not match library", err)
	}
	designPath := "/api/qr/" + id + "/design"
	styleTag := call(token, "GET", designPath, "", "", 200).Header().Get("ETag")
	call(token, "PUT", designPath, sampleStyle, styleTag, 200)
	if !strings.Contains(send(token, "assets", "", current.Revision, false, 200), "changed") {
		t.Fatal("stale design returned")
	}
	newRef := get()
	if !strings.Contains(send(token, "assets", "", newRef.Revision, false, 200), "#123456") {
		t.Fatal("missing current style")
	}
	create := func(v string) string {
		return `{"title":"Copy","type":"dynamic","destinationUrl":"https://example.invalid/other","copyDesign":{"id":"` + id + `","revision":"` + v + `"}}`
	}
	call(other, "POST", "/api/qr", create(newRef.Revision), "", 404)
	call(token, "POST", "/api/qr", create(current.Revision), "", 412)
	call(token, "POST", "/api/qr", strings.Replace(create(newRef.Revision), `"title"`, `"customSlug":"other","title"`, 1), "", 400)
	r := call(token, "POST", "/api/qr", create(newRef.Revision), "", 201)
	var result struct{ ID string }
	if err = json.Unmarshal(r.Body.Bytes(), &result); err != nil || result.ID == id || result.ID == "" {
		t.Fatal("invalid copy", err)
	}
	design, err := a.ReadDesign(ctx, result.ID, uid)
	if err != nil || !strings.Contains(design.Style, "#123456") || !design.QR.IsActive {
		t.Fatal("copy missing style", err)
	}
	t.Setenv("QRFORGE_MAX_QRS_PER_USER", "2")
	call(token, "POST", "/api/qr", create(newRef.Revision), "", 507)
	call(token, "DELETE", fpath, "", saved.Header().Get("ETag"), 200)
	if unfiled := get(); unfiled.FolderID != "" || !unfiled.Favorite || unfiled.Revision == newRef.Revision {
		t.Fatal("folder removal damaged metadata")
	}
	before := call(token, "GET", "/api/qr/"+id, "", "", 200).Header().Get("ETag")
	if _, err := strconv.Unquote(before); err != nil {
		t.Fatal(err)
	}
	call(token, "PATCH", "/api/qr/"+id, `{"title":"legacy"}`, before, 200)
	if err := a.Integridad(ctx); err != nil {
		t.Fatal(err)
	}
}
