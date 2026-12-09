//go:build !embedbundle

package main

import "io/fs"

// embeddedExport: a build without -tags embedbundle carries no export.
func embeddedExport() (fs.FS, bool) { return nil, false }
