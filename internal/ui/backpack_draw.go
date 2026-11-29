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
)

// DrawUI draws the backpack at the places LayoutBackpack gives: the world
// dimmed, the panel with the page title and the close button, and a row per
// quest that fits. A row is a card with, from the left, a checkmark when the
// quest is done, the quest's title, and the step pictures, each with a small
// checkmark when the step is finished.
func (b *Backpack) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if b.done {
		return
	}
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	sb := screen.Bounds()
	l := LayoutBackpack(float64(sb.Dx()), float64(sb.Dy()), u, len(b.rows))

	vector.FillRect(screen, float32(sb.Min.X), float32(sb.Min.Y), float32(sb.Dx()), float32(sb.Dy()), backdrop, false)
	fillRoundRect(screen, offset(l.Panel, shadowDrop*u), panelRadius*u, dropShadow)
	fillRoundRect(screen, l.Panel, panelRadius*u, panelCream)
	strokeRoundRect(screen, l.Panel, panelRadius*u, panelOutline*u, warmTaupe)

	b.titleFace.Size = backpackTitleSize * u
	titleTop := l.Title.Min.Y + (l.Title.Max.Y-l.Title.Min.Y-engine.LineHeight(b.titleFace))/2
	engine.DrawText(screen, b.Title(), b.titleFace, l.Title.Min.X, titleTop, text.AlignStart, cocoa)

	closeC := l.Close.Min.Add(l.Close.Max).Scale(0.5)
	drawIcon(screen, "cross", closeC.X, closeC.Y, closeIcon*u/2, u)

	for i, r := range l.Rows {
		b.drawRow(screen, r, b.rows[i], u)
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
