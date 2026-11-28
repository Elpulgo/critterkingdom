package assets

import (
	"errors"
	"io/fs"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/Elpulgo/critterkingdom/internal/anim"
)

func TestLoadCharacterImagesReportsMissingPart(t *testing.T) {
	layout, err := anim.ParseLayout([]byte(`{"views":{"down":{"parts":[{"name":"head","image":"down_head.png"}]}}}`))
	if err != nil {
		t.Fatal(err)
	}

	_, err = loadCharacterImages(fstest.MapFS{}, anim.Character{Sprite: "critters/fox", Layout: layout})
	if !errors.Is(err, fs.ErrNotExist) || !strings.Contains(err.Error(), "sprites/critters/fox/down_head.png") {
		t.Fatalf("missing image error = %v; want missing path", err)
	}
}

func TestLoadCharacterImagesReportsInvalidPNG(t *testing.T) {
	layout, err := anim.ParseLayout([]byte(`{"views":{"down":{"parts":[{"name":"head","image":"down_head.png"}]}}}`))
	if err != nil {
		t.Fatal(err)
	}
	files := fstest.MapFS{"sprites/critters/fox/down_head.png": &fstest.MapFile{Data: []byte("not a PNG")}}
	_, err = loadCharacterImages(files, anim.Character{Sprite: "critters/fox", Layout: layout})
	if err == nil || !strings.Contains(err.Error(), "decode sprites/critters/fox/down_head.png") {
		t.Fatalf("invalid image error = %v; want decode error naming the path", err)
	}
}
