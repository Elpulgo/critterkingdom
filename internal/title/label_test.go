package title_test

import (
	"testing"

	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/avatar"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/title"
)

// Every species' name, in Swedish and English, fits the narrow species
// buttons of the phone's twelve-species grid at the smallest size the title
// shrinks a species' name to, so no name sticks out of its button.
func TestSpeciesLabel_EveryNameFitsItsButtonOnThePhonesTwelveSpeciesGridAtTheSmallestLabelSize(t *testing.T) {
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatal(err)
	}
	tables, err := assets.LoadStringTables()
	if err != nil {
		t.Fatal(err)
	}
	for _, u := range []float64{1, 2} {
		p := title.Layout(667*u, 375*u, u, title.Species, title.Counts{Species: 12})
		var area float64
		for _, b := range p.Buttons {
			if b.Kind == title.ButtonSpecies {
				r := title.SpeciesLabelArea(b.Rect, u)
				area = r.Max.X - r.Min.X
				break
			}
		}
		face := engine.NewFace(font, title.MinSpeciesLabelSize*u, title.LabelWeight)
		for lang, table := range tables {
			for _, id := range avatar.Species() {
				name, ok := table["ui.title.species."+id]
				if !ok {
					t.Errorf("%s has no name for species %s", lang, id)
					continue
				}
				if w := text.Advance(name, face); w > area {
					t.Errorf("at unit %v the %s name %q of %s is %.1f px wide, more than the %.1f px label area", u, lang, name, id, w, area)
				}
			}
		}
	}
}
