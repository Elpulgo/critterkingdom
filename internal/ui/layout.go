package ui

import (
	"math"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Dialogue box sizes, in CSS pixels. They are multiplied by the unit (screen
// pixels per CSS pixel) so the box has the same physical size on every
// screen.
const (
	// boxMargin is the gap between the box and the screen edges, and between
	// the box and the choice buttons above it.
	boxMargin = 12
	// boxMaxWidth keeps the box readable on wide screens; it is centred.
	boxMaxWidth = 960
	// boxPadding is the gap inside the box around the portrait and text.
	boxPadding = 16
	// nameHeight is the row the villager's name sits in.
	nameHeight = 32
	// textHeight holds LinesPerPage lines of TextSize text.
	textHeight = 66
	// boxHeight is the whole box, portrait and two lines of text included.
	boxHeight = boxPadding + nameHeight + textHeight + boxPadding
	// choiceWidth and choiceHeight are a choice button's size; both are at
	// least 64 CSS pixels, the smallest touch target small fingers hit
	// reliably.
	choiceWidth  = 180
	choiceHeight = 72
	// choiceGap is the space between the two choice buttons.
	choiceGap = 16
)

// DialogueLayout is where the parts of the dialogue box go, in screen
// pixels.
type DialogueLayout struct {
	// Box is the panel across the bottom of the screen.
	Box geom.Rect
	// Portrait is the square card on the left of the box.
	Portrait geom.Rect
	// Name is the row for the villager's name, right of the portrait.
	Name geom.Rect
	// Text is the area for the page's lines, under the name.
	Text geom.Rect
	// Choices are the choice buttons, first to last, side by side above the
	// right end of the box.
	Choices []geom.Rect
}

// LayoutDialogue places the dialogue box on a screen screenW by screenH
// screen pixels, with unit screen pixels per CSS pixel, and with room for
// choices choice buttons (0 to 2).
func LayoutDialogue(screenW, screenH, unit float64, choices int) DialogueLayout {
	u := unit
	if u <= 0 {
		u = 1
	}
	w := math.Min(screenW-2*boxMargin*u, boxMaxWidth*u)
	box := geom.Rect{
		Min: geom.Vec{X: (screenW - w) / 2, Y: screenH - (boxMargin+boxHeight)*u},
	}
	box.Max = geom.Vec{X: box.Min.X + w, Y: box.Min.Y + boxHeight*u}

	inner := box.Inset(boxPadding * u)
	side := inner.Max.Y - inner.Min.Y
	portrait := geom.Rect{Min: inner.Min, Max: geom.Vec{X: inner.Min.X + side, Y: inner.Max.Y}}
	textLeft := portrait.Max.X + boxPadding*u
	name := geom.Rect{
		Min: geom.Vec{X: textLeft, Y: inner.Min.Y},
		Max: geom.Vec{X: inner.Max.X, Y: inner.Min.Y + nameHeight*u},
	}
	txt := geom.Rect{
		Min: geom.Vec{X: textLeft, Y: name.Max.Y},
		Max: inner.Max,
	}

	l := DialogueLayout{Box: box, Portrait: portrait, Name: name, Text: txt}
	bottom := box.Min.Y - boxMargin*u
	right := box.Max.X
	for i := range choices {
		// Buttons are laid out right to left from the box's right edge, so
		// the first choice ends up on the left.
		n := choices - 1 - i
		x := right - float64(n+1)*choiceWidth*u - float64(n)*choiceGap*u
		l.Choices = append(l.Choices, geom.Rect{
			Min: geom.Vec{X: x, Y: bottom - choiceHeight*u},
			Max: geom.Vec{X: x + choiceWidth*u, Y: bottom},
		})
	}
	return l
}

// Backpack sizes, in CSS pixels. They are multiplied by the unit.
const (
	// backpackMargin is the gap between the panel and the screen edges.
	backpackMargin = 12
	// backpackMaxWidth and backpackMaxHeight keep the panel a page on wide
	// and tall screens; it is centred.
	backpackMaxWidth  = 720
	backpackMaxHeight = 560
	// backpackPadding is the gap inside the panel around its contents.
	backpackPadding = 16
	// backpackClose is the close button's side and backpackHeader the
	// height of the row it shares with the page title; the button is at
	// least 64 CSS pixels, the smallest touch target small fingers hit
	// reliably.
	backpackClose  = 64
	backpackHeader = backpackClose
	// questRowHeight is a quest's row on the quest page, questRowGap the
	// gap between the header and the first row and between two rows.
	questRowHeight = 64
	questRowGap    = 8
)

// BackpackLayout is where the parts of the backpack go, in screen pixels.
type BackpackLayout struct {
	// Panel is the page, centred on the screen. A tap outside it closes
	// the backpack.
	Panel geom.Rect
	// Close is the close button in the panel's top-right corner.
	Close geom.Rect
	// Title is the row for the page title, left of the close button.
	Title geom.Rect
	// Rows are the quest rows under the header, first to last. Only rows
	// that fit in the panel are laid out.
	Rows []geom.Rect
}

// LayoutBackpack places the backpack's panel on a screen screenW by screenH
// screen pixels, with unit screen pixels per CSS pixel, with room for up to
// rows quest rows.
func LayoutBackpack(screenW, screenH, unit float64, rows int) BackpackLayout {
	u := unit
	if u <= 0 {
		u = 1
	}
	w := math.Min(screenW-2*backpackMargin*u, backpackMaxWidth*u)
	h := math.Min(screenH-2*backpackMargin*u, backpackMaxHeight*u)
	panel := geom.Rect{Min: geom.Vec{X: (screenW - w) / 2, Y: (screenH - h) / 2}}
	panel.Max = geom.Vec{X: panel.Min.X + w, Y: panel.Min.Y + h}

	inner := panel.Inset(backpackPadding * u)
	closeBtn := geom.Rect{
		Min: geom.Vec{X: inner.Max.X - backpackClose*u, Y: inner.Min.Y},
		Max: geom.Vec{X: inner.Max.X, Y: inner.Min.Y + backpackClose*u},
	}
	title := geom.Rect{
		Min: inner.Min,
		Max: geom.Vec{X: closeBtn.Min.X - backpackPadding*u, Y: inner.Min.Y + backpackHeader*u},
	}

	l := BackpackLayout{Panel: panel, Close: closeBtn, Title: title}
	top := title.Max.Y + questRowGap*u
	for range rows {
		bottom := top + questRowHeight*u
		if bottom > inner.Max.Y {
			break
		}
		l.Rows = append(l.Rows, geom.Rect{
			Min: geom.Vec{X: inner.Min.X, Y: top},
			Max: geom.Vec{X: inner.Max.X, Y: bottom},
		})
		top = bottom + questRowGap*u
	}
	return l
}

// Backpack button sizes, in CSS pixels. They are multiplied by the unit.
const (
	// backpackButton is the side of the HUD's backpack button, the smallest
	// touch target small fingers hit reliably.
	backpackButton = 64
	// backpackButtonMargin is the gap between the button and the screen's
	// top and right edges, the same as the tracker's on the left.
	backpackButtonMargin = trackerMargin
)

// LayoutBackpackButton places the HUD's backpack button in the top-right
// corner of a screen screenW by screenH screen pixels, with unit screen
// pixels per CSS pixel. A tap inside it opens the backpack.
func LayoutBackpackButton(screenW, screenH, unit float64) geom.Rect {
	u := unit
	if u <= 0 {
		u = 1
	}
	right := screenW - backpackButtonMargin*u
	top := backpackButtonMargin * u
	return geom.Rect{
		Min: geom.Vec{X: right - backpackButton*u, Y: top},
		Max: geom.Vec{X: right, Y: top + backpackButton*u},
	}
}

// Preset picker sizes, in CSS pixels. They are multiplied by the unit.
const (
	// pickerMargin is the smallest gap between the panel and the screen
	// edges.
	pickerMargin = 12
	// pickerPadding is the gap inside the panel around its contents, and
	// pickerGap the gap between the title and the buttons and between the
	// two buttons.
	pickerPadding = 16
	pickerGap     = 16
	// pickerTitle is the height of the title row.
	pickerTitle = 48
	// pickerButtonWidth and pickerButtonHeight are a preset button's size:
	// far bigger than the 64 CSS pixel smallest touch target, so a child
	// cannot miss and a picture fits above the name.
	pickerButtonWidth  = 240
	pickerButtonHeight = 200
)

// PresetPickerLayout is where the parts of the preset picker go, in screen
// pixels.
type PresetPickerLayout struct {
	// Panel is the card, centred on the screen, that holds the title and
	// the buttons.
	Panel geom.Rect
	// Title is the row for the question at the top of the panel.
	Title geom.Rect
	// LittleExplorer and Explorer are the two preset buttons, side by side
	// under the title, Little Explorer on the left.
	LittleExplorer geom.Rect
	Explorer       geom.Rect
}

// LayoutPresetPicker places the preset picker on a screen screenW by
// screenH screen pixels, with unit screen pixels per CSS pixel. On a screen
// too small for its full size, everything is shrunk by the same factor so
// the panel still fits inside the margins.
func LayoutPresetPicker(screenW, screenH, unit float64) PresetPickerLayout {
	u := unit
	if u <= 0 {
		u = 1
	}
	w := (2*pickerPadding + 2*pickerButtonWidth + pickerGap) * u
	h := (2*pickerPadding + pickerTitle + pickerGap + pickerButtonHeight) * u
	scale := math.Min(1, math.Min((screenW-2*pickerMargin*u)/w, (screenH-2*pickerMargin*u)/h))
	u *= scale
	w *= scale
	h *= scale

	panel := geom.Rect{Min: geom.Vec{X: (screenW - w) / 2, Y: (screenH - h) / 2}}
	panel.Max = geom.Vec{X: panel.Min.X + w, Y: panel.Min.Y + h}
	inner := panel.Inset(pickerPadding * u)
	title := geom.Rect{Min: inner.Min, Max: geom.Vec{X: inner.Max.X, Y: inner.Min.Y + pickerTitle*u}}
	top := title.Max.Y + pickerGap*u
	button := func(left float64) geom.Rect {
		return geom.Rect{
			Min: geom.Vec{X: left, Y: top},
			Max: geom.Vec{X: left + pickerButtonWidth*u, Y: top + pickerButtonHeight*u},
		}
	}
	return PresetPickerLayout{
		Panel:          panel,
		Title:          title,
		LittleExplorer: button(inner.Min.X),
		Explorer:       button(inner.Min.X + (pickerButtonWidth+pickerGap)*u),
	}
}
