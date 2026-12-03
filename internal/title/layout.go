package title

import (
	"math"

	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/save"
)

// Title sizes, in CSS pixels. They are multiplied by the unit (screen pixels
// per CSS pixel) so a button has the same physical size on every screen.
// Every button is at least 64 CSS pixels each way, the smallest touch target
// small fingers hit reliably, on screens of 667 by 375 CSS pixels and up.
const (
	// margin is the gap between the buttons and the screen edges.
	margin = 12
	// gap is the space between two buttons.
	gap = 12
	// barHeight is the top bar holding Back, the heading and the flags.
	barHeight = 64
	// backWidth is the Back button in the top left corner.
	backWidth = 72
	// flagWidth is a flag button in the top right corner.
	flagWidth = 80

	// continueMaxW and continueMaxH are the huge Continue button at most.
	continueMaxW = 520
	continueMaxH = 220
	// homeSlotW and homeSlotH are a slot button under Continue at most.
	homeSlotW = 160
	homeSlotH = 96
	// bigChoice is a slot or species button at most, on its own screen.
	bigChoice = 200
	// coatSize is a coat swatch at most.
	coatSize = 140
	// nameW and nameH are a preset name button at most.
	nameW = 160
	nameH = 72
	// typeNameW is the type-a-name button at most; it is nameH high.
	typeNameW = 240
)

// FlagCount is the number of language flags on Home and Slots.
const FlagCount = 2

// Kind says what a button does.
type Kind int

const (
	// ButtonContinue is the huge Continue button on Home.
	ButtonContinue Kind = iota
	// ButtonSlot is a save slot; Button.Index 0 is slot 1.
	ButtonSlot
	// ButtonSpecies is one species, in the order of Counts.Species.
	ButtonSpecies
	// ButtonCoat is one coat, in the order of Counts.Coats.
	ButtonCoat
	// ButtonName is one preset name, in the order of Counts.Names.
	ButtonName
	// ButtonTypeName opens typing a name of one's own.
	ButtonTypeName
	// ButtonBack steps one screen towards Home.
	ButtonBack
	// ButtonFlag is a language flag; Button.Index counts from the left.
	ButtonFlag
)

// Button is one touch target, in screen pixels.
type Button struct {
	Kind Kind
	// Index is the button's place among the buttons of its kind, from 0.
	Index int
	Rect  geom.Rect
}

// Counts is how many species, coats and preset names the choice screens
// offer.
type Counts struct {
	Species, Coats, Names int
}

// Page is where everything on one title screen goes, in screen pixels.
type Page struct {
	// Heading is the top bar between Back and the flags, for the logo or the
	// screen's heading. It is not a button.
	Heading geom.Rect
	// Buttons are the screen's buttons in highlight order: the main buttons
	// first (Continue before the slots on Home), then Back and the flags.
	Buttons []Button

	// rows is the grid Steer moves up and down by rows: its first n
	// buttons in rows of cols. It is zero on screens steered one button at
	// a time.
	rows struct{ n, cols int }
}

// Layout places the buttons of screen on a screen screenW by screenH screen
// pixels, with unit screen pixels per CSS pixel. counts says how many
// species, coat and preset name buttons the choice screens get.
func Layout(screenW, screenH, unit float64, screen Screen, counts Counts) Page {
	u := unit
	if u <= 0 {
		u = 1
	}
	// Lay out in CSS pixels and scale to screen pixels at the end.
	w, h := screenW/u, screenH/u
	l := cssLayout(w, h, screen, counts)
	for i := range l.Buttons {
		l.Buttons[i].Rect = scale(l.Buttons[i].Rect, u)
	}
	l.Heading = scale(l.Heading, u)
	return l
}

func cssLayout(w, h float64, screen Screen, counts Counts) Page {
	bar := geom.Rect{Min: geom.Vec{X: margin, Y: margin}, Max: geom.Vec{X: w - margin, Y: margin + barHeight}}
	area := geom.Rect{Min: geom.Vec{X: margin, Y: bar.Max.Y + gap}, Max: geom.Vec{X: w - margin, Y: h - margin}}

	var p Page
	hasFlags := screen == Home || screen == Slots
	switch screen {
	case Home:
		p.Buttons = home(area)
	case Slots:
		p.Buttons = grid(ButtonSlot, save.SlotCount, area, bigChoice, bigChoice)
	case Species:
		var cols int
		p.Buttons, cols = gridCols(ButtonSpecies, counts.Species, area, bigChoice, bigChoice)
		p.rows.n, p.rows.cols = len(p.Buttons), cols
	case Colour:
		p.Buttons = grid(ButtonCoat, counts.Coats, area, coatSize, coatSize)
	case Name:
		p.Buttons = names(area, counts.Names)
	}

	p.Heading = bar
	if screen != Home && screen != Slots {
		back := geom.Rect{Min: bar.Min, Max: geom.Vec{X: bar.Min.X + backWidth, Y: bar.Max.Y}}
		p.Buttons = append(p.Buttons, Button{Kind: ButtonBack, Rect: back})
		p.Heading.Min.X = back.Max.X + gap
	}
	if hasFlags {
		x := bar.Max.X - FlagCount*flagWidth - (FlagCount-1)*gap
		for i := range FlagCount {
			r := geom.Rect{Min: geom.Vec{X: x, Y: bar.Min.Y}, Max: geom.Vec{X: x + flagWidth, Y: bar.Max.Y}}
			p.Buttons = append(p.Buttons, Button{Kind: ButtonFlag, Index: i, Rect: r})
			x += flagWidth + gap
		}
		p.Heading.Max.X = bar.Max.X - FlagCount*flagWidth - FlagCount*gap
	}
	return p
}

// home places Continue above a row of the three slots, the pair centred in
// area. The slot row takes at most a third of the height, so Continue stays
// the biggest button.
func home(area geom.Rect) []Button {
	aw, ah := area.Max.X-area.Min.X, area.Max.Y-area.Min.Y
	slotsH := math.Min(homeSlotH, (ah-gap)/3)
	contW := math.Min(continueMaxW, aw)
	contH := math.Min(continueMaxH, ah-gap-slotsH)

	top := area.Min.Y + (ah-contH-gap-slotsH)/2
	cx := (area.Min.X + area.Max.X) / 2
	cont := geom.Rect{
		Min: geom.Vec{X: cx - contW/2, Y: top},
		Max: geom.Vec{X: cx + contW/2, Y: top + contH},
	}
	slotArea := geom.Rect{
		Min: geom.Vec{X: area.Min.X, Y: cont.Max.Y + gap},
		Max: geom.Vec{X: area.Max.X, Y: cont.Max.Y + gap + slotsH},
	}
	out := []Button{{Kind: ButtonContinue, Rect: cont}}
	return append(out, grid(ButtonSlot, save.SlotCount, slotArea, homeSlotW, homeSlotH)...)
}

// names places the preset names in a grid with the type-a-name button
// centred under it, the pair centred in area.
func names(area geom.Rect, n int) []Button {
	aw, ah := area.Max.X-area.Min.X, area.Max.Y-area.Min.Y
	typeW := math.Min(typeNameW, aw)
	typeH := math.Min(nameH, ah)

	gridArea := area
	gridArea.Max.Y -= typeH + gap
	out := grid(ButtonName, n, gridArea, nameW, nameH)

	// Pull the type-a-name button up under the grid when the grid is
	// shorter than its area, and centre the pair.
	gridBottom := gridArea.Min.Y
	if len(out) > 0 {
		gridBottom = out[len(out)-1].Rect.Max.Y + gap
	}
	shift := (area.Max.Y - (gridBottom + typeH)) / 2
	for i := range out {
		out[i].Rect.Min.Y += shift
		out[i].Rect.Max.Y += shift
	}
	cx := (area.Min.X + area.Max.X) / 2
	top := gridBottom + shift
	return append(out, Button{Kind: ButtonTypeName, Rect: geom.Rect{
		Min: geom.Vec{X: cx - typeW/2, Y: top},
		Max: geom.Vec{X: cx + typeW/2, Y: top + typeH},
	}})
}

// Steer returns the button the highlight goes to from button i when Move
// is pushed to move. Right steps to the next button and left to the one
// before; up and down do the same on most screens. On the Species screen,
// up and down move one row of the species grid instead, keeping the column:
// up from the top row goes to the bottom row and down from the bottom row
// to the top, and a column the short last row does not reach lands on that
// row's last button. Every step wraps round.
func (p Page) Steer(i int, move geom.Vec) int {
	n := len(p.Buttons)
	if n == 0 || move.IsZero() {
		return i
	}
	if g := p.rows; move.X == 0 && g.cols > 0 && i >= 0 && i < g.n {
		rows := (g.n + g.cols - 1) / g.cols
		dy := 1
		if move.Y < 0 {
			dy = -1
		}
		row := ((i/g.cols+dy)%rows + rows) % rows
		return min(row*g.cols+i%g.cols, g.n-1)
	}
	step := 1
	if move.X < 0 || (move.X == 0 && move.Y < 0) {
		step = -1
	}
	return ((i+step)%n + n) % n
}

// grid places n buttons of kind, each at most maxW by maxH, in rows centred
// in area. It picks the number of columns that lets the buttons be biggest,
// shrinking them evenly when even the best grid does not fit at full size.
func grid(kind Kind, n int, area geom.Rect, maxW, maxH float64) []Button {
	out, _ := gridCols(kind, n, area, maxW, maxH)
	return out
}

// gridCols is grid that also returns the number of columns it picked.
func gridCols(kind Kind, n int, area geom.Rect, maxW, maxH float64) ([]Button, int) {
	if n <= 0 {
		return nil, 0
	}
	aw, ah := area.Max.X-area.Min.X, area.Max.Y-area.Min.Y
	cols, s := 1, -1.0
	for c := 1; c <= n; c++ {
		r := (n + c - 1) / c
		fit := math.Min(1, math.Min(
			(aw-float64(c-1)*gap)/(float64(c)*maxW),
			(ah-float64(r-1)*gap)/(float64(r)*maxH),
		))
		if fit > s {
			cols, s = c, fit
		}
	}
	bw, bh := maxW*s, maxH*s
	rows := (n + cols - 1) / cols
	top := area.Min.Y + (ah-float64(rows)*bh-float64(rows-1)*gap)/2
	cx := (area.Min.X + area.Max.X) / 2

	out := make([]Button, 0, n)
	for i := range n {
		row, col := i/cols, i%cols
		inRow := min(cols, n-row*cols)
		left := cx - (float64(inRow)*bw+float64(inRow-1)*gap)/2
		x := left + float64(col)*(bw+gap)
		y := top + float64(row)*(bh+gap)
		out = append(out, Button{Kind: kind, Index: i, Rect: geom.Rect{
			Min: geom.Vec{X: x, Y: y},
			Max: geom.Vec{X: x + bw, Y: y + bh},
		}})
	}
	return out, cols
}

func scale(r geom.Rect, u float64) geom.Rect {
	return geom.Rect{Min: r.Min.Scale(u), Max: r.Max.Scale(u)}
}
