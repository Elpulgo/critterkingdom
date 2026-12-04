// Package packer writes the asset pack: the files the assets package embeds,
// as a zip archive the browser build mounts with assets.Mount instead of
// embedding them in main.wasm.
//
// The files are stored, not compressed: the PNGs and OGGs are compressed
// already, and the web server's HTTP compression handles the JSON and maps.
// Entries are in sorted path order with one fixed timestamp, so the same
// files always give the same bytes.
package packer

import (
	"archive/zip"
	"fmt"
	"io"
	"io/fs"
	"slices"
	"strings"
)

// Roots are the files and folders of the assets folder that go in the pack,
// the same list as the //go:embed directive in assets/embed.go. The critter
// voices in audio/voices are left out, as they are from the embed.
var Roots = []string{"fonts", "maps", "data", "sprites", "tiles", "audio/music", "audio/sfx", "critters.json"}

// fixedDate is 1980-01-01 in MS-DOS date format, the earliest date a zip
// entry can carry, with time 00:00.
const fixedDate = (1980-1980)<<9 | 1<<5 | 1

// Write writes the pack of the Roots under src to w and returns how many
// files it holds. Like //go:embed, it leaves out every file and folder whose
// name starts with a dot or an underscore. A missing root is an error.
func Write(w io.Writer, src fs.FS) (int, error) {
	paths, err := files(src)
	if err != nil {
		return 0, err
	}
	zw := zip.NewWriter(w)
	for _, p := range paths {
		if err := add(zw, src, p); err != nil {
			return 0, err
		}
	}
	if err := zw.Close(); err != nil {
		return 0, fmt.Errorf("pack: %w", err)
	}
	return len(paths), nil
}

// files lists the regular files under the Roots, sorted by path.
func files(src fs.FS) ([]string, error) {
	var paths []string
	for _, root := range Roots {
		err := fs.WalkDir(src, root, func(p string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if p != root && hidden(d.Name()) {
				if d.IsDir() {
					return fs.SkipDir
				}
				return nil
			}
			if d.Type().IsRegular() {
				paths = append(paths, p)
			}
			return nil
		})
		if err != nil {
			return nil, fmt.Errorf("pack: %w", err)
		}
	}
	slices.Sort(paths)
	return paths, nil
}

// hidden reports whether //go:embed leaves out a file or folder of this name.
func hidden(name string) bool {
	return strings.HasPrefix(name, ".") || strings.HasPrefix(name, "_")
}

func add(zw *zip.Writer, src fs.FS, p string) error {
	f, err := src.Open(p)
	if err != nil {
		return fmt.Errorf("pack: %w", err)
	}
	defer f.Close()
	h := &zip.FileHeader{Name: p, Method: zip.Store, ModifiedDate: fixedDate}
	h.SetMode(0o444)
	dst, err := zw.CreateHeader(h)
	if err != nil {
		return fmt.Errorf("pack %s: %w", p, err)
	}
	if _, err := io.Copy(dst, f); err != nil {
		return fmt.Errorf("pack %s: %w", p, err)
	}
	return nil
}
