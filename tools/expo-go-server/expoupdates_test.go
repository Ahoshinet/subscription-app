package main

import (
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
)

func testDist(t *testing.T) {
	t.Helper()
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "b1", "_expo"), 0o755); err != nil {
		t.Fatal(err)
	}
	files := map[string]string{
		"current.txt":        "b1",
		"b1/metadata.json":   `{"fileMetadata":{"ios":{"bundle":"_expo/index.js","assets":[{"path":"assets/abc","ext":"png"}]}}}`,
		"b1/expoConfig.json": `{"slug":"subscription-app","sdkVersion":"57.0.0"}`,
		"b1/_expo/index.js":  "1",
		"b1/assets/abc":      "png",
		"secret.txt":         "outside the export",
	}
	for name, body := range files {
		p := filepath.Join(root, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	prevRoot, prevExport := distRoot, currentExport
	distRoot, currentExport = root, dirExport
	t.Cleanup(func() { distRoot, currentExport = prevRoot, prevExport })
}

// testBundled serves an in-memory export, as a release binary serves the one
// built into it.
func testBundled(t *testing.T) {
	t.Helper()
	bundle := fstest.MapFS{
		"metadata.json":   {Data: []byte(`{"fileMetadata":{"ios":{"bundle":"_expo/index.js","assets":[]}}}`)},
		"expoConfig.json": {Data: []byte(`{"slug":"subscription-app","sdkVersion":"57.0.0","version":"2.0.1"}`)},
		"export.json":     {Data: []byte(`{"createdAt":"2026-12-09T01:02:03.456Z"}`)},
		"_expo/index.js":  {Data: []byte("1")},
	}
	prev := currentExport
	currentExport = func() (fs.FS, bool) { return bundle, true }
	t.Cleanup(func() { currentExport = prev })
}

func manifestFor(runtime string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodGet, "http://192.168.1.10:8095/", nil)
	r.Header.Set("expo-platform", "ios")
	if runtime != "" {
		r.Header.Set("expo-runtime-version", runtime)
	}
	rr := httptest.NewRecorder()
	handleManifest(rr, r)
	return rr
}

func TestManifestNamesTheExportsRuntime(t *testing.T) {
	testDist(t)
	for _, asked := range []string{"", "exposdk:57.0.0"} {
		rr := manifestFor(asked)
		body := rr.Body.String()
		if rr.Code != http.StatusOK || !strings.Contains(body, `"runtimeVersion":"exposdk:57.0.0"`) {
			t.Fatalf("asked %q: %d %s", asked, rr.Code, body)
		}
		if !strings.Contains(body, `"url":"http://192.168.1.10:8095/assets?path=_expo%2Findex.js"`) {
			t.Fatalf("launch asset URL not on the requested host: %s", body)
		}
		if !strings.Contains(body, `"scopeKey":"`+scopeKey+`"`) {
			t.Fatalf("missing scopeKey: %s", body)
		}
	}
}

func TestManifestRefusesAnotherRuntime(t *testing.T) {
	testDist(t)
	if rr := manifestFor("exposdk:58.0.0"); rr.Code != http.StatusNotFound {
		t.Fatalf("another runtime: %d %s", rr.Code, rr.Body.String())
	}
}

func TestAssetsStayInsideTheExport(t *testing.T) {
	testDist(t)
	for path, want := range map[string]int{
		"assets/abc":      http.StatusOK,
		"../secret.txt":   http.StatusNotFound,
		"..%2Fsecret.txt": http.StatusNotFound,
		"":                http.StatusNotFound,
	} {
		r := httptest.NewRequest(http.MethodGet, "/assets?path="+path, nil)
		rr := httptest.NewRecorder()
		handleAssets(rr, r)
		if rr.Code != want {
			t.Errorf("path %q: got %d, want %d", path, rr.Code, want)
		}
	}
}

func TestBundledExport(t *testing.T) {
	testBundled(t)
	rr := manifestFor("exposdk:57.0.0")
	body := rr.Body.String()
	if rr.Code != http.StatusOK || !strings.Contains(body, `"createdAt":"2026-12-09T01:02:03.456Z"`) {
		t.Fatalf("manifest: %d %s", rr.Code, body)
	}
	for path, want := range map[string]int{
		"_expo/index.js":  http.StatusOK,
		"_expo":           http.StatusNotFound,
		".":               http.StatusNotFound,
		"/_expo/index.js": http.StatusNotFound,
	} {
		r := httptest.NewRequest(http.MethodGet, "/assets?path="+path, nil)
		rr := httptest.NewRecorder()
		handleAssets(rr, r)
		if rr.Code != want {
			t.Errorf("path %q: got %d, want %d", path, rr.Code, want)
		}
	}
	cur, _ := currentExport()
	if got := describeExport(cur); got != "app v2.0.1, Expo SDK 57.0.0" {
		t.Errorf("describeExport: %q", got)
	}
}
