package ui

import (
	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Sizes of the sticker picker's drawing, in CSS pixels; they are multiplied
// by the unit.
const (
	// takeDownIconShare is the share of the take-down button's height its
	// picture takes; the label is under it.
	takeDownIconShare = 0.55
	// takeDownBadge is the diameter of the cross on the button's sticker.
	takeDownBadge = 18
)

// DrawUI draws the picker at the places LayoutStickerPicker gives: the
// world dimmed, the panel with its title and close button, and a card per
// sticker that fits, a little inside its cell as the backpack's sticker
// cards are, with the sticker's image, dark as a silhouette while it is
// locked. The slot's current sticker's card is outlined in pink with a
// checkmark in its top-right corner. While the slot holds a sticker the
// take-down button is drawn too: a white card with a sticker crossed out and
// its label under it, the label left out where it does not fit.
func (p *StickerPicker) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if p.done {
		return
	}
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	sb := screen.Bounds()
	l := LayoutStickerPicker(float64(sb.Dx()), float64(sb.Dy()), u, len(p.choices))

	vector.FillRect(screen, float32(sb.Min.X), float32(sb.Min.Y), float32(sb.Dx()), float32(sb.Dy()), backdrop, false)
	if !l.compact {
		fillRoundRect(screen, offset(l.Panel, shadowDrop*u), panelRadius*u, dropShadow)
	}
	fillRoundRect(screen, l.Panel, panelRadius*u, panelCream)
	strokeRoundRect(screen, l.Panel, panelRadius*u, panelOutline*u, warmTaupe)

	drawFittedText(screen, p.Title(), p.titleFace, l.Title, text.AlignStart, backpackTitleMinSize, u)
	closeC := l.Close.Min.Add(l.Close.Max).Scale(0.5)
	drawIcon(screen, "cross", closeC.X, closeC.Y, closeIcon*u/2, u)
	if label, ok := p.TakeDownButton(); ok {
		r := l.TakeDown
		if l.compact {
			r = r.Inset(stickerCard * u)
		}
		p.drawTakeDown(screen, r, label, u)
	}

	for i, cell := range l.Stickers {
		c := p.choices[i]
		r := cell.Inset(stickerCard * u)
		fillRoundRect(screen, r, cardRadius*u, white)
		current := c.ID == p.current
		if current {
			strokeRoundRect(screen, r, cardRadius*u, highlightOutline*u, stickerPink)
		} else {
			strokeRoundRect(screen, r, cardRadius*u, cardOutline*u, warmTaupe)
		}
		drawFittedImage(screen, p.images[c.ID], r.Inset(stickerInset*u), !c.Unlocked)
		if current {
			drawIcon(screen, "check", r.Max.X-stickerBadge*u/2, r.Min.Y+stickerBadge*u/2, stickerBadge*u/2, u)
		}
	}
}

// drawTakeDown draws the take-down button in r: a white card with the
// sticker icon and a small cross on it, and label under them, drawn smaller
// to fit and left out below companionLabelMinSize.
func (p *StickerPicker) drawTakeDown(screen *ebiten.Image, r geom.Rect, label string, u float64) {
	fillRoundRect(screen, r, cardRadius*u, white)
	strokeRoundRect(screen, r, cardRadius*u, cardOutline*u, warmTaupe)
	h := r.Max.Y - r.Min.Y
	split := r.Min.Y + h*takeDownIconShare
	cx, cy := (r.Min.X+r.Max.X)/2, (r.Min.Y+split)/2
	radius := h*takeDownIconShare/2 - stickerDetailIconInset*u
	drawIcon(screen, "sticker", cx, cy, radius, u)
	drawIcon(screen, "cross", cx+radius*0.6, cy+radius*0.4, takeDownBadge*u/2, u)
	labelRect := geom.Rect{Min: geom.Vec{X: r.Min.X, Y: split}, Max: r.Max}.Inset(stickerDetailIconInset * u)
	drawFittedText(screen, label, p.titleFace, labelRect, text.AlignCenter, companionLabelMinSize, u)
}
