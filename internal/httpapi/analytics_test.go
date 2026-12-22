package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/Ulzuhan/qr-forge/internal/store"
)

func TestScanReportDates(t *testing.T) {
	today := time.Date(2028, 3, 1, 0, 0, 0, 0, time.UTC)
	for raw, want := range map[string][2]string{
		"":                              {"2028-01-31", "2028-02-29"},
		"days=1":                        {"2028-03-01", "2028-03-01"},
		"days=7":                        {"2028-02-23", "2028-02-29"},
		"days=30":                       {"2028-01-31", "2028-02-29"},
		"days=90":                       {"2027-12-02", "2028-02-29"},
		"from=2027-03-03&to=2028-03-01": {"2027-03-03", "2028-03-01"},
		"from=2028-02-29&to=2028-02-29": {"2028-02-29", "2028-02-29"},
	} {
		from, to, ok := reportDates(raw, today, today.Add(-365*reportDay))
		if !ok || from.Format(time.DateOnly) != want[0] || to.Format(time.DateOnly) != want[1] {
			t.Errorf("%s: %v / %v / %v", raw, from, to, ok)
		}
	}
	for _, raw := range []string{"days=0", "days=", "from=2028-02-01", "days=30&days=30", "days=30&to=2028-02-01", "from=2028-02-30&to=2028-03-01", "from=2028-02-29&to=2028-02-27", "from=2027-03-02&to=2028-03-01", "from=2028-03-02&to=2028-03-02", "from=2020-01-01&to=2020-01-01", "owner=x", "bad=%ZZ"} {
		if _, _, ok := reportDates(raw, today, today.Add(-365*reportDay)); ok {
			t.Errorf("accepted %s", raw)
		}
	}
}

func TestScanReportPrivateAndReadOnly(t *testing.T) {
	a, s, uid, id := banco(t)
	ctx := t.Context()
	ownerToken, err := a.CrearSesion(ctx, uid, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	guest, err := a.UpsertUser(ctx, "guest", "guest@example.invalid", nil)
	if err != nil {
		t.Fatal(err)
	}
	guestToken, err := a.CrearSesion(ctx, guest.ID, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	h := s.Handler()
	call := func(method, path, token, owner string, want int) *httptest.ResponseRecorder {
		t.Helper()
		r := httptest.NewRequest(method, "https://qr.example.invalid"+path, nil)
		if token != "" {
			r.AddCookie(&http.Cookie{Name: cookieSesion, Value: token})
		}
		r.Header.Set("X-QR-Owner", owner)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s expected %d got %d %.120s", method, path, want, w.Code, w.Body.String())
		}
		if want != 302 && w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("%s cacheable", path)
		}
		return w
	}
	const route = "/reports/scans"
	const api = "/api/analytics"
	if loc := call("GET", route+"?days=7", "", "", 302).Header().Get("Location"); !strings.Contains(loc, "next=%2Freports%2Fscans%3Fdays%3D7") {
		t.Fatal(loc)
	}
	page := call("GET", route+"?lang=es", ownerToken, "", 200).Body.String()
	for _, tag := range []string{`data-page="analytics"`, `data-report-owner="` + uid + `"`, "noindex", "Analítica"} {
		if !strings.Contains(page, tag) {
			t.Errorf("missing %q", tag)
		}
	}
	call("GET", api, "", "", 401)
	call("GET", api, guestToken, uid, 403)
	call("HEAD", api, guestToken, uid, 403)
	call("GET", api+"?days=31", ownerToken, uid, 400)
	call("GET", api+"?owner="+uid, guestToken, "", 400)
	if call("HEAD", api, ownerToken, uid, 200).Body.Len() != 0 {
		t.Fatal("export preflight had a body")
	}
	if body := call("GET", api, guestToken, "", 200).Body.String(); !strings.Contains(body, `"codes":[]`) {
		t.Fatal("empty account got codes")
	}
	_, err = a.CrearQR(ctx, store.NuevoQR{UserID: guest.ID, Type: "dynamic", Title: "Foreign code", Campaign: puntero("Foreign campaign"), DestinationURL: puntero("https://private.invalid")}, 10)
	if err != nil {
		t.Fatal(err)
	}
	static, err := a.CrearQR(ctx, store.NuevoQR{UserID: uid, Type: "static", Title: "Static", StaticKind: puntero("text"), StaticPayload: puntero("Secret payload"), Description: puntero("Secret description"), Campaign: puntero("Print")}, 10)
	if err != nil {
		t.Fatal(err)
	}
	q, err := a.QRPorSlug(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	day := time.Now().UTC().Truncate(reportDay).Add(20 * reportDay)
	now := day.Add(12 * time.Hour)
	s.ahora = func() time.Time { return now.In(time.FixedZone("UTC-9", -9*3600)) }
	s.SetScanRetention(10 * reportDay)
	for _, at := range []time.Time{now.Add(-10*reportDay - time.Second), now.Add(-10 * reportDay), day.Add(-7*reportDay - time.Second), day.Add(-7 * reportDay), day.Add(-time.Second), day, now, now.Add(time.Second)} {
		err = a.RegistrarEscaneo(ctx, store.Visita{OrigenQR: q.OrigenQR, Instante: at, UserAgent: puntero("Private-Agent/29 (iPhone) Safari/332"), Pais: puntero("ES")})
		if err != nil {
			t.Fatal(err)
		}
	}
	report := func(query string) store.ScanSeries {
		t.Helper()
		b := call("GET", api+query, ownerToken, uid, 200).Body.Bytes()
		for _, secret := range []string{"example.com", "Foreign", "Secret", "Private-Agent", "332", "user_agent", "scanned_at", "referer", "private.invalid"} {
			if strings.Contains(string(b), secret) {
				t.Fatalf("leak %q", secret)
			}
		}
		var v scanResponse
		if err := json.Unmarshal(b, &v); err != nil {
			t.Fatal(err)
		}
		if v.Owner != uid || v.RetentionDays != 10 || v.CutoffDay != day.Unix()/86400-10 || !v.PartialCutoff || v.Today != day.Unix()/86400 || len(v.Codes) != 2 {
			t.Fatalf("%+v", v)
		}
		var series store.ScanSeries
		for _, qr := range v.Codes {
			switch qr.ID {
			case static:
				if qr.Campaign != "Print" || qr.Type != "static" || len(qr.Days) > 0 {
					t.Fatal(qr)
				}
			case id:
				series = qr
			default:
				t.Fatal(qr.ID)
			}
		}
		return series
	}
	for i := 0; i < 2; i++ {
		q := report("?days=7")
		if q.Current.Countries["ES"] != 2 || q.Previous.Devices["iPhone"] != 2 || q.Previous.Browsers["Safari"] != 2 || len(q.Days) != 4 {
			t.Fatalf("periods: %+v", q)
		}
		q = report("?days=1")
		if q.Current.Devices["iPhone"] != 2 || q.Previous.Countries["ES"] != 1 {
			t.Fatalf("today: %+v", q)
		}
		q = report("?from=" + day.Add(-12*reportDay).Format(time.DateOnly) + "&to=" + day.Add(-11*reportDay).Format(time.DateOnly))
		if len(q.Days) != 0 {
			t.Fatal("older than policy")
		}
	}
	all, err := a.ListarQR(ctx, uid)
	if err != nil {
		t.Fatal(err)
	}
	for _, v := range all {
		if v.ID == id && v.ScanCount != 8 {
			t.Fatalf("changed retained count %d", v.ScanCount)
		}
	}
}

func TestScanLabels(t *testing.T) {
	for ua, want := range map[string][2]string{
		"iPad · Safari": {"iPad", "Safari"}, "Samsung Internet": {"", "Samsung Internet"}, "Firefox": {"", "Firefox"},
		"Windows": {"Windows", ""}, "Bot": {"Bot", "Bot"}, "ChromeOS": {"ChromeOS", ""},
		"Unknown/Sensitive": {"", ""}, "curl/3.0": {"Bot", "Bot"}, "": {"", ""},
	} {
		d, b := scanLabels(ua)
		if d != want[0] || b != want[1] {
			t.Errorf("%s -> %s / %s", ua, d, b)
		}
	}
}
