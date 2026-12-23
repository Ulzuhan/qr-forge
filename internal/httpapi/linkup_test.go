package httpapi

import "testing"

func TestLinkUpOrigin(t *testing.T) {
	for value, want := range map[string]string{
		"https://link.example/":          "https://link.example",
		"http://127.0.0.1:9876":          "http://127.0.0.1:9876",
		"https://link.example/path":      "",
		"https://example@link.example":   "",
		"http://link.example":            "",
		"https://link.example?next=evil": "",
		"https://link.example/#":         "",
		"javascript:alert()":             "",
		"":                               "",
	} {
		t.Setenv("QRFORGE_LINKUP_URL", value)
		if got := linkUpOrigin("https://qr.kaicorplabs.com"); got != want {
			t.Errorf("%q = %q, want %q", value, got, want)
		}
	}
}
