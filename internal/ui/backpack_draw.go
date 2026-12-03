package ui

import (
	"image/color"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// backdrop dims the paused world behind the backpack's panel.
var backdrop = color.NRGBA{0x18, 0x14, 0x25, 0x80}

// Sizes of the backpack's drawing, in CSS pixels; they are multiplied by
// the unit.
const (
	// backpackTitleSize and backpackTitleWeight are the page title.
	backpackTitleSize   = 32
	backpackTitleWeight = 700
	// backpackTitleMinSize is the smallest size the header text of a
	// backpack with tabs is shrunk to; text that needs less is left out.
	backpackTitleMinSize = 16
	// questTitleSize and questTitleWeight are a quest's title in its row.
	// A title too wide for its room is drawn smaller to fit.
	questTitleSize   = 24
	questTitleWeight = 600
	// questIcon is a step picture's and the row checkmark's diameter,
	// questIconGap the gap between two pictures, and questCheck the small
	// checkmark on a finished step's picture.
	questIcon    = 40
	questIconGap = 8
	questCheck   = 20
	// closeIcon is the close button's cross.
	closeIcon = 40
	// tabIcon is the picture on a page tab.
	tabIcon = 40
	// stickerCard is the gap between a sticker's cell and its card, so the
	// cards stay apart where LayoutStickerGrid lets the cells touch, and
	// stickerInset the gap between the card and the sticker image.
	stickerCard  = 3
	stickerInset = 6
	// stickerFactSize and stickerFactWeight are a sticker's fun fact in its
	// detail view; a fact too long for its room is drawn smaller to fit.
	stickerFactSize   = 20
	stickerFactWeight = 500
	// stickerFactMinSize is the smallest the fact is shrunk to; below it the
	// lines that do not fit are left out. The fact is also read aloud.
	stickerFactMinSize = 10
	// stickerDetailIconInset is the gap around a habitat or snack icon in
	// its square of the detail view.
	stickerDetailIconInset = 2
	// stickerBadge is the diameter of the heart on the companion's sticker
	// in the grid.
	stickerBadge = 24
	// companionIconShare is the share of the companion button's height
	// the heart takes; the label is under it.
	companionIconShare = 0.55
	// companionLabelMinSize is the smallest the button's label is shrunk to.
	companionLabelMinSize = 8
)

// tabIcons are the pictures on the page tabs, in the order of
// BackpackLayout.Tabs.
var tabIcons = [backpackTabs]string{"speech", "sticker", "hat"}

// silhouette is the colour scale that turns a locked sticker into a dark
// silhouette. Alpha is kept, so the sticker's shape still reads.
var silhouette = [3]float32{0.24, 0.2, 0.3}

// DrawUI draws the backpack at the places layout gives: the world
// dimmed, the panel with the page title and the close button and, with a
// sticker book, the three page tabs. The quest page has a row per quest that
// fits. A row is a card with, from the left, a checkmark when the quest is
// done, the quest's title, and the step pictures, each with a small
// checkmark when the step is finished. The sticker page has the book's
// progress at the end of the header and a grid from LayoutStickerGrid, with
// a dark silhouette for each sticker not unlocked yet and a heart on the
// companion's; while a sticker's view
// is open the header has the back button instead, and the view is drawn as
// drawDetail describes. The hat page has its title in the header and the
// hats as drawHats describes.
func (b *Backpack) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if b.done {
		return
	}
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	sb := screen.Bounds()
	l := b.layout(float64(sb.Dx()), float64(sb.Dy()), u)

	vector.FillRect(screen, float32(sb.Min.X), float32(sb.Min.Y), float32(sb.Dx()), float32(sb.Dy()), backdrop, false)
	fillRoundRect(screen, offset(l.Panel, shadowDrop*u), panelRadius*u, dropShadow)
	fillRoundRect(screen, l.Panel, panelRadius*u, panelCream)
	strokeRoundRect(screen, l.Panel, panelRadius*u, panelOutline*u, warmTaupe)

	var detail StickerDetailLayout
	viewing := b.page == stickerPage && b.viewing
	if viewing {
		detail = LayoutStickerDetail(float64(sb.Dx()), float64(sb.Dy()), u)
	}
	if b.book != nil {
		b.drawTabs(screen, l, u)
		if viewing {
			drawButton(screen, detail.Back, "back", u)
		} else {
			b.drawTabbedTitle(screen, l, u)
		}
	} else {
		b.titleFace.Size = backpackTitleSize * u
		titleTop := l.Title.Min.Y + (l.Title.Max.Y-l.Title.Min.Y-engine.LineHeight(b.titleFace))/2
		engine.DrawText(screen, b.Title(), b.titleFace, l.Title.Min.X, titleTop, text.AlignStart, cocoa)
	}

	closeC := l.Close.Min.Add(l.Close.Max).Scale(0.5)
	drawIcon(screen, "cross", closeC.X, closeC.Y, closeIcon*u/2, u)

	if viewing {
		b.drawDetail(screen, detail, u)
		return
	}
	switch b.page {
	case stickerPage:
		b.drawStickers(screen, float64(sb.Dx()), float64(sb.Dy()), u)
		return
	case hatPage:
		b.drawHats(screen, float64(sb.Dx()), float64(sb.Dy()), u)
		return
	}
	for i, r := range l.Rows {
		b.drawRow(screen, r, b.rows[i], u)
	}
}

// drawTabbedTitle draws the header text of a backpack with tabs: on the
// quest and hat pages the title in TabbedTitle, on the sticker page the title in
// StickerTitle and the book's progress in Progress. Each is drawn smaller to
// fit its slot, and not at all when it would be smaller than
// backpackTitleMinSize, so it never runs over the tabs or the other text;
// on the smallest screens the sticker page shows only its progress, and its
// highlighted tab says which page it is.
func (b *Backpack) drawTabbedTitle(screen *ebiten.Image, l BackpackLayout, u float64) {
	if b.page == stickerPage {
		b.drawFitted(screen, b.book.Progress(), l.Progress, text.AlignEnd, backpackTitleMinSize, u)
		b.drawFitted(screen, b.Title(), l.StickerTitle, text.AlignStart, backpackTitleMinSize, u)
		return
	}
	b.drawFitted(screen, b.Title(), l.TabbedTitle, text.AlignStart, backpackTitleMinSize, u)
}

// drawFitted draws s with the title face in r, as drawFittedText does.
func (b *Backpack) drawFitted(screen *ebiten.Image, s string, r geom.Rect, align text.Align, minSize, u float64) {
	drawFittedText(screen, s, b.titleFace, r, align, minSize, u)
}

// drawFittedText draws s with face in r, vertically centred and aligned to
// r's start, centre or end, at backpackTitleSize or smaller to fit r's width
// and, with its line height, r's height. It draws nothing when that would
// take a size under minSize CSS pixels.
func drawFittedText(screen *ebiten.Image, s string, face *text.GoTextFace, r geom.Rect, align text.Align, minSize, u float64) {
	room := r.Max.X - r.Min.X
	face.Size = backpackTitleSize * u
	if w := text.Advance(s, face); w > room {
		if w <= 0 {
			return
		}
		face.Size *= room / w
	}
	fitHeight(face, r.Max.Y-r.Min.Y)
	if face.Size < minSize*u {
		return
	}
	top := r.Min.Y + (r.Max.Y-r.Min.Y-engine.LineHeight(face))/2
	x := r.Min.X
	switch align {
	case text.AlignEnd:
		x = r.Max.X
	case text.AlignCenter:
		x = (r.Min.X + r.Max.X) / 2
	}
	engine.DrawText(screen, s, face, x, top, align, cocoa)
}

// drawTabs draws the page tabs, the shown page's as a white card and the
// others as a plain outline. In a compact header, where the tabs touch, each
// is drawn a little inside its place, so they still look apart.
func (b *Backpack) drawTabs(screen *ebiten.Image, l BackpackLayout, u float64) {
	for i, r := range l.Tabs {
		if l.compact {
			r = r.Inset(stickerCard * u)
		}
		if backpackPage(i) == b.page {
			fillRoundRect(screen, r, cardRadius*u, white)
			strokeRoundRect(screen, r, cardRadius*u, highlightOutline*u, warmTaupe)
		} else {
			strokeRoundRect(screen, r, cardRadius*u, cardOutline*u, warmTaupe)
		}
		c := r.Min.Add(r.Max).Scale(0.5)
		drawIcon(screen, tabIcons[i], c.X, c.Y, tabIcon*u/2, u)
	}
}

// drawStickers draws the sticker page's grid: a card per entry that fits,
// a little inside its cell, with its sticker image, dark as a silhouette
// while it is locked, and a heart badge in the top-right corner of the
// companion's card.
func (b *Backpack) drawStickers(screen *ebiten.Image, screenW, screenH, u float64) {
	entries := b.book.Entries()
	for i, cell := range LayoutStickerGrid(screenW, screenH, u, len(entries)) {
		r := cell.Inset(stickerCard * u)
		fillRoundRect(screen, r, cardRadius*u, white)
		strokeRoundRect(screen, r, cardRadius*u, cardOutline*u, warmTaupe)
		b.drawStickerImage(screen, entries[i], r.Inset(stickerInset*u))
		if entries[i].Companion {
			drawIcon(screen, "heart", r.Max.X-stickerBadge*u/2, r.Min.Y+stickerBadge*u/2, stickerBadge*u/2, u)
		}
	}
}

// drawHats draws the hat page's grid: a card per hat that fits, a little
// inside its cell as the sticker cards are, with the hat's image, and the
// worn hat's card outlined in pink with a checkmark in its top-right corner.
// With no hats the page is empty.
func (b *Backpack) drawHats(screen *ebiten.Image, screenW, screenH, u float64) {
	for i, cell := range LayoutHatGrid(screenW, screenH, u, len(b.hats)) {
		h := b.hats[i]
		r := cell.Inset(stickerCard * u)
		fillRoundRect(screen, r, cardRadius*u, white)
		if h.Worn {
			strokeRoundRect(screen, r, cardRadius*u, highlightOutline*u, stickerPink)
		} else {
			strokeRoundRect(screen, r, cardRadius*u, cardOutline*u, warmTaupe)
		}
		drawFittedImage(screen, b.hatImages[h.ID], r.Inset(stickerInset*u), false)
		if h.Worn {
			drawIcon(screen, "check", r.Max.X-stickerBadge*u/2, r.Min.Y+stickerBadge*u/2, stickerBadge*u/2, u)
		}
	}
}

// drawStickerImage draws e's sticker image as big as fits, centred in r,
// dark as a silhouette while e is locked. It draws nothing when the
// backpack has no image for e.
func (b *Backpack) drawStickerImage(screen *ebiten.Image, e StickerEntry, r geom.Rect) {
	drawFittedImage(screen, b.stickers[e.ID], r, !e.Unlocked)
}

// drawFittedImage draws img as a square as big as fits, centred in r, dark
// as a silhouette when dark is true. It draws nothing for a nil or empty
// img.
func drawFittedImage(screen, img *ebiten.Image, r geom.Rect, dark bool) {
	if img == nil || img.Bounds().Empty() {
		return
	}
	side := min(r.Max.X-r.Min.X, r.Max.Y-r.Min.Y)
	if side <= 0 {
		return
	}
	bounds := img.Bounds()
	op := &ebiten.DrawImageOptions{Filter: ebiten.FilterLinear}
	op.GeoM.Scale(side/float64(bounds.Dx()), side/float64(bounds.Dy()))
	op.GeoM.Translate(r.Min.X+(r.Max.X-r.Min.X-side)/2, r.Min.Y+(r.Max.Y-r.Min.Y-side)/2)
	if dark {
		op.ColorScale.Scale(silhouette[0], silhouette[1], silhouette[2], 1)
	}
	screen.DrawImage(img, op)
}

// drawButton draws a header button in r: a white card with the icon called
// icon.
func drawButton(screen *ebiten.Image, r geom.Rect, icon string, u float64) {
	fillRoundRect(screen, r, cardRadius*u, white)
	strokeRoundRect(screen, r, cardRadius*u, cardOutline*u, warmTaupe)
	c := r.Min.Add(r.Max).Scale(0.5)
	drawIcon(screen, icon, c.X, c.Y, tabIcon*u/2, u)
}

// drawDetail draws the sticker view of Detail at the places d gives: the
// sticker on a white card, dark for a silhouette, and right of it the name,
// the habitat icon and word, the favourite snack's icon and name, and the
// fun fact, and the companion button when CompanionButton gives one. A
// silhouette's hint view has "?" for the name and no snack name, no fact and
// no button, so only the icons and the habitat word show there.
func (b *Backpack) drawDetail(screen *ebiten.Image, d StickerDetailLayout, u float64) {
	e := b.detail
	if d.Sticker.Max.X > d.Sticker.Min.X {
		fillRoundRect(screen, d.Sticker, cardRadius*u, white)
		strokeRoundRect(screen, d.Sticker, cardRadius*u, cardOutline*u, warmTaupe)
		b.drawStickerImage(screen, e, d.Sticker.Inset(stickerInset*u))
	}
	b.drawFitted(screen, e.Name, d.Name, text.AlignStart, stickerFactMinSize, u)
	b.drawIconWord(screen, e.Habitat, b.text("habitat."+e.Habitat), d.Habitat, u)
	b.drawIconWord(screen, e.SnackIcon, e.SnackName, d.Snack, u)
	b.drawFact(screen, e.Fact, d.Fact, u)
	if label, ok := b.CompanionButton(); ok {
		b.drawCompanionButton(screen, d.Companion, label, e.Companion, u)
	}
}

// drawCompanionButton draws the companion button in r: a white card with a
// heart and label under it, outlined in pink on the current companion.
func (b *Backpack) drawCompanionButton(screen *ebiten.Image, r geom.Rect, label string, current bool, u float64) {
	fillRoundRect(screen, r, cardRadius*u, white)
	if current {
		strokeRoundRect(screen, r, cardRadius*u, highlightOutline*u, stickerPink)
	} else {
		strokeRoundRect(screen, r, cardRadius*u, cardOutline*u, warmTaupe)
	}
	h := r.Max.Y - r.Min.Y
	split := r.Min.Y + h*companionIconShare
	drawIcon(screen, "heart", (r.Min.X+r.Max.X)/2, (r.Min.Y+split)/2, h*companionIconShare/2-stickerDetailIconInset*u, u)
	labelRect := geom.Rect{Min: geom.Vec{X: r.Min.X, Y: split}, Max: r.Max}.Inset(stickerDetailIconInset * u)
	b.drawFitted(screen, label, labelRect, text.AlignCenter, companionLabelMinSize, u)
}

// drawIconWord draws the icon called icon in a square at the start of r, as
// high as r, and word right of it with the row face, drawn smaller to fit.
// An empty word draws the icon alone.
func (b *Backpack) drawIconWord(screen *ebiten.Image, icon, word string, r geom.Rect, u float64) {
	h := r.Max.Y - r.Min.Y
	if h <= 0 || r.Max.X-r.Min.X < h {
		return
	}
	cy := (r.Min.Y + r.Max.Y) / 2
	DrawIcon(screen, icon, r.Min.X+h/2, cy, h/2-stickerDetailIconInset*u, u)
	left, room := r.Min.X+h+stickerDetailIconInset*u, r.Max.X-r.Min.X-h-stickerDetailIconInset*u
	if word == "" || room <= 0 {
		return
	}
	b.rowFace.Size = questTitleSize * u
	fitHeight(b.rowFace, h)
	if w := text.Advance(word, b.rowFace); w > room {
		b.rowFace.Size *= room / w
	}
	engine.DrawText(screen, word, b.rowFace, left, cy-engine.LineHeight(b.rowFace)/2, text.AlignStart, cocoa)
}

// fitHeight shrinks face so its line height is at most h.
func fitHeight(face *text.GoTextFace, h float64) {
	if lh := engine.LineHeight(face); lh > h && lh > 0 {
		face.Size *= h / lh
	}
}

// drawFact draws fact in r, wrapped at spaces, at stickerFactSize or
// smaller down to stickerFactMinSize so that all its lines fit; lines that
// still do not fit are left out.
func (b *Backpack) drawFact(screen *ebiten.Image, fact string, r geom.Rect, u float64) {
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	if fact == "" || w <= 0 || h <= 0 {
		return
	}
	measure := func(s string) float64 { return text.Advance(s, b.factFace) }
	var lines []string
	for size := stickerFactSize * u; ; size -= u {
		b.factFace.Size = max(size, stickerFactMinSize*u)
		lines = lines[:0]
		for _, page := range Paginate(fact, w, measure) {
			lines = append(lines, page...)
		}
		if float64(len(lines))*engine.LineHeight(b.factFace) <= h || size <= stickerFactMinSize*u {
			break
		}
	}
	lh := engine.LineHeight(b.factFace)
	for i, line := range lines {
		top := r.Min.Y + float64(i)*lh
		if top+lh > r.Max.Y {
			break
		}
		engine.DrawText(screen, line, b.factFace, r.Min.X, top, text.AlignStart, cocoa)
	}
}

// drawRow draws one quest row in r.
func (b *Backpack) drawRow(screen *ebiten.Image, r geom.Rect, row QuestPageRow, u float64) {
	fillRoundRect(screen, r, cardRadius*u, white)
	strokeRoundRect(screen, r, cardRadius*u, cardOutline*u, warmTaupe)

	cy := (r.Min.Y + r.Max.Y) / 2
	pad := (r.Max.Y - r.Min.Y - questIcon*u) / 2
	left := r.Min.X + pad
	if row.Done {
		drawIcon(screen, "check", left+questIcon*u/2, cy, questIcon*u/2, u)
	}
	// The checkmark's place is kept on active rows too, so the titles line
	// up.
	left += questIcon*u + pad

	// Pictures are laid out right to left from the row's right edge, so the
	// first step ends up on the left.
	right := r.Max.X - pad
	for i := len(row.Steps) - 1; i >= 0; i-- {
		s := row.Steps[i]
		cx := right - questIcon*u/2
		DrawIcon(screen, s.Icon, cx, cy, questIcon*u/2, u)
		if s.Done {
			c := questIcon*u/2 - questCheck*u/4
			drawIcon(screen, "check", cx+c, cy+c, questCheck*u/2, u)
		}
		right -= (questIcon + questIconGap) * u
	}
	right += questIconGap*u - pad

	b.rowFace.Size = questTitleSize * u
	if w := text.Advance(row.Title, b.rowFace); w > right-left && right > left {
		b.rowFace.Size *= (right - left) / w
	}
	top := cy - engine.LineHeight(b.rowFace)/2
	engine.DrawText(screen, row.Title, b.rowFace, left, top, text.AlignStart, cocoa)
}

// backpackButtonIcon is the diameter of the backpack on the HUD's button,
// in CSS pixels.
const backpackButtonIcon = 48

// DrawBackpackButton draws the HUD's backpack button where
// LayoutBackpackButton puts it: a cream disc with the backpack icon.
func DrawBackpackButton(screen *ebiten.Image, ui engine.UI) {
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	sb := screen.Bounds()
	r := LayoutBackpackButton(float64(sb.Dx()), float64(sb.Dy()), u)
	radius := backpackButton * u / 2
	fillRoundRect(screen, offset(r, shadowDrop*u), radius, dropShadow)
	fillRoundRect(screen, r, radius, panelCream)
	strokeRoundRect(screen, r, radius, cardOutline*u, warmTaupe)
	c := r.Min.Add(r.Max).Scale(0.5)
	DrawIcon(screen, "backpack", c.X, c.Y, backpackButtonIcon*u/2, u)
}
