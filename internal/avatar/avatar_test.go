package avatar

import (
	"image/color"
	"slices"
	"testing"
)

func TestSpecies_AreFoxBunnyHedgehogInThatOrder(t *testing.T) {
	want := []string{"fox", "bunny", "hedgehog"}

	got := Species()

	if !slices.Equal(got, want) {
		t.Errorf("Species() = %v, want %v", got, want)
	}
}

func TestCleanName_TrimsCutsAtRuneLimitAndFallsBackToFirstPreset(t *testing.T) {
	tests := []struct {
		name  string
		typed string
		want  string
	}{
		{name: "spaces around a name are trimmed", typed: "  Måns  ", want: "Måns"},
		{name: "a name at the limit is kept whole", typed: "Åsa-Märta Öb", want: "Åsa-Märta Öb"},
		{name: "a longer name is cut to twelve letters with å, ä and ö intact", typed: "Ölmåäöåäöåäöxyz", want: "Ölmåäöåäöåäö"},
		{name: "a cut that ends on a space drops the space", typed: "Abcdefghijk lmnop", want: "Abcdefghijk"},
		{name: "an empty name becomes the first preset", typed: "", want: "Pip"},
		{name: "an all-space name becomes the first preset", typed: "  \t ", want: "Pip"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := CleanName(tc.typed)

			if got != tc.want {
				t.Errorf("CleanName(%q) = %q, want %q", tc.typed, got, tc.want)
			}
		})
	}
}

func TestCoat_UnknownIdsFromAnOldSaveFallBack(t *testing.T) {
	foxOrange := Swatch{ID: "orange", Fur: color.NRGBA{0xf7, 0x76, 0x22, 0xff}, Outline: color.NRGBA{0xbe, 0x4a, 0x2f, 0xff}}
	bunnyCream := Swatch{ID: "cream", Fur: color.NRGBA{0xea, 0xd4, 0xaa, 0xff}, Outline: color.NRGBA{0xc2, 0x85, 0x69, 0xff}}
	tests := []struct {
		name    string
		species string
		coat    string
		want    Swatch
	}{
		{name: "an unknown species is drawn as the fox in its first coat", species: "dragon", coat: "pink", want: foxOrange},
		{name: "an unknown coat gives the species' first coat", species: "bunny", coat: "#ff0000", want: bunnyCream},
		{name: "an empty coat gives the species' first coat", species: "bunny", coat: "", want: bunnyCream},
		{name: "a known coat is kept", species: "hedgehog", coat: "pink", want: Swatch{ID: "pink", Fur: color.NRGBA{0xf6, 0x75, 0x7a, 0xff}, Outline: color.NRGBA{0xb5, 0x50, 0x88, 0xff}}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := Coat(tc.species, tc.coat)

			if got != tc.want {
				t.Errorf("Coat(%q, %q) = %+v, want %+v", tc.species, tc.coat, got, tc.want)
			}
		})
	}
}
