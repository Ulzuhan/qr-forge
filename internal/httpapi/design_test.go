package httpapi

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"github.com/Ulzuhan/qr-forge/internal/store"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"
)

const sampleStyle = `{"style":{"version":1,"preset":0,"a":"#123456","b":"#234567","bg":"#FFFFFF","dots":"soft","corners":"square","frame":"band","cta":"Menu","logo":"brand","area":16}}`

func TestDesignIsolationAndHistory(t *testing.T) {
	a, s, uid, id := banco(t)
	ctx := t.Context()
	cookie, err := a.CrearSesion(ctx, uid, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	other, err := a.UpsertUser(ctx, "second", "other@example.invalid", nil)
	if err != nil {
		t.Fatal(err)
	}
	foreign, err := a.CrearSesion(ctx, other.ID, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	handler := s.Handler()
	const origin = "https://qr.example.invalid"
	call := func(token, method, body, match, site string, want int) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, origin+"/api/qr/"+id+"/design", strings.NewReader(body))
		if token != "" {
			req.AddCookie(&http.Cookie{Name: cookieSesion, Value: token})
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", site)
		if match != "" {
			req.Header.Set("If-Match", match)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("%s: got %d expected %d", method, w.Code, want)
		}
		return w
	}
	call("", "GET", "", "", origin, 401)
	call(foreign, "GET", "", "", origin, 404)
	tag := call(cookie, "GET", "", "", origin, 200).Header().Get("ETag")
	call(foreign, "PUT", sampleStyle, tag, origin, 404)
	call(cookie, "PUT", sampleStyle, tag, "https://other.invalid", 403)
	call(cookie, "PUT", sampleStyle, "", origin, 428)
	for _, invalid := range []string{`{}`, `null`, sampleStyle + "{}", strings.Replace(sampleStyle, "#123456", "bad", 1), strings.Replace(sampleStyle, "brand", "image", 1), strings.Replace(sampleStyle, "16", "80", 1), strings.Replace(sampleStyle, "soft", "circle", 1), strings.Replace(sampleStyle, "preset", "destinationUrl", 1)} {
		call(cookie, "PUT", invalid, tag, origin, 400)
	}
	call(cookie, "PUT", strings.Repeat("x", 196609), tag, origin, 413)
	before, err := a.QRDelDueno(ctx, id, uid)
	if err != nil {
		t.Fatal(err)
	}
	updated := call(cookie, "PUT", sampleStyle, tag, origin, 200).Header().Get("ETag")
	if updated == tag {
		t.Fatal("design revision did not change")
	}
	call(cookie, "PUT", sampleStyle, tag, origin, 412)
	after, err := a.QRDelDueno(ctx, id, uid)
	if err != nil || !reflect.DeepEqual(before, after) {
		t.Fatal("QR changed during design save")
	}
	listing, err := a.ListarQR(ctx, uid)
	if err != nil || !listing[0].HasDesign {
		t.Fatal("missing style")
	}
	current := call(cookie, "GET", "", "", origin, 200)
	var result struct{ Style artwork }
	if json.Unmarshal(current.Body.Bytes(), &result) != nil || result.Style.Caption != "Menu" {
		t.Fatal("invalid response")
	}
	if _, err := a.ActualizarQR(ctx, id, uid, store.Cambios{Title: puntero("New")}); err != nil {
		t.Fatal(err)
	}
	call(cookie, "PUT", sampleStyle, updated, origin, 412)
	current = call(cookie, "GET", "", "", origin, 200)
	if !strings.Contains(current.Body.String(), "Menu") {
		t.Fatal("lost style on edit")
	}
	call(cookie, "PUT", `{"reset":true}`, current.Header().Get("ETag"), origin, 200)
	listing, err = a.ListarQR(ctx, uid)
	if err != nil || listing[0].HasDesign {
		t.Fatal("style still present")
	}
}
func TestSanitizeDesignImage(t *testing.T) {
	var b bytes.Buffer
	if err := png.Encode(&b, image.NewRGBA(image.Rect(0, 0, 12, 12))); err != nil {
		t.Fatal(err)
	}
	b.WriteString("metadata")
	var in struct{ Style artwork }
	if err := json.Unmarshal([]byte(sampleStyle), &in); err != nil {
		t.Fatal(err)
	}
	in.Style.Logo = "image"
	in.Style.Image = pngPrefix + base64.StdEncoding.EncodeToString(b.Bytes())
	if !in.Style.valid() {
		t.Fatal("valid png rejected")
	}
	decoded, _ := base64.StdEncoding.DecodeString(strings.TrimPrefix(in.Style.Image, pngPrefix))
	if bytes.Contains(decoded, []byte("metadata")) {
		t.Fatal("data retained")
	}
	b.Reset()
	if err := png.Encode(&b, image.NewRGBA(image.Rect(0, 0, 161, 2))); err != nil {
		t.Fatal(err)
	}
	in.Style.Image = pngPrefix + base64.StdEncoding.EncodeToString(b.Bytes())
	if in.Style.valid() {
		t.Fatal("large logo")
	}
}
