package pngopt_test

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/tools/art/pngopt"
)

func writeFile(t *testing.T, file string, data []byte) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(file, data, 0o644); err != nil {
		t.Fatal(err)
	}
}

func readFile(t *testing.T, file string) []byte {
	t.Helper()
	data, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func TestOptimizeDir_RewritesOnlyPNGsThatShrink_KeepsListedPathsLossless_AndReportsBytesSaved(t *testing.T) {
	root := t.TempDir()
	blob := softBlob()
	stored := encode(t, blob, png.NoCompression) // thousands of colours, stored uncompressed

	grey := image.NewGray(image.Rect(0, 0, 64, 64)) // already as small as it gets
	for y := 0; y < 64; y++ {
		for x := 0; x < 64; x++ {
			grey.SetGray(x, y, color.Gray{Y: uint8(x*3 + y)})
		}
	}
	optimal := encode(t, grey, png.BestCompression)
	notes := []byte("not a png, never touched\n")

	shrink := filepath.Join(root, "sprites", "blob.png")
	listed := filepath.Join(root, "sprites", "keep", "blob.png")
	best := filepath.Join(root, "tiles", "grey.png")
	text := filepath.Join(root, "tiles", "notes.txt")
	writeFile(t, shrink, stored)
	writeFile(t, listed, stored)
	writeFile(t, best, optimal)
	writeFile(t, text, notes)

	list, err := pngopt.ParseLosslessList(strings.NewReader("# keep these\nsprites/keep/*.png\n"))
	if err != nil {
		t.Fatal(err)
	}
	var log bytes.Buffer
	res, err := pngopt.OptimizeDir(root, false, list, &log)
	if err != nil {
		t.Fatalf("OptimizeDir: %v", err)
	}

	gotShrink := readFile(t, shrink)
	if len(gotShrink) >= len(stored) {
		t.Errorf("blob.png is %d bytes, was %d; want it rewritten smaller", len(gotShrink), len(stored))
	}
	if n := colourCount(decodeNRGBA(t, gotShrink)); n > 256 {
		t.Errorf("blob.png has %d colours, want at most 256", n)
	}
	gotListed := readFile(t, listed)
	if len(gotListed) >= len(stored) {
		t.Errorf("listed blob.png is %d bytes, was %d; want it rewritten smaller", len(gotListed), len(stored))
	}
	if out := decodeNRGBA(t, gotListed); !bytes.Equal(out.Pix, blob.Pix) {
		t.Error("listed blob.png lost colours; a listed path must stay lossless")
	}
	if !bytes.Equal(readFile(t, best), optimal) {
		t.Error("grey.png changed although it could not shrink")
	}
	if !bytes.Equal(readFile(t, text), notes) {
		t.Error("notes.txt changed; only PNGs may be rewritten")
	}

	wantSaved := int64(2*len(stored) - len(gotShrink) - len(gotListed))
	if res.Files != 3 || res.Changed != 2 || res.Saved != wantSaved {
		t.Errorf("result = %+v, want 3 files, 2 changed, %d bytes saved", res, wantSaved)
	}
	if !strings.Contains(log.String(), shrink) || !strings.Contains(log.String(), listed) || strings.Contains(log.String(), best) {
		t.Errorf("log names the wrong files:\n%s", log.String())
	}

	again, err := pngopt.OptimizeDir(root, false, list, nil)
	if err != nil {
		t.Fatalf("second OptimizeDir: %v", err)
	}
	if again.Changed != 0 || again.Saved != 0 {
		t.Errorf("second run = %+v, want no file changed", again)
	}
	if !bytes.Equal(readFile(t, shrink), gotShrink) || !bytes.Equal(readFile(t, listed), gotListed) {
		t.Error("second run rewrote a file")
	}
}
