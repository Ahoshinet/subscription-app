// Expo Updates protocol: serves the app's exported bundle (expo export,
// dist-expo-go/) so Expo Go can open it from this machine without Metro.
//
// GET / (or /manifest) answers with the manifest of the current export, and
// /assets serves its files. The export is made by
//
//	pnpm export:expo-go   (expo export --no-bytecode, then expo config)
//
// and is either read from dist-expo-go/ (-dist) or built into the binary
// (release builds, see bundle_embed.go).
//
// --no-bytecode: Expo Go refuses a Hermes bytecode bundle from any host but
// EAS Update's, so the bundle is shipped as JavaScript.
//
// Ported from Ree-local (internal/expoupdates), same author, BSD 2-Clause.
// Spec: https://docs.expo.dev/technical-specs/expo-updates-1/
package main

import (
	"bytes"
	"crypto/md5"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io/fs"
	"mime"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// scopeKey: Expo Go keeps a project's storage (the keychain, files) and its
// saved update under this key. Fixed, so it lasts across updates, and apart
// from the copy a Metro dev server serves.
const scopeKey = "@anonymous/subscription-app-dist"

// distRoot is the folder the exports are made in; set from -dist.
var distRoot = "dist-expo-go"

// currentExport is the export to serve: dirExport, or the bundle built into
// the binary when there is one and -dist is not given.
var currentExport = dirExport

// dirExport is the folder dist-expo-go/current.txt names (each export goes to
// a folder of its own, named there once it is complete).
func dirExport() (fs.FS, bool) {
	name, err := os.ReadFile(filepath.Join(distRoot, "current.txt"))
	if err != nil {
		return nil, false
	}
	n := strings.TrimSpace(string(name))
	if n == "" || strings.ContainsAny(n, `/\`) || n == "." || n == ".." {
		return nil, false
	}
	dir := filepath.Join(distRoot, n)
	if st, err := os.Stat(filepath.Join(dir, "metadata.json")); err != nil || st.IsDir() {
		return nil, false
	}
	abs, err := filepath.Abs(dir)
	if err != nil {
		return nil, false
	}
	return os.DirFS(abs), true
}

// exportInfo is what export.json, written by pnpm export:expo-go, records.
type exportInfo struct {
	CreatedAt time.Time `json:"createdAt"`
}

type exportMetadata struct {
	FileMetadata map[string]struct {
		Bundle string `json:"bundle"`
		Assets []struct {
			Path string `json:"path"`
			Ext  string `json:"ext"`
		} `json:"assets"`
	} `json:"fileMetadata"`
}

type asset struct {
	Hash          string `json:"hash"`
	Key           string `json:"key"`
	ContentType   string `json:"contentType"`
	FileExtension string `json:"fileExtension,omitempty"`
	URL           string `json:"url"`
}

type manifest struct {
	ID             string            `json:"id"`
	CreatedAt      string            `json:"createdAt"`
	RuntimeVersion string            `json:"runtimeVersion"`
	LaunchAsset    asset             `json:"launchAsset"`
	Assets         []asset           `json:"assets"`
	Metadata       map[string]string `json:"metadata"`
	Extra          map[string]any    `json:"extra"`
}

func describe(dist fs.FS, rel, ext, base string, launch bool) (asset, error) {
	data, err := fs.ReadFile(dist, rel)
	if err != nil {
		return asset{}, err
	}
	sum := sha256.Sum256(data)
	key := md5.Sum(data)
	a := asset{
		Hash: base64.RawURLEncoding.EncodeToString(sum[:]),
		Key:  hex.EncodeToString(key[:]),
		URL:  base + "/assets?path=" + url.QueryEscape(rel),
	}
	if launch {
		a.ContentType = "application/javascript"
	} else {
		a.ContentType = mime.TypeByExtension("." + ext)
		if a.ContentType == "" {
			a.ContentType = "application/octet-stream"
		}
		a.FileExtension = "." + ext
	}
	return a, nil
}

// handleManifest: GET / or /manifest (expo-platform: ios | android, or
// ?platform=).
func handleManifest(w http.ResponseWriter, r *http.Request) {
	dist, ok := currentExport()
	if !ok {
		http.Error(w, "no export in "+distRoot+": run pnpm export:expo-go", http.StatusNotFound)
		return
	}
	platform := r.Header.Get("expo-platform")
	if platform == "" {
		platform = r.URL.Query().Get("platform")
	}
	if platform != "ios" && platform != "android" {
		http.Error(w, "expo-platform must be ios or android", http.StatusBadRequest)
		return
	}
	metaRaw, err := fs.ReadFile(dist, "metadata.json")
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	var meta exportMetadata
	if err := json.Unmarshal(metaRaw, &meta); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	pm, ok := meta.FileMetadata[platform]
	if !ok {
		http.Error(w, "no export for "+platform, http.StatusNotFound)
		return
	}
	var expoConfig map[string]any
	if raw, err := fs.ReadFile(dist, "expoConfig.json"); err == nil {
		_ = json.Unmarshal(raw, &expoConfig)
	}

	base := "http://" + r.Host
	launch, err := describe(dist, filepath.ToSlash(pm.Bundle), "", base, true)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	assets := make([]asset, 0, len(pm.Assets))
	for _, a := range pm.Assets {
		d, err := describe(dist, filepath.ToSlash(a.Path), a.Ext, base, false)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		assets = append(assets, d)
	}

	// The update is what metadata.json lists: its hash is the id, and the
	// export time the creation time.
	idSum := sha256.Sum256(metaRaw)
	idHex := hex.EncodeToString(idSum[:])
	createdAt := createdAtOf(dist)
	// The runtime is the export's, never the one the client asks for: a
	// client built for another runtime must not be told this JavaScript fits
	// its native code.
	runtime := runtimeOf(expoConfig)
	if want := r.Header.Get("expo-runtime-version"); want != "" && want != runtime {
		http.Error(w, "no update for runtime "+want+" (this export is "+runtime+")", http.StatusNotFound)
		return
	}
	m := manifest{
		ID:             fmt.Sprintf("%s-%s-%s-%s-%s", idHex[0:8], idHex[8:12], idHex[12:16], idHex[16:20], idHex[20:32]),
		CreatedAt:      createdAt.Format("2006-01-02T15:04:05.000Z"),
		RuntimeVersion: runtime,
		LaunchAsset:    launch,
		Assets:         assets,
		Metadata:       map[string]string{},
		Extra: map[string]any{
			"expoClient": expoConfig,
			"scopeKey":   scopeKey,
			"eas":        map[string]any{},
		},
	}

	var enc bytes.Buffer
	je := json.NewEncoder(&enc)
	je.SetEscapeHTML(false)
	if err := je.Encode(m); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	body := bytes.TrimSpace(enc.Bytes())

	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	part, err := mw.CreatePart(textproto.MIMEHeader{
		"Content-Disposition": {`form-data; name="manifest"`},
		"Content-Type":        {"application/json; charset=utf-8"},
	})
	if err == nil {
		_, err = part.Write(body)
	}
	if err == nil {
		err = mw.Close()
	}
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	h := w.Header()
	h.Set("expo-protocol-version", "1")
	h.Set("expo-sfv-version", "0")
	h.Set("cache-control", "private, max-age=0")
	h.Set("content-type", "multipart/mixed; boundary="+mw.Boundary())
	_, _ = w.Write(buf.Bytes())
}

// handleAssets: GET /assets?path=<a path inside the current export>.
func handleAssets(w http.ResponseWriter, r *http.Request) {
	dist, ok := currentExport()
	rel := r.URL.Query().Get("path")
	// fs.ValidPath refuses "", "..", and absolute paths; os.DirFS also
	// refuses backslashes and drive letters on Windows.
	if !ok || rel == "." || !fs.ValidPath(rel) {
		http.NotFound(w, r)
		return
	}
	if st, err := fs.Stat(dist, rel); err != nil || st.IsDir() {
		http.NotFound(w, r)
		return
	}
	if strings.HasSuffix(rel, ".js") {
		w.Header().Set("Content-Type", "application/javascript")
	}
	// Named by their content: cached for good.
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	http.ServeFileFS(w, r, dist, rel)
}

// createdAtOf is when the export was made: export.json's createdAt, else the
// time metadata.json was written (a file in a binary has none), else now.
func createdAtOf(dist fs.FS) time.Time {
	var info exportInfo
	if raw, err := fs.ReadFile(dist, "export.json"); err == nil && json.Unmarshal(raw, &info) == nil && !info.CreatedAt.IsZero() {
		return info.CreatedAt.UTC()
	}
	if st, err := fs.Stat(dist, "metadata.json"); err == nil && !st.ModTime().IsZero() {
		return st.ModTime().UTC()
	}
	return time.Now().UTC()
}

// runtimeOf is the runtime the export was made for: the config's
// runtimeVersion when it names one as a string, else the Expo SDK
// ("exposdk:57.0.0"), which is what Expo Go asks for.
func runtimeOf(expoConfig map[string]any) string {
	if v, _ := expoConfig["runtimeVersion"].(string); v != "" {
		return v
	}
	if v, _ := expoConfig["sdkVersion"].(string); v != "" {
		return "exposdk:" + v
	}
	return ""
}
