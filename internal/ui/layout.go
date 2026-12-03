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
	// backpackTab is the side of a page tab in the header, the smallest
	// touch target small fingers hit reliably, and backpackTabGap the gap
	// between two tabs and between the tabs and the close button.
	backpackTab    = 64
	backpackTabGap = 8
	// backpackTabs is the number of page tabs: quests, stickers and hats.
	backpackTabs = 3
	// backpackMinWidth is the narrowest panel of a backpack with a sticker
	// page, room for a row of five stickers side by side at stickerCellMin
	// (on a 320 by 180 CSS pixel screen the page shows only the stickers
	// that fit, see LayoutStickerGrid). On a screen too narrow for it with
	// backpackMargin, the margin shrinks, down to none. A backpack without a
	// sticker page keeps its margin.
	backpackMinWidth = 5 * stickerCellMin
	// stickerProgress is the width of the slot for the sticker book's
	// progress at the end of the header, room for "5/5" at the title size;
	// a wider progress, such as "15/15", is drawn smaller to fit it.
	stickerProgress = 64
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
	// Tabs are the page tabs in the header, left of the close button: the
	// quest page's first, then the sticker page's, then the hat page's.
	// Only LayoutTabbedBackpack places them. On a screen too narrow for
	// them with the panel's padding and the gaps between them, as a 320 by
	// 180 CSS pixel one, the tabs and the close button touch and the header
	// spans the panel's whole width; DrawUI still draws the tabs apart.
	Tabs [backpackTabs]geom.Rect
	// TabbedTitle is the row for the page title when the tabs are shown,
	// left of them; the quest page's title goes there.
	TabbedTitle geom.Rect
	// Progress is the slot for the sticker book's progress at the end of
	// TabbedTitle, and StickerTitle the rest of TabbedTitle, left of it, for
	// the sticker page's title. StickerTitle has no width when the header
	// has room for the progress only.
	Progress, StickerTitle geom.Rect
	// Rows are the quest rows under the header, first to last. Only rows
	// that fit in the panel are laid out.
	Rows []geom.Rect
	// compact is true when the tabs touch, as Tabs describes.
	compact bool
}

// LayoutBackpack places the panel of a backpack without a sticker page on a
// screen screenW by screenH screen pixels, with unit screen pixels per CSS
// pixel, with room for up to rows quest rows. It places no tabs.
func LayoutBackpack(screenW, screenH, unit float64, rows int) BackpackLayout {
	return layoutBackpack(screenW, screenH, unit, rows, false)
}

// LayoutTabbedBackpack places a backpack with a sticker page as
// LayoutBackpack does, and also its three page tabs and the title and
// progress slots beside them. Its panel is at least backpackMinWidth wide while the
// screen allows, so the sticker grid fits.
func LayoutTabbedBackpack(screenW, screenH, unit float64, rows int) BackpackLayout {
	return layoutBackpack(screenW, screenH, unit, rows, true)
}

// layoutBackpack is LayoutBackpack, and with tabbed LayoutTabbedBackpack.
func layoutBackpack(screenW, screenH, unit float64, rows int, tabbed bool) BackpackLayout {
	u := unit
	if u <= 0 {
		u = 1
	}
	w := math.Min(screenW-2*backpackMargin*u, backpackMaxWidth*u)
	if tabbed {
		w = math.Max(w, math.Min(screenW, backpackMinWidth*u))
	}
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
	if tabbed {
		l.layoutTabs(inner, u)
	}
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

// layoutTabs places the tabs left of the close button and splits the header
// room left of them into TabbedTitle, Progress and StickerTitle; inner is
// the panel inside its padding. When that leaves TabbedTitle narrower than
// stickerProgress, it lays the header out compact instead, as
// BackpackLayout.Tabs describes.
func (l *BackpackLayout) layoutTabs(inner geom.Rect, u float64) {
	l.placeTabs(l.Close.Min.X, inner.Min.Y, backpackTabGap*u, u)
	t := geom.Rect{
		Min: inner.Min,
		Max: geom.Vec{X: math.Max(inner.Min.X, l.Tabs[0].Min.X-backpackPadding*u), Y: l.Title.Max.Y},
	}
	if t.Max.X-t.Min.X < stickerProgress*u {
		// The close button keeps its row; only its place across moves.
		l.Close.Min.X, l.Close.Max.X = l.Panel.Max.X-backpackClose*u, l.Panel.Max.X
		l.placeTabs(l.Close.Min.X, inner.Min.Y, 0, u)
		t.Min.X = math.Min(l.Panel.Min.X+stickerCellGap*u, l.Tabs[0].Min.X)
		t.Max.X = l.Tabs[0].Min.X
		l.compact = true
	}
	l.TabbedTitle = t
	progressLeft := math.Max(t.Min.X, t.Max.X-stickerProgress*u)
	l.Progress = geom.Rect{Min: geom.Vec{X: progressLeft, Y: t.Min.Y}, Max: t.Max}
	l.StickerTitle = geom.Rect{
		Min: t.Min,
		Max: geom.Vec{X: math.Max(t.Min.X, progressLeft-backpackPadding*u), Y: t.Max.Y},
	}
}

// placeTabs lays the tabs out right to left, the last one gap screen pixels
// left of right, each gap left of the one after it, with their tops at top.
func (l *BackpackLayout) placeTabs(right, top, gap, u float64) {
	for i := len(l.Tabs) - 1; i >= 0; i-- {
		right -= gap
		l.Tabs[i] = geom.Rect{
			Min: geom.Vec{X: right - backpackTab*u, Y: top},
			Max: geom.Vec{X: right, Y: top + backpackTab*u},
		}
		right -= backpackTab * u
	}
}

// Sticker grid sizes, in CSS pixels. They are multiplied by the unit.
const (
	// stickerCellMin is the smallest side of a sticker's cell, the smallest
	// touch target small fingers hit reliably, and stickerCellMax the
	// largest, so a few stickers do not fill a tablet.
	stickerCellMin = 64
	stickerCellMax = 120
	// stickerCellGap is the gap between two cells, and between the header
	// and the first row.
	stickerCellGap = 8
)

// LayoutStickerGrid places the cells of the backpack's sticker page for
// stickers stickers, first to last in reading order, on a screen screenW by
// screenH screen pixels with unit screen pixels per CSS pixel. The grid fills
// the panel LayoutTabbedBackpack gives below its header, centred across it,
// with the column count that makes the cells biggest, up to stickerCellMax,
// and stickerCellGap between them. Cells are never smaller than stickerCellMin.
// When the stickers do not all fit that way, as on a 320 by 180 CSS pixel
// screen, the grid spans the panel's whole width, without its padding, and
// the cells touch; DrawUI still draws their cards apart. When even then they
// do not all fit, only the cells that fit are laid out.
func LayoutStickerGrid(screenW, screenH, unit float64, stickers int) []geom.Rect {
	u := unit
	if u <= 0 {
		u = 1
	}
	if stickers <= 0 {
		return nil
	}
	l := LayoutTabbedBackpack(screenW, screenH, u, 0)
	inner := l.Panel.Inset(backpackPadding * u)
	padded := geom.Rect{
		Min: geom.Vec{X: inner.Min.X, Y: l.Title.Max.Y + stickerCellGap*u},
		Max: inner.Max,
	}
	cells := stickerGrid(padded, stickerCellGap*u, u, stickers)
	if len(cells) == stickers {
		return cells
	}
	compact := geom.Rect{
		Min: geom.Vec{X: l.Panel.Min.X, Y: l.Title.Max.Y},
		Max: l.Panel.Max,
	}
	return stickerGrid(compact, 0, u, stickers)
}

// LayoutHatGrid places the cells of the backpack's hat page for hats hats,
// first to last in reading order, on a screen screenW by screenH screen
// pixels with unit screen pixels per CSS pixel. The hat page is a grid like
// the sticker page's, so the cells are placed as LayoutStickerGrid places
// that many stickers; no hats get no cells.
func LayoutHatGrid(screenW, screenH, unit float64, hats int) []geom.Rect {
	return LayoutStickerGrid(screenW, screenH, unit, hats)
}

// stickerGrid lays out up to n cells in area, gap screen pixels apart, as
// LayoutStickerGrid describes: the biggest cells up to stickerCellMax, and
// at stickerCellMin only those that fit when the n cells do not.
func stickerGrid(area geom.Rect, gap, u float64, n int) []geom.Rect {
	w, h := area.Max.X-area.Min.X, area.Max.Y-area.Min.Y

	// The column count that gives the biggest cells; on a tie the one with
	// more columns, so the grid is wide rather than tall.
	side, cols := 0.0, 1
	for c := 1; c <= n; c++ {
		r := (n + c - 1) / c
		s := math.Min((w-float64(c-1)*gap)/float64(c), (h-float64(r-1)*gap)/float64(r))
		s = math.Min(s, stickerCellMax*u)
		if s >= side {
			side, cols = s, c
		}
	}
	rows := (n + cols - 1) / cols
	if side < stickerCellMin*u {
		side = stickerCellMin * u
		cols = max(1, int((w+gap)/(side+gap)))
		rows = max(0, int((h+gap)/(side+gap)))
	}

	n = min(n, cols*rows)
	if n == 0 {
		return nil
	}
	used := min(cols, n)
	left := area.Min.X + (w-(float64(used)*side+float64(used-1)*gap))/2
	cells := make([]geom.Rect, 0, n)
	for i := range n {
		x := left + float64(i%cols)*(side+gap)
		y := area.Min.Y + float64(i/cols)*(side+gap)
		cells = append(cells, geom.Rect{Min: geom.Vec{X: x, Y: y}, Max: geom.Vec{X: x + side, Y: y + side}})
	}
	return cells
}

// Sticker detail view sizes, in CSS pixels. They are multiplied by the unit.
const (
	// stickerBack is the side of the detail view's back button, the
	// smallest touch target small fingers hit reliably.
	stickerBack = 64
	// stickerDetailMax is the largest side of the sticker in the detail
	// view, and stickerDetailMinArea the smallest height of the room below
	// the header that keeps the panel's padding; below it the view spans
	// the panel without its padding, as the compact sticker grid does.
	stickerDetailMax     = 160
	stickerDetailMinArea = 96
	// stickerDetailRow is the height of the name row and of the habitat and
	// snack row while the column has room; on a short column each takes at
	// most stickerDetailRowShare of it.
	stickerDetailRow      = 36
	stickerDetailRowShare = 0.3
	// stickerCompanion is the height of the companion button and its
	// smallest width, the smallest touch target small fingers hit reliably;
	// stickerCompanionMax is its largest width. Between them it takes
	// stickerCompanionShare of the column's width.
	stickerCompanion      = 64
	stickerCompanionMax   = 128
	stickerCompanionShare = 1.0 / 3
)

// StickerDetailLayout is where the parts of the backpack's sticker detail
// view go, in screen pixels. The hint view of a silhouette uses the same
// places.
type StickerDetailLayout struct {
	// Back is the back button at the start of the header, in place of the
	// page title; a tap on it returns to the grid.
	Back geom.Rect
	// Sticker is the square the sticker image is drawn in, on the left
	// below the header.
	Sticker geom.Rect
	// Name is the row for the critter's name, right of the sticker.
	Name geom.Rect
	// Habitat and Snack share the row under the name: each holds an icon
	// as wide as the row is high, then its word.
	Habitat, Snack geom.Rect
	// Fact is the room under them for the fun fact.
	Fact geom.Rect
	// Companion is the companion button at the top right of the column;
	// the name, the habitat and snack row and, where it reaches the
	// button's height, the fact keep left of it. Only a befriended
	// critter's detail view shows the button.
	Companion geom.Rect
}

// LayoutStickerDetail places the sticker detail view in the panel
// LayoutTabbedBackpack gives on a screen screenW by screenH screen pixels,
// with unit screen pixels per CSS pixel: the back button in the header left
// of the tabs, and below the header the sticker on the left, as tall as the
// room up to stickerDetailMax, with a column right of it holding the name,
// the habitat and snack row, and the fact, and the companion button at the
// column's top right.
func LayoutStickerDetail(screenW, screenH, unit float64) StickerDetailLayout {
	u := unit
	if u <= 0 {
		u = 1
	}
	l := LayoutTabbedBackpack(screenW, screenH, u, 0)
	inner := l.Panel.Inset(backpackPadding * u)
	gap := stickerCellGap * u

	var d StickerDetailLayout
	// The back button starts where the title would, or further left when
	// that would run it into the first tab, as in a compact header.
	backLeft := math.Max(l.Panel.Min.X, math.Min(l.TabbedTitle.Min.X, l.Tabs[0].Min.X-stickerBack*u))
	d.Back = geom.Rect{
		Min: geom.Vec{X: backLeft, Y: l.TabbedTitle.Min.Y},
		Max: geom.Vec{X: backLeft + stickerBack*u, Y: l.TabbedTitle.Min.Y + stickerBack*u},
	}

	area := geom.Rect{Min: geom.Vec{X: inner.Min.X, Y: l.Title.Max.Y + gap}, Max: inner.Max}
	if area.Max.Y-area.Min.Y < stickerDetailMinArea*u {
		area = geom.Rect{
			Min: geom.Vec{X: l.Panel.Min.X + gap, Y: l.Title.Max.Y},
			Max: geom.Vec{X: l.Panel.Max.X - gap, Y: l.Panel.Max.Y - gap},
		}
	}
	w, h := area.Max.X-area.Min.X, area.Max.Y-area.Min.Y
	side := math.Max(0, math.Min(math.Min(h, stickerDetailMax*u), w/2))
	d.Sticker = geom.Rect{Min: area.Min, Max: geom.Vec{X: area.Min.X + side, Y: area.Min.Y + side}}

	col := geom.Rect{Min: geom.Vec{X: d.Sticker.Max.X + gap, Y: area.Min.Y}, Max: area.Max}
	bw := math.Max(stickerCompanion*u, math.Min(stickerCompanionMax*u, (col.Max.X-col.Min.X)*stickerCompanionShare))
	d.Companion = geom.Rect{
		Min: geom.Vec{X: col.Max.X - bw, Y: col.Min.Y},
		Max: geom.Vec{X: col.Max.X, Y: col.Min.Y + stickerCompanion*u},
	}
	words := geom.Rect{Min: col.Min, Max: geom.Vec{X: math.Max(col.Min.X, d.Companion.Min.X-gap), Y: col.Max.Y}}
	row := math.Min(stickerDetailRow*u, h*stickerDetailRowShare)
	d.Name = geom.Rect{Min: words.Min, Max: geom.Vec{X: words.Max.X, Y: words.Min.Y + row}}
	mid := (words.Min.X + words.Max.X) / 2
	d.Habitat = geom.Rect{
		Min: geom.Vec{X: words.Min.X, Y: d.Name.Max.Y},
		Max: geom.Vec{X: mid - gap/2, Y: d.Name.Max.Y + row},
	}
	d.Snack = geom.Rect{
		Min: geom.Vec{X: mid + gap/2, Y: d.Name.Max.Y},
		Max: geom.Vec{X: words.Max.X, Y: d.Name.Max.Y + row},
	}
	d.Fact = geom.Rect{Min: geom.Vec{X: col.Min.X, Y: d.Habitat.Max.Y}, Max: col.Max}
	if d.Fact.Min.Y < d.Companion.Max.Y {
		d.Fact.Max.X = words.Max.X
	}
	return d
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

// Sticker picker sizes, in CSS pixels. They are multiplied by the unit.
const (
	// stickerTakeDown is the height of the take-down button and its
	// smallest width, the smallest touch target small fingers hit reliably;
	// stickerTakeDownMax is its width in a header with room for it.
	stickerTakeDown    = 64
	stickerTakeDownMax = 128
)

// StickerPickerLayout is where the parts of the sticker picker go, in
// screen pixels.
type StickerPickerLayout struct {
	// Panel is the page, centred on the screen. A tap outside it closes
	// the picker.
	Panel geom.Rect
	// Close is the close button in the panel's top-right corner.
	Close geom.Rect
	// TakeDown is the take-down button's place, left of the close button,
	// or under it in a compact picker. The button is only shown while the
	// slot holds a sticker; its place is laid out either way.
	TakeDown geom.Rect
	// Title is the row for the title, left of the take-down button. It has
	// no width in a compact picker.
	Title geom.Rect
	// Stickers are the stickers' cells, first to last in reading order.
	Stickers []geom.Rect
	// compact is true when the cells touch, as LayoutStickerPicker
	// describes.
	compact bool
}

// LayoutStickerPicker places the sticker picker on a screen screenW by
// screenH screen pixels, with unit screen pixels per CSS pixel, with cells
// for stickers stickers. The panel is the one LayoutBackpack gives: the close
// button at the top right, the take-down button left of it and the title
// left of that, and the stickers' grid below the header, placed as the
// backpack's sticker grid is, cells from stickerCellMin to stickerCellMax.
// When the stickers do not all fit below the header, as on a 320 by 180 CSS
// pixel screen, the picker is compact instead: the panel fills the screen,
// the close and take-down buttons stand in a column down its right edge,
// there is no title, and the grid fills the rest of the panel with the cells
// touching; DrawUI still draws their cards apart. When even then they do not
// all fit, only the cells that fit are laid out.
func LayoutStickerPicker(screenW, screenH, unit float64, stickers int) StickerPickerLayout {
	u := unit
	if u <= 0 {
		u = 1
	}
	b := LayoutBackpack(screenW, screenH, u, 0)
	inner := b.Panel.Inset(backpackPadding * u)
	takeDown := geom.Rect{
		Min: geom.Vec{X: b.Close.Min.X - backpackTabGap*u - stickerTakeDownMax*u, Y: b.Close.Min.Y},
		Max: geom.Vec{X: b.Close.Min.X - backpackTabGap*u, Y: b.Close.Max.Y},
	}
	l := StickerPickerLayout{
		Panel:    b.Panel,
		Close:    b.Close,
		TakeDown: takeDown,
		Title: geom.Rect{
			Min: b.Title.Min,
			Max: geom.Vec{X: math.Max(b.Title.Min.X, takeDown.Min.X-backpackPadding*u), Y: b.Title.Max.Y},
		},
	}
	if stickers <= 0 {
		return l
	}
	area := geom.Rect{Min: geom.Vec{X: inner.Min.X, Y: b.Title.Max.Y + stickerCellGap*u}, Max: inner.Max}
	if l.Stickers = stickerGrid(area, stickerCellGap*u, u, stickers); len(l.Stickers) == stickers {
		return l
	}

	panel := geom.Rect{Max: geom.Vec{X: screenW, Y: screenH}}
	column := panel.Max.X - stickerTakeDown*u
	l = StickerPickerLayout{
		Panel: panel,
		Close: geom.Rect{Min: geom.Vec{X: column, Y: 0}, Max: geom.Vec{X: panel.Max.X, Y: backpackClose * u}},
		TakeDown: geom.Rect{
			Min: geom.Vec{X: column, Y: backpackClose * u},
			Max: geom.Vec{X: panel.Max.X, Y: (backpackClose + stickerTakeDown) * u},
		},
		Title:   geom.Rect{Min: geom.Vec{X: column, Y: 0}, Max: geom.Vec{X: column, Y: backpackClose * u}},
		compact: true,
	}
	l.Stickers = stickerGrid(geom.Rect{Max: geom.Vec{X: column, Y: panel.Max.Y}}, 0, u, stickers)
	return l
}
