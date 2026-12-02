package title_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/avatar"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/title"
)

// screens are the phone-landscape and tablet sizes, in CSS pixels, at both
// units the title must work on.
var screens = []struct {
	name       string
	cssW, cssH float64
	unit       float64
}{
	{"phone landscape at unit 1", 667, 375, 1},
	{"phone landscape at unit 2", 667, 375, 2},
	{"tablet at unit 1", 1024, 768, 1},
	{"tablet at unit 2", 1024, 768, 2},
}

// counts is what the choice screens offer today.
func counts() title.Counts {
	return title.Counts{
		Species: len(avatar.Species()),
		Coats:   len(avatar.Coats(avatar.Fox)),
		Names:   len(avatar.PresetNames()),
	}
}

func size(r geom.Rect) (w, h float64) { return r.Max.X - r.Min.X, r.Max.Y - r.Min.Y }

func overlap(a, b geom.Rect) bool {
	return a.Min.X < b.Max.X && b.Min.X < a.Max.X && a.Min.Y < b.Max.Y && b.Min.Y < a.Max.Y
}

func TestLayout_EveryButtonIsABigTouchTargetOnScreenAndApart(t *testing.T) {
	// want is how many buttons of each kind each screen has: 4 species,
	// 4 coats and 8 preset names come from avatar.
	pages := []struct {
		name   string
		screen title.Screen
		want   map[title.Kind]int
	}{
		{"home", title.Home, map[title.Kind]int{title.ButtonContinue: 1, title.ButtonSlot: 3, title.ButtonFlag: 2}},
		{"slots", title.Slots, map[title.Kind]int{title.ButtonSlot: 3, title.ButtonFlag: 2}},
		{"species", title.Species, map[title.Kind]int{title.ButtonSpecies: 12, title.ButtonBack: 1}},
		{"colour", title.Colour, map[title.Kind]int{title.ButtonCoat: 4, title.ButtonBack: 1}},
		{"name", title.Name, map[title.Kind]int{title.ButtonName: 8, title.ButtonTypeName: 1, title.ButtonBack: 1}},
	}
	for _, sc := range screens {
		for _, pg := range pages {
			t.Run(sc.name+"/"+pg.name, func(t *testing.T) {
				screenW, screenH := sc.cssW*sc.unit, sc.cssH*sc.unit
				least := 64 * sc.unit

				p := title.Layout(screenW, screenH, sc.unit, pg.screen, counts())

				checkBigOnScreenAndApart(t, p, pg.want, screenW, screenH, least)
			})
		}
	}
}

func TestLayout_TwelveSpeciesAreBigTouchTargetsOnScreenAndApart(t *testing.T) {
	want := map[title.Kind]int{title.ButtonSpecies: 12, title.ButtonBack: 1}
	for _, sc := range screens {
		t.Run(sc.name, func(t *testing.T) {
			screenW, screenH := sc.cssW*sc.unit, sc.cssH*sc.unit

			p := title.Layout(screenW, screenH, sc.unit, title.Species, title.Counts{Species: 12})

			checkBigOnScreenAndApart(t, p, want, screenW, screenH, 64*sc.unit)
		})
	}
}

// checkBigOnScreenAndApart checks that p has want buttons of each kind and
// no others, and that every button is at least least screen px each way,
// on the screenW by screenH screen and clear of every other button.
func checkBigOnScreenAndApart(t *testing.T, p title.Page, want map[title.Kind]int, screenW, screenH, least float64) {
	t.Helper()
	got := map[title.Kind]int{}
	for _, b := range p.Buttons {
		got[b.Kind]++
	}
	if len(got) != len(want) {
		t.Errorf("button kinds %v, want %v", got, want)
	}
	for k, n := range want {
		if got[k] != n {
			t.Errorf("%d buttons of kind %d, want %d", got[k], k, n)
		}
	}
	for i, b := range p.Buttons {
		r := b.Rect
		if w, h := size(r); w < least || h < least {
			t.Errorf("button %d (kind %d) is %.0fx%.0f screen px, want at least %.0f each way", i, b.Kind, w, h, least)
		}
		if r.Min.X < 0 || r.Min.Y < 0 || r.Max.X > screenW || r.Max.Y > screenH {
			t.Errorf("button %d (kind %d) at %v is off the %.0fx%.0f screen", i, b.Kind, r, screenW, screenH)
		}
		for j := i + 1; j < len(p.Buttons); j++ {
			if o := p.Buttons[j]; overlap(r, o.Rect) {
				t.Errorf("button %d (kind %d) at %v overlaps button %d (kind %d) at %v", i, b.Kind, r, j, o.Kind, o.Rect)
			}
		}
	}
}

func TestPageSteer_UpAndDownMoveARowOnTheSpeciesGrid_OtherwiseOneButton(t *testing.T) {
	var (
		up    = geom.Vec{Y: -1}
		down  = geom.Vec{Y: 1}
		left  = geom.Vec{X: -1}
		right = geom.Vec{X: 1}
	)
	const phoneW, phoneH, tabletW, tabletH = 667, 375, 1024, 768
	// Twelve species are 6 by 2 on the phone and 4 by 3 on the tablet;
	// eleven leave a last row of three on the tablet. Back follows the
	// species in highlight order.
	cases := []struct {
		name    string
		w, h    float64
		screen  title.Screen
		species int
		from    int
		move    geom.Vec
		want    int
	}{
		{"down from the first species on the phone lands on the one below it", phoneW, phoneH, title.Species, 12, 0, down, 6},
		{"down from the first species on the tablet lands on the one below it", tabletW, tabletH, title.Species, 12, 0, down, 4},
		{"up from the top row wraps to the bottom row", tabletW, tabletH, title.Species, 12, 1, up, 9},
		{"down from the bottom row wraps to the top row", tabletW, tabletH, title.Species, 12, 10, down, 2},
		{"down into a short last row lands on its last button", tabletW, tabletH, title.Species, 11, 7, down, 10},
		{"right at a row's end steps to the next row's first species", tabletW, tabletH, title.Species, 12, 3, right, 4},
		{"left from the first species wraps to Back", tabletW, tabletH, title.Species, 12, 0, left, 12},
		{"down from Back steps on to the first species", tabletW, tabletH, title.Species, 12, 12, down, 0},
		{"down on Home steps to the next button", tabletW, tabletH, title.Home, 12, 0, down, 1},
		{"down on Slots steps to the next button", tabletW, tabletH, title.Slots, 12, 0, down, 1},
		{"down on Colour steps to the next button", tabletW, tabletH, title.Colour, 12, 0, down, 1},
		{"up on Name from the first name wraps to Back", tabletW, tabletH, title.Name, 12, 0, up, 9},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			c := counts()
			c.Species = tc.species
			p := title.Layout(tc.w, tc.h, 1, tc.screen, c)

			if got := p.Steer(tc.from, tc.move); got != tc.want {
				t.Errorf("Steer(%d, %v) = %d, want %d", tc.from, tc.move, got, tc.want)
			}
		})
	}
}

func TestLayout_ContinueIsTheBiggestButtonOnHome_AtLeastTwiceASlot(t *testing.T) {
	for _, sc := range screens {
		t.Run(sc.name, func(t *testing.T) {
			p := title.Layout(sc.cssW*sc.unit, sc.cssH*sc.unit, sc.unit, title.Home, counts())

			var cont float64
			biggestOther, biggestSlot := 0.0, 0.0
			for _, b := range p.Buttons {
				w, h := size(b.Rect)
				switch b.Kind {
				case title.ButtonContinue:
					cont = w * h
				case title.ButtonSlot:
					biggestSlot = max(biggestSlot, w*h)
					biggestOther = max(biggestOther, w*h)
				default:
					biggestOther = max(biggestOther, w*h)
				}
			}
			if cont == 0 {
				t.Fatal("Home has no Continue button")
			}
			if cont <= biggestOther {
				t.Errorf("Continue is %.0f px², not bigger than another button at %.0f px²", cont, biggestOther)
			}
			if cont < 2*biggestSlot {
				t.Errorf("Continue is %.0f px², want at least twice the slot's %.0f px²", cont, biggestSlot)
			}
		})
	}
}
