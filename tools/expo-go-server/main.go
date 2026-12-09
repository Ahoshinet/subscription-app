// expo-go-server serves the app's exported bundle to Expo Go on the same
// LAN, so the app runs on an iPhone without a native build or Metro.
//
//	pnpm export:expo-go   # writes dist-expo-go/<time>/
//	pnpm serve:expo-go    # serves it; scan the QR code with the iPhone
//
// Release builds carry the bundle inside the binary and need neither: run
// the binary attached to a GitHub release.
//
// Plain HTTP on the LAN only: the bundle is built from this open-source
// repository and holds no secrets, and the app's data goes to the API over
// HTTPS as usual. Do not forward this port to the internet.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/mdp/qrterminal/v3"
)

func main() {
	port := flag.Int("port", 8095, "port to listen on (all interfaces)")
	dist := flag.String("dist", distRoot, "folder pnpm export:expo-go writes to")
	flag.Parse()
	distRoot = *dist

	distGiven := false
	flag.Visit(func(f *flag.Flag) { distGiven = distGiven || f.Name == "dist" })
	if bundled, ok := embeddedExport(); ok && !distGiven {
		currentExport = func() (fs.FS, bool) { return bundled, true }
		fmt.Println("Serving the bundled export:", describeExport(bundled))
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /{$}", handleManifest)
	mux.HandleFunc("GET /manifest", handleManifest)
	mux.HandleFunc("GET /assets", handleAssets)

	srv := &http.Server{
		Addr:              ":" + strconv.Itoa(*port),
		Handler:           logRequests(mux),
		ReadHeaderTimeout: 10 * time.Second,
	}

	if _, ok := currentExport(); !ok {
		fmt.Fprintf(os.Stderr, "warning: no export in %s yet; run pnpm export:expo-go\n", distRoot)
	}
	urls := lanURLs(*port)
	if len(urls) == 0 {
		fmt.Fprintln(os.Stderr, "warning: no private IPv4 address found; is this machine on a LAN?")
	}
	for i, u := range urls {
		fmt.Println("Open in Expo Go:", u)
		if i == 0 {
			qrterminal.GenerateHalfBlock(u, qrterminal.L, os.Stdout)
		}
	}
	log.Fatal(srv.ListenAndServe())
}

// describeExport names the app version and Expo SDK an export was made for.
func describeExport(dist fs.FS) string {
	var cfg struct {
		Version    string `json:"version"`
		SDKVersion string `json:"sdkVersion"`
	}
	raw, err := fs.ReadFile(dist, "expoConfig.json")
	if err != nil || json.Unmarshal(raw, &cfg) != nil {
		return "(unknown version)"
	}
	return fmt.Sprintf("app v%s, Expo SDK %s", cfg.Version, cfg.SDKVersion)
}

// lanURLs are the exp:// URLs this server can be reached at from the LAN.
func lanURLs(port int) []string {
	addrs, err := net.InterfaceAddrs()
	if err != nil {
		return nil
	}
	var urls []string
	for _, a := range addrs {
		ipnet, ok := a.(*net.IPNet)
		if !ok {
			continue
		}
		if ip := ipnet.IP.To4(); ip != nil && ip.IsPrivate() {
			urls = append(urls, "exp://"+net.JoinHostPort(ip.String(), strconv.Itoa(port)))
		}
	}
	return urls
}

func logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Only the manifest: Expo Go fetches many assets, and polls /message
		// (a dev server's reload channel, which this server does not have)
		// every few seconds.
		if r.URL.Path == "/" || r.URL.Path == "/manifest" {
			log.Printf("%s %s %s (%s)", r.RemoteAddr, r.Method, r.URL.Path, r.Header.Get("expo-platform"))
		}
		next.ServeHTTP(w, r)
	})
}
