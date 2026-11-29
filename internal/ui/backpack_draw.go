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
)

// tabIcons are the pictures on the page tabs, in the order of
// BackpackLayout.Tabs.
var tabIcons = [2]string{"speech", "sticker"}

// silhouette is the colour scale that turns a locked sticker into a dark
// silhouette. Alpha is kept, so the sticker's shape still reads.
var silhouette = [3]float32{0.24, 0.2, 0.3}

// DrawUI draws the backpack at the places layout gives: the world
// dimmed, the panel with the page title and the close button and, with a
// sticker book, the two page tabs. The quest page has a row per quest that
// fits. A row is a card with, from the left, a checkmark when the quest is
// done, the quest's title, and the step pictures, each with a small
// checkmark when the step is finished. The sticker page has the book's
// progress at the end of the header and a grid from LayoutStickerGrid, with
// a dark silhouette for each sticker not unlocked yet.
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

	if b.book != nil {
		b.drawTabs(screen, l, u)
		b.drawTabbedTitle(screen, l, u)
	} else {
		b.titleFace.Size = backpackTitleSize * u
		titleTop := l.Title.Min.Y + (l.Title.Max.Y-l.Title.Min.Y-engine.LineHeight(b.titleFace))/2
		engine.DrawText(screen, b.Title(), b.titleFace, l.Title.Min.X, titleTop, text.AlignStart, cocoa)
	}

	closeC := l.Close.Min.Add(l.Close.Max).Scale(0.5)
	drawIcon(screen, "cross", closeC.X, closeC.Y, closeIcon*u/2, u)

	if b.page == stickerPage {
		b.drawStickers(screen, float64(sb.Dx()), float64(sb.Dy()), u)
		return
	}
	for i, r := range l.Rows {
		b.drawRow(screen, r, b.rows[i], u)
	}
}

// drawTabbedTitle draws the header text of a backpack with tabs: on the
// quest page the title in TabbedTitle, on the sticker page the title in
// StickerTitle and the book's progress in Progress. Each is drawn smaller to
// fit its slot, and not at all when it would be smaller than
// backpackTitleMinSize, so it never runs over the tabs or the other text;
// on the smallest screens the sticker page shows only its progress, and its
// highlighted tab says which page it is.
func (b *Backpack) drawTabbedTitle(screen *ebiten.Image, l BackpackLayout, u float64) {
	if b.page == stickerPage {
		b.drawFitted(screen, b.book.Progress(), l.Progress, text.AlignEnd, u)
		b.drawFitted(screen, b.Title(), l.StickerTitle, text.AlignStart, u)
		return
	}
	b.drawFitted(screen, b.Title(), l.TabbedTitle, text.AlignStart, u)
}

// drawFitted draws s with the title face in r, vertically centred and
// aligned to r's start or end, at backpackTitleSize or smaller to fit r's
// width. It draws nothing when that would take a size under
// backpackTitleMinSize.
func (b *Backpack) drawFitted(screen *ebiten.Image, s string, r geom.Rect, align text.Align, u float64) {
	room := r.Max.X - r.Min.X
	b.titleFace.Size = backpackTitleSize * u
	if w := text.Advance(s, b.titleFace); w > room {
		if w <= 0 {
			return
		}
		b.titleFace.Size *= room / w
	}
	if b.titleFace.Size < backpackTitleMinSize*u {
		return
	}
	top := r.Min.Y + (r.Max.Y-r.Min.Y-engine.LineHeight(b.titleFace))/2
	x := r.Min.X
	if align == text.AlignEnd {
		x = r.Max.X
	}
	engine.DrawText(screen, s, b.titleFace, x, top, align, cocoa)
}

// drawTabs draws the two page tabs, the shown page's as a white card and
// the other as a plain outline.
func (b *Backpack) drawTabs(screen *ebiten.Image, l BackpackLayout, u float64) {
	for i, r := range l.Tabs {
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
// while it is locked.
func (b *Backpack) drawStickers(screen *ebiten.Image, screenW, screenH, u float64) {
	entries := b.book.Entries()
	for i, cell := range LayoutStickerGrid(screenW, screenH, u, len(entries)) {
		r := cell.Inset(stickerCard * u)
		fillRoundRect(screen, r, cardRadius*u, white)
		strokeRoundRect(screen, r, cardRadius*u, cardOutline*u, warmTaupe)
		img := b.stickers[entries[i].ID]
		if img == nil || img.Bounds().Empty() {
			continue
		}
		in := r.Inset(stickerInset * u)
		side := min(in.Max.X-in.Min.X, in.Max.Y-in.Min.Y)
		bounds := img.Bounds()
		op := &ebiten.DrawImageOptions{Filter: ebiten.FilterLinear}
		op.GeoM.Scale(side/float64(bounds.Dx()), side/float64(bounds.Dy()))
		op.GeoM.Translate(in.Min.X+(in.Max.X-in.Min.X-side)/2, in.Min.Y+(in.Max.Y-in.Min.Y-side)/2)
		if !entries[i].Unlocked {
			op.ColorScale.Scale(silhouette[0], silhouette[1], silhouette[2], 1)
		}
		screen.DrawImage(img, op)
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
