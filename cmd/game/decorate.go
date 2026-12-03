package main

import (
	"log"
	"slices"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// decorator puts stickers up on the wall slots of a playthrough: its
// sticker and paw methods are the scene's WithWallSlots sinks. Pawing a slot
// opens the sticker picker over the world, and the sticker picked there, or
// the take-down, goes to the session's Decorate.
type decorator struct {
	font *text.GoTextFaceSource
	play *session.Session
	// stickers are the ids of the stickers that can go on a wall, in the
	// picker's order (see wallStickerOrder), and images their drawings by
	// id.
	stickers []string
	images   map[string]*ebiten.Image
	// push puts the picker on the stack; nil opens nothing.
	push func(engine.Overlay)
}

// options returns the scene options that draw the wall slots from the
// session's decorations and open the picker when one is pawed.
func (d *decorator) options() []world.Option {
	return []world.Option{
		world.WithStickerImages(d.images),
		world.WithWallSlots(d.sticker, d.paw),
	}
}

// sticker returns the id of the sticker the session has on the wall slot
// with Tiled object id objectID on the map mapName, "" for an empty slot.
func (d *decorator) sticker(mapName string, objectID int) string {
	id, _ := d.play.Decoration(session.ItemKey{Map: mapName, ObjectID: objectID})
	return id
}

// paw opens the sticker picker for the wall slot with Tiled object id
// objectID on the map mapName: every sticker with a drawing, unlocked as the
// session says, with the slot's sticker marked. A sticker picked there is put
// up on the slot, and the take-down button takes the slot's sticker down,
// through the session. The picker offers only unlocked stickers, so the
// session refusing one is a bug, which is logged.
func (d *decorator) paw(mapName string, objectID int) {
	if d.push == nil {
		return
	}
	key := session.ItemKey{Map: mapName, ObjectID: objectID}
	current, _ := d.play.Decoration(key)
	choices := make([]ui.StickerChoice, len(d.stickers))
	for i, id := range d.stickers {
		choices[i] = ui.StickerChoice{ID: id, Unlocked: d.play.Inventory().HasSticker(id)}
	}
	choose := func(stickerID string) {
		if err := d.play.Decorate(key, stickerID); err != nil {
			log.Printf("wall slot: %v", err)
		}
	}
	d.push(ui.NewStickerPicker(d.font, choices, d.images, current, choose, i18n.T))
}

// wallStickerOrder returns the ids of the stickers in images in the order
// the picker shows them: the critter species' stickers in the order of
// species, then the other stickers by id. A species without a drawing in
// images is left out.
func wallStickerOrder(species []critter.Species, images map[string]*ebiten.Image) []string {
	ids := make([]string, 0, len(images))
	for _, sp := range species {
		if _, ok := images[sp.ID]; ok {
			ids = append(ids, sp.ID)
		}
	}
	var rest []string
	for id := range images {
		if !slices.Contains(ids, id) {
			rest = append(rest, id)
		}
	}
	slices.Sort(rest)
	return append(ids, rest...)
}

// loadWallStickerImages loads every sticker drawing that can go on a wall,
// by sticker id.
func loadWallStickerImages() (map[string]*ebiten.Image, error) {
	data, err := assets.LoadWallStickerImages()
	if err != nil {
		return nil, err
	}
	images := make(map[string]*ebiten.Image, len(data))
	for id, img := range data {
		images[id] = ebiten.NewImageFromImage(img)
	}
	return images, nil
}
