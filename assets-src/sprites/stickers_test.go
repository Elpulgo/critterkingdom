package sprites_test

import (
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
)

// stickerBorderColour and minStickerBorder are the Art Bible's sticker
// border: white, at least 4 CSS px (8 drawing px) wide.
const (
	stickerBorderColour = "#ffffff"
	minStickerBorder    = 8
)

// hasStickerBorder reports whether the SVG in r has an element stroked in
// stickerBorderColour at least minStickerBorder px wide, set either as
// attributes or in a style attribute (Inkscape writes the latter).
func hasStickerBorder(r io.Reader) (bool, error) {
	dec := xml.NewDecoder(r)
	for {
		tok, err := dec.Token()
		if errors.Is(err, io.EOF) {
			return false, nil
		}
		if err != nil {
			return false, fmt.Errorf("decode svg: %w", err)
		}
		start, ok := tok.(xml.StartElement)
		if !ok {
			continue
		}
		props := make(map[string]string)
		for _, a := range start.Attr {
			if a.Name.Space != "" {
				continue
			}
			if a.Name.Local != "style" {
				props[a.Name.Local] = strings.TrimSpace(a.Value)
				continue
			}
			for _, decl := range strings.Split(a.Value, ";") {
				if prop, val, ok := strings.Cut(decl, ":"); ok {
					props[strings.TrimSpace(prop)] = strings.TrimSpace(val)
				}
			}
		}
		width, err := strconv.ParseFloat(props["stroke-width"], 64)
		if strings.EqualFold(props["stroke"], stickerBorderColour) && err == nil && width >= minStickerBorder {
			return true, nil
		}
	}
}

func TestStickers_EveryStickerHasAWhiteBorder(t *testing.T) {
	for _, art := range uiArt {
		if !strings.HasPrefix(art.path, "stickers/") {
			continue
		}
		t.Run(art.path, func(t *testing.T) {
			f, err := os.Open(filepath.FromSlash(art.path))
			if err != nil {
				t.Fatal(err)
			}
			defer f.Close()

			ok, err := hasStickerBorder(f)
			if err != nil {
				t.Fatal(err)
			}
			if !ok {
				t.Errorf("no %s stroke of %d px or more; a sticker needs its white sticker border", stickerBorderColour, minStickerBorder)
			}
		})
	}
}

func TestStickers_AStickerWithoutTheWhiteBorderIsRejected(t *testing.T) {
	tests := []struct {
		name   string
		border string
		want   bool
	}{
		{
			name:   "a white border of exactly 8 px passes",
			border: `<rect x="14" y="14" width="164" height="164" rx="44" fill="#63c74d" stroke="#ffffff" stroke-width="8"/>`,
			want:   true,
		},
		{
			name:   "a white border set in a style attribute, as Inkscape saves it, passes",
			border: `<rect x="14" y="14" width="164" height="164" rx="44" style="fill:#63c74d;stroke:#FFFFFF;stroke-width:12"/>`,
			want:   true,
		},
		{
			name:   "a white border thinner than 8 px is rejected",
			border: `<rect x="14" y="14" width="164" height="164" rx="44" fill="#63c74d" stroke="#ffffff" stroke-width="6"/>`,
		},
		{
			name:   "a thick border in pale grey instead of white is rejected",
			border: `<rect x="14" y="14" width="164" height="164" rx="44" fill="#63c74d" stroke="#c0cbdc" stroke-width="12"/>`,
		},
		{
			name:   "a sticker with no border at all is rejected",
			border: `<rect x="14" y="14" width="164" height="164" rx="44" fill="#63c74d"/>`,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			svg := `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192">` +
				tc.border + `<circle cx="96" cy="96" r="40" fill="#f77622" stroke="#be4a2f" stroke-width="8"/></svg>`

			got, err := hasStickerBorder(strings.NewReader(svg))
			if err != nil {
				t.Fatal(err)
			}
			if got != tc.want {
				t.Fatalf("hasStickerBorder = %v, want %v", got, tc.want)
			}
		})
	}
}

// speciesWithoutStickers returns a problem naming each species that has no
// sticker at dir/<species id>.svg.
func speciesWithoutStickers(dir string, species []critter.Species) []string {
	var problems []string
	for _, sp := range species {
		if _, err := os.Stat(filepath.Join(dir, sp.ID+".svg")); err != nil {
			problems = append(problems, fmt.Sprintf("species %q has no sticker at stickers/%s.svg", sp.ID, sp.ID))
		}
	}
	return problems
}

func TestStickers_EveryCritterSpeciesHasASticker(t *testing.T) {
	data, err := os.ReadFile("../../assets/critters.json")
	if err != nil {
		t.Fatal(err)
	}
	species, err := critter.LoadSpecies(data)
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range speciesWithoutStickers("stickers", species) {
		t.Error(p)
	}
}

func TestStickers_ASpeciesWithoutAStickerIsReportedByID(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "frog.svg"), []byte(`<svg/>`), 0o644); err != nil {
		t.Fatal(err)
	}
	species := []critter.Species{
		{ID: "frog", Sprite: "critters/frog"},
		{ID: "newt", Sprite: "critters/newt"},
	}

	problems := speciesWithoutStickers(dir, species)

	want := `species "newt" has no sticker at stickers/newt.svg`
	if len(problems) != 1 || problems[0] != want {
		t.Fatalf("problems = %q, want only %q", problems, want)
	}
}
