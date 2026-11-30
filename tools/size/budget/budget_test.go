package budget_test

import (
	"errors"
	"math/rand"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/tools/size/budget"
)

// writeFile writes data to name under dir, making its folders.
func writeFile(t *testing.T, dir, name string, data []byte) {
	t.Helper()
	p := filepath.Join(dir, filepath.FromSlash(name))
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, data, 0o644); err != nil {
		t.Fatal(err)
	}
}

// noise returns n seeded random bytes, which gzip cannot shrink.
func noise(seed int64, n int) []byte {
	b := make([]byte, n)
	rand.New(rand.NewSource(seed)).Read(b)
	return b
}

func TestBundle_ThatDoesNotCompressAndIsOverBudget_IsRejectedNamingTheTotal(t *testing.T) {
	dir := t.TempDir()
	writeFile(t, dir, "main.wasm", noise(1, 3000))
	writeFile(t, dir, "assets/sound.ogg", noise(2, 3000))

	r, err := budget.Measure(dir)
	if err != nil {
		t.Fatalf("Measure: %v", err)
	}
	// Random bytes gain gzip's header and framing rather than shrinking.
	if r.Gzip < 6000 {
		t.Fatalf("gzipped total = %d, want at least the 6000 raw bytes", r.Gzip)
	}

	err = budget.Check(r, 5000)
	if !errors.Is(err, budget.ErrOverBudget) {
		t.Fatalf("Check = %v, want an over-budget error", err)
	}
	for _, want := range []string{strconv.FormatInt(r.Gzip, 10), "5000"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error %q does not name %s", err, want)
		}
	}
}

func TestBundle_OverBudgetRawButUnderOnceGzipped_IsAccepted(t *testing.T) {
	dir := t.TempDir()
	writeFile(t, dir, "index.html", []byte(strings.Repeat("<p>critter</p>\n", 1000)))
	writeFile(t, dir, "data/zeros.bin", make([]byte, 20000))

	r, err := budget.Measure(dir)
	if err != nil {
		t.Fatalf("Measure: %v", err)
	}
	if r.Raw != 35000 {
		t.Errorf("raw total = %d, want 35000", r.Raw)
	}
	if len(r.Files) != 2 || r.Files[0].Path != "data/zeros.bin" || r.Files[1].Path != "index.html" {
		t.Errorf("files = %+v, want data/zeros.bin and index.html", r.Files)
	}
	if err := budget.Check(r, 5000); err != nil {
		t.Errorf("Check of %d raw, %d gzipped bytes against 5000 = %v, want nil", r.Raw, r.Gzip, err)
	}
}

func TestBundle_MissingOrEmptyFolder_IsAnErrorNotAPass(t *testing.T) {
	empty := t.TempDir()
	onlyFolders := t.TempDir()
	if err := os.MkdirAll(filepath.Join(onlyFolders, "icons", "big"), 0o755); err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		name string
		dir  string
	}{
		{"missing", filepath.Join(t.TempDir(), "web")},
		{"empty", empty},
		{"only empty subfolders", onlyFolders},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if r, err := budget.Measure(tc.dir); err == nil {
				t.Errorf("Measure(%s) = %+v, nil; want an error", tc.name, r)
			}
		})
	}
}
