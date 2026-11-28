// Package minigame holds the mini-games shown as overlays over the world,
// such as Snack Time. The rules live in internal/critter; this package adds
// what the player sees and how they answer: layout, input, reactions and
// sounds.
package minigame

import "github.com/Elpulgo/critterkingdom/internal/geom"

// Snack Time sizes, in CSS pixels. They are multiplied by the unit (screen
// pixels per CSS pixel) so the panel has the same physical size on every
// screen. The panel is 304 CSS pixels wide, so it fits a 320 CSS pixel wide
// phone held upright.
const (
	// snackIcon is the side of a snack icon's square: well over 64 CSS
	// pixels, the smallest touch target small fingers hit reliably.
	snackIcon = 80
	// snackGap is the space between two snack icons.
	snackGap = 16
	// snackPadding is the gap inside the panel around its rows.
	snackPadding = 16
	// snackNameHeight is the row the species name sits in.
	snackNameHeight = 32
	// snackTriesHeight is the row the tries pips sit in, between the name
	// and the icons.
	snackTriesHeight = 24
	// snackPanelWidth fits three icons, the gaps between them and padding.
	snackPanelWidth = 2*snackPadding + snackChoices*snackIcon + (snackChoices-1)*snackGap
	// snackPanelHeight fits the name, the tries and the icons, and padding.
	snackPanelHeight = 2*snackPadding + snackNameHeight + snackTriesHeight + snackIcon
)

// snackChoices is how many snacks Snack Time offers.
const snackChoices = 3

// SnackTimeLayout is where the parts of the Snack Time overlay go, in
// screen pixels.
type SnackTimeLayout struct {
	// Panel is the card in the middle of the screen that holds the rest.
	Panel geom.Rect
	// Name is the row for the species name, across the top of the panel.
	Name geom.Rect
	// Tries is the row for the tries pips, under the name.
	Tries geom.Rect
	// Icons are the three snack icons, left to right, along the bottom of
	// the panel.
	Icons [snackChoices]geom.Rect
}

// LayoutSnackTime places the Snack Time overlay in the middle of a screen
// screenW by screenH screen pixels, with unit screen pixels per CSS pixel.
func LayoutSnackTime(screenW, screenH, unit float64) SnackTimeLayout {
	u := unit
	if u <= 0 {
		u = 1
	}
	w, h := snackPanelWidth*u, snackPanelHeight*u
	panel := geom.Rect{Min: geom.Vec{X: (screenW - w) / 2, Y: (screenH - h) / 2}}
	panel.Max = geom.Vec{X: panel.Min.X + w, Y: panel.Min.Y + h}

	inner := panel.Inset(snackPadding * u)
	name := geom.Rect{
		Min: inner.Min,
		Max: geom.Vec{X: inner.Max.X, Y: inner.Min.Y + snackNameHeight*u},
	}
	tries := geom.Rect{
		Min: geom.Vec{X: inner.Min.X, Y: name.Max.Y},
		Max: geom.Vec{X: inner.Max.X, Y: name.Max.Y + snackTriesHeight*u},
	}
	l := SnackTimeLayout{Panel: panel, Name: name, Tries: tries}
	for i := range l.Icons {
		x := inner.Min.X + float64(i)*(snackIcon+snackGap)*u
		l.Icons[i] = geom.Rect{
			Min: geom.Vec{X: x, Y: tries.Max.Y},
			Max: geom.Vec{X: x + snackIcon*u, Y: tries.Max.Y + snackIcon*u},
		}
	}
	return l
}
