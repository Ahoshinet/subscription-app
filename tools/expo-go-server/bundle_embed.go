//go:build embedbundle

package main

import (
	"embed"
	"io/fs"
)

// Release builds (go build -tags embedbundle) carry the export in bundle/,
// which CI fills from pnpm export:expo-go before building.
//
//go:embed all:bundle
var bundleFiles embed.FS

// embeddedExport is the export built into the binary.
func embeddedExport() (fs.FS, bool) {
	sub, err := fs.Sub(bundleFiles, "bundle")
	if err != nil {
		return nil, false
	}
	if _, err := fs.Stat(sub, "metadata.json"); err != nil {
		return nil, false
	}
	return sub, true
}
