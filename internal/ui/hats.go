package ui

import (
	"github.com/hajimehoshi/ebiten/v2"
)

// HatEntry is one held hat as the backpack's hat page shows it.
type HatEntry struct {
	// ID is the hat's item id, such as "glow_hat", which also keys its
	// image.
	ID string
	// Worn is true on the hat the critter wears; its card is marked.
	Worn bool
}

// WithHats gives the hat page its hats, first to last, with their images
// by item id, such as those of assets.LoadHatImages, and the wear function
// a tap on a hat calls: with the hat's id to wear it, or with "" on the worn
// hat to take it off. The page then shows the new choice. The hat page is
// one of the tabbed backpack's pages, so a backpack without a sticker book
// does not show it. With no hats the page is empty, and a nil wear makes a
// tap on a hat do nothing. hats is copied. It returns b.
func (b *Backpack) WithHats(hats []HatEntry, images map[string]*ebiten.Image, wear func(itemID string)) *Backpack {
	b.hats = append([]HatEntry(nil), hats...)
	b.hatImages = images
	b.wear = wear
	return b
}

// Hats returns the hat page's hats as shown, the worn one marked. The slice
// is a copy.
func (b *Backpack) Hats() []HatEntry {
	return append([]HatEntry(nil), b.hats...)
}

// tapHat is a tap on the i-th hat's card: it takes the hat off when it is
// worn and wears it otherwise, tells wear, and marks the new choice. It does
// nothing without wear.
func (b *Backpack) tapHat(i int) {
	if b.wear == nil {
		return
	}
	id := b.hats[i].ID
	if b.hats[i].Worn {
		id = ""
	}
	b.wear(id)
	for j := range b.hats {
		b.hats[j].Worn = id != "" && b.hats[j].ID == id
	}
}
