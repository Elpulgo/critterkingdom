//go:build packassets

package assets_test

import (
	"archive/zip"
	"bytes"
	"io/fs"
	"testing"

	"github.com/Elpulgo/critterkingdom/assets"
)

// These run with `go test -tags packassets ./assets` (make check).

func TestMount_ServesThePackAsFS(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.CreateHeader(&zip.FileHeader{Name: "critters.json", Method: zip.Store})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := w.Write([]byte(`{"critters":[]}`)); err != nil {
		t.Fatal(err)
	}
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}

	if _, err := fs.ReadFile(assets.FS, "critters.json"); err == nil {
		t.Fatal("FS reads a file before anything is mounted")
	}
	if err := assets.Mount([]byte("<!doctype html>404")); err == nil {
		t.Fatal("Mount succeeded for bytes that are not a pack")
	}
	if err := assets.Mount(buf.Bytes()); err != nil {
		t.Fatalf("Mount: %v", err)
	}
	got, err := fs.ReadFile(assets.FS, "critters.json")
	if err != nil || string(got) != `{"critters":[]}` {
		t.Fatalf("critters.json reads %q, %v after Mount", got, err)
	}
}
