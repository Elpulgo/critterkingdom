package content_test

import (
	"image"
	_ "image/png" // registers the PNG decoder for image.DecodeConfig
	"io/fs"
	"path"
	"strings"
	"testing"

	embedded "github.com/Elpulgo/critterkingdom/assets"
)

// decodedArtBudget is the most memory, in bytes, the embedded art may take
// once every PNG is decoded to RGBA (width × height × 4). The game must stay
// under about 300 MB on iOS, and decoded art is the largest part of it that
// grows with content: about 29 MB at M7, which leaves room for M8.
const decodedArtBudget = 64_000_000

func TestShippedArt_DecodesWithinTheMemoryBudget(t *testing.T) {
	var total int64
	var count int
	err := fs.WalkDir(embedded.FS, ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() || !strings.EqualFold(path.Ext(p), ".png") {
			return nil
		}
		f, err := embedded.FS.Open(p)
		if err != nil {
			return err
		}
		defer f.Close()
		cfg, _, err := image.DecodeConfig(f)
		if err != nil {
			t.Errorf("read the size of %s: %v", p, err)
			return nil
		}
		total += int64(cfg.Width) * int64(cfg.Height) * 4
		count++
		return nil
	})
	if err != nil {
		t.Fatalf("walk embedded files: %v", err)
	}
	if count == 0 {
		t.Fatal("found no embedded PNGs, so there is nothing to budget")
	}
	if total > decodedArtBudget {
		t.Errorf("the %d embedded PNGs decode to %d bytes, over the %d byte budget by %d; shrink or drop art, or fetch it at runtime (PLAN §4.3)",
			count, total, decodedArtBudget, total-decodedArtBudget)
	}
	t.Logf("the %d embedded PNGs decode to %d bytes, %.1f%% of the %d byte budget",
		count, total, float64(total)*100/decodedArtBudget, decodedArtBudget)
}
