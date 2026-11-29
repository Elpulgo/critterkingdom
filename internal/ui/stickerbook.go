package ui

import (
	"strconv"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
)

// StickerEntry is one critter species as the sticker book shows it.
type StickerEntry struct {
	// ID is the species id, which is also its sticker id.
	ID string
	// Name is the species' name in the book's language, or its id when
	// critters.json has no name in that language.
	Name string
	// Habitat is the species' habitat id, such as "meadow".
	Habitat string
	// SnackIcon and SnackName are the icon and the name, in the book's
	// language, of the snack the species likes.
	SnackIcon string
	SnackName string
	// Fact is the species' fun fact in the book's language, or empty when
	// critters.json has none in that language.
	Fact string
	// Unlocked is true when the player has befriended the species; a locked
	// entry is shown as a silhouette.
	Unlocked bool
	// Companion is true on the player's current companion.
	Companion bool
}

// StickerBook is the sticker book's content: one entry per critter species.
// Quest and boss stickers are not in it.
type StickerBook struct {
	entries  []StickerEntry
	unlocked int
	lang     i18n.Lang
}

// Speaker reads text aloud, such as a sticker's name and fun fact for a
// child who cannot read yet. A new call replaces speech still under way.
// The backpack treats a nil Speaker as silent.
type Speaker interface {
	Speak(lang i18n.Lang, text string)
}

// NewStickerBook returns the book for species, in their critters.json order.
// unlocked reports whether a species' sticker is unlocked, such as
// Inventory.HasSticker; companion is the current companion's species id, or
// empty for none. items gives the liked snacks' icons and names; texts are in
// lang. Only the ids of species are asked about, so a quest or boss sticker
// never shows or counts.
func NewStickerBook(species []critter.Species, unlocked func(id string) bool, companion string, items *inventory.Catalog, lang i18n.Lang) *StickerBook {
	b := &StickerBook{entries: make([]StickerEntry, 0, len(species)), lang: lang}
	for _, sp := range species {
		e := StickerEntry{
			ID:        sp.ID,
			Name:      sp.Name[string(lang)],
			Habitat:   sp.Habitat,
			SnackName: sp.Likes,
			Fact:      sp.Fact[string(lang)],
			Unlocked:  unlocked(sp.ID),
			Companion: companion != "" && companion == sp.ID,
		}
		if e.Name == "" {
			e.Name = sp.ID
		}
		if it, ok := items.Item(sp.Likes); ok {
			e.SnackIcon = it.Icon
			if name := itemName(it, lang); name != "" {
				e.SnackName = name
			}
		}
		if e.Unlocked {
			b.unlocked++
		}
		b.entries = append(b.entries, e)
	}
	return b
}

// itemName returns the item's name in lang, or empty when the item has none in it.
func itemName(it inventory.Item, lang i18n.Lang) string {
	switch lang {
	case i18n.English:
		return it.Name.EN
	case i18n.Swedish:
		return it.Name.SV
	}
	return ""
}

// Entries returns the book's entries in critters.json order. The slice is a
// copy.
func (b *StickerBook) Entries() []StickerEntry {
	return append([]StickerEntry(nil), b.entries...)
}

// Progress returns the befriended species over all species, such as "2/5".
func (b *StickerBook) Progress() string {
	return strconv.Itoa(b.unlocked) + "/" + strconv.Itoa(len(b.entries))
}

// Lang returns the language of the book's texts.
func (b *StickerBook) Lang() i18n.Lang {
	return b.lang
}

// setCompanion makes the species id the companion, and no species when id
// is empty, as a new companion choice does.
func (b *StickerBook) setCompanion(id string) {
	for i := range b.entries {
		b.entries[i].Companion = id != "" && b.entries[i].ID == id
	}
}

// hint returns e as the hint view of a silhouette shows it: unknown for the
// name, and no fact and no snack name. The habitat and the snack's icon
// stay, so the child learns where to look and what to bring.
func (e StickerEntry) hint(unknown string) StickerEntry {
	e.Name = unknown
	e.Fact = ""
	e.SnackName = ""
	return e
}

// speech returns what is read aloud when e's detail view opens: its name
// and its fact, such as "Frog. Frogs can jump many times their own
// length.", or the name alone when it has no fact in the book's language.
func (e StickerEntry) speech() string {
	if e.Fact == "" {
		return e.Name
	}
	return e.Name + ". " + e.Fact
}
