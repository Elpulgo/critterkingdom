package packer_test

import (
	"bytes"
	"io/fs"
	"os"
	"slices"
	"testing"
	"testing/fstest"
	"time"

	"github.com/Elpulgo/critterkingdom/assets"
	"github.com/Elpulgo/critterkingdom/tools/pack/packer"
)

func writePack(t *testing.T, src fs.FS) []byte {
	t.Helper()
	var buf bytes.Buffer
	if _, err := packer.Write(&buf, src); err != nil {
		t.Fatalf("Write: %v", err)
	}
	return buf.Bytes()
}

// filePaths lists every regular file in fsys.
func filePaths(t *testing.T, fsys fs.FS) []string {
	t.Helper()
	var paths []string
	err := fs.WalkDir(fsys, ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !d.IsDir() {
			paths = append(paths, p)
		}
		return nil
	})
	if err != nil {
		t.Fatalf("walk: %v", err)
	}
	return paths
}

// packTime is the one date every file in a pack carries, whenever it is written.
var packTime = time.Date(1980, time.January, 1, 0, 0, 0, 0, time.UTC)

func TestPack_HoldsTheShippedFilesByteForByteAndIsTheSameEveryRun(t *testing.T) {
	src := fstest.MapFS{
		"critters.json":          {Data: []byte(`{"critters":[]}`)},
		"fonts/Fredoka.ttf":      {Data: []byte("font bytes")},
		"maps/village.tmj":       {Data: []byte(`{"width":2}`)},
		"maps/.DS_Store":         {Data: []byte("finder junk")},
		"data/strings/sv.json":   {Data: []byte(`{"hej":"hej"}`)},
		"sprites/_draft.png":     {Data: []byte("draft")},
		"sprites/.cache/a.png":   {Data: []byte("cached")},
		"sprites/npcs/owl/a.png": {Data: []byte{0x89, 'P', 'N', 'G', 0, 1, 2}},
		"tiles/grass.png":        {Data: []byte("grass")},
		"audio/music/cave.ogg":   {Data: []byte("music")},
		"audio/sfx/pop.ogg":      {Data: []byte("pop")},
		"audio/voices/owl.ogg":   {Data: []byte("not shipped")},
		"embed.go":               {Data: []byte("package assets")},
		"README.md":              {Data: []byte("not shipped")},
	}
	want := []string{
		"audio/music/cave.ogg",
		"audio/sfx/pop.ogg",
		"critters.json",
		"data/strings/sv.json",
		"fonts/Fredoka.ttf",
		"maps/village.tmj",
		"sprites/npcs/owl/a.png",
		"tiles/grass.png",
	}

	pack := writePack(t, src)
	files, err := assets.OpenPack(pack)
	if err != nil {
		t.Fatalf("OpenPack: %v", err)
	}

	if got := filePaths(t, files); !slices.Equal(got, want) {
		t.Fatalf("pack holds %q, want %q", got, want)
	}
	for _, p := range want {
		got, err := fs.ReadFile(files, p)
		if err != nil {
			t.Fatalf("read %s: %v", p, err)
		}
		if !bytes.Equal(got, src[p].Data) {
			t.Errorf("%s reads back %q, want %q", p, got, src[p].Data)
		}
		info, err := fs.Stat(files, p)
		if err != nil {
			t.Fatalf("stat %s: %v", p, err)
		}
		if !info.ModTime().Equal(packTime) {
			t.Errorf("%s is dated %v, want the fixed %v", p, info.ModTime(), packTime)
		}
	}
	entries, err := fs.ReadDir(files, "maps")
	if err != nil {
		t.Fatalf("ReadDir maps: %v", err)
	}
	if len(entries) != 1 || entries[0].Name() != "village.tmj" {
		t.Errorf("ReadDir maps = %v, want only village.tmj", entries)
	}
	if again := writePack(t, src); !bytes.Equal(again, pack) {
		t.Error("a second pack of the same files has different bytes")
	}
}

func TestPack_OfTheAssetsFolderHoldsExactlyTheEmbeddedFiles(t *testing.T) {
	files, err := assets.OpenPack(writePack(t, os.DirFS("../../../assets")))
	if err != nil {
		t.Fatalf("OpenPack: %v", err)
	}
	got, want := filePaths(t, files), filePaths(t, assets.FS)
	if !slices.Equal(got, want) {
		t.Errorf("pack and embed differ:\nonly in pack: %q\nonly embedded: %q", missing(got, want), missing(want, got))
	}
}

// missing lists the paths of a that b lacks.
func missing(a, b []string) []string {
	var out []string
	for _, p := range a {
		if !slices.Contains(b, p) {
			out = append(out, p)
		}
	}
	return out
}

func TestPack_MissingRootIsAnError(t *testing.T) {
	src := fstest.MapFS{"critters.json": {Data: []byte("{}")}}
	if _, err := packer.Write(&bytes.Buffer{}, src); err == nil {
		t.Fatal("Write succeeded for an assets folder without fonts, maps and the rest")
	}
}
