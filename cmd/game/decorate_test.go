package main

import (
	"math/rand/v2"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// wallGame is a playthrough started from save slot 1 of a store as the
// title starts it, with the shipped content and every wall sticker drawing,
// ticked through the autosaving stack on a 1280x720 screen at unit 1.
type wallGame struct {
	*hatSlot
	stack *engine.Stack
}

// startWallGame starts slot 1 of store.
func startWallGame(t *testing.T, store save.Store) *wallGame {
	t.Helper()
	quests, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	wallStickers, err := loadWallStickerImages()
	if err != nil {
		t.Fatalf("loadWallStickerImages: %v", err)
	}
	stack := engine.NewStack(nil)
	run := &autosavingStack{Stack: stack}
	plays := &playthroughs{
		store: store, quests: quests, items: items, species: species, wallStickers: wallStickers,
		wild: rand.New(rand.NewPCG(1, 2)), talk: &talker{}, snack: &snacker{},
		stack: stack, run: run,
	}
	base, err := plays.start(1, save.Critter{})
	if err != nil {
		t.Fatalf("start(1): %v", err)
	}
	stack.SetBase(base)
	return &wallGame{hatSlot: &hatSlot{run: run, hud: base.(*hudScene)}, stack: stack}
}

// houseSlot returns the first wall slot of the shipped house.
func houseSlot(t *testing.T) world.WallSlot {
	t.Helper()
	m, err := assets.LoadMap("house")
	if err != nil {
		t.Fatalf("LoadMap(house): %v", err)
	}
	slots := m.WallSlots()
	if len(slots) == 0 {
		t.Fatal("the house has no wall slots")
	}
	return slots[0]
}

// writeHouseSlot writes slot 1 of a new store: a game in the house with the
// critter's feet in the cell below slot, holding the stickers unlocked, with
// the sticker onWall on slot, "" for none.
func writeHouseSlot(t *testing.T, slot world.WallSlot, onWall string, unlocked ...string) save.Store {
	t.Helper()
	below := geom.Vec{X: (slot.Rect.Min.X + slot.Rect.Max.X) / 2, Y: slot.Rect.Max.Y + 12}
	state := session.State{Inventory: inventory.State{Items: map[string]int{}, Stickers: unlocked}}
	if onWall != "" {
		state.Decor = []session.Decoration{{Map: "house", ObjectID: slot.ObjectID, Sticker: onWall}}
	}
	store := save.FileStore{Dir: t.TempDir()}
	sg := save.SaveGame{Progress: &save.Progress{Map: "house", X: below.X, Y: below.Y, Session: state}}
	if err := save.Write(store, "slot1", sg); err != nil {
		t.Fatalf("Write(slot1): %v", err)
	}
	return store
}

// pawWall turns the critter to the wall above it and paws, which opens the
// sticker picker for the slot there.
func (g *wallGame) pawWall(t *testing.T) {
	t.Helper()
	g.tick(t, engine.Input{Move: geom.Vec{Y: -1}})
	g.tick(t, engine.Input{Paw: true})
	if !g.stack.Overlaid() {
		t.Fatal("pawing the wall slot opened no picker")
	}
}

// tapSticker taps the picker's cell of the sticker id, in the order the
// picker shows the shipped wall stickers.
func (g *wallGame) tapSticker(t *testing.T, id string) {
	t.Helper()
	order := wallStickerOrder(g.hud.species, g.hud.wall.images)
	i := slices.Index(order, id)
	if i < 0 {
		t.Fatalf("the picker offers %v; want %q among them", order, id)
	}
	g.tap(t, ui.LayoutStickerPicker(1280, 720, 1, len(order)).Stickers[i])
}

// decoration returns the session's sticker on slot of the house.
func (g *wallGame) decoration(slot world.WallSlot) string {
	id, _ := g.hud.play.Decoration(session.ItemKey{Map: "house", ObjectID: slot.ObjectID})
	return id
}

func TestDecorate_AStickerPutOnTheHouseWallIsOnTheSameSlotAfterLoadingTheSave(t *testing.T) {
	slot := houseSlot(t)
	store := writeHouseSlot(t, slot, "", "frog")
	g := startWallGame(t, store)

	g.pawWall(t)
	g.tapSticker(t, "frog")

	if g.stack.Overlaid() {
		t.Error("the picker is still open after tapping the frog")
	}
	if got := g.decoration(slot); got != "frog" {
		t.Errorf("session sticker on the slot = %q; want %q", got, "frog")
	}
	if got := startWallGame(t, store).hud.wall.sticker("house", slot.ObjectID); got != "frog" {
		t.Errorf("scene's sticker on the slot after loading the autosave = %q; want %q", got, "frog")
	}
}

func TestDecorate_TakingTheStickerDownEmptiesTheSlot(t *testing.T) {
	slot := houseSlot(t)
	store := writeHouseSlot(t, slot, "frog", "frog")
	g := startWallGame(t, store)
	if got := g.hud.wall.sticker("house", slot.ObjectID); got != "frog" {
		t.Fatalf("scene's sticker on the slot before taking it down = %q; want the saved %q", got, "frog")
	}

	g.pawWall(t)
	g.tap(t, ui.LayoutStickerPicker(1280, 720, 1, len(g.hud.wall.stickers)).TakeDown)

	if got := g.decoration(slot); got != "" {
		t.Errorf("session sticker on the slot after taking it down = %q; want none", got)
	}
	if got := startWallGame(t, store).hud.wall.sticker("house", slot.ObjectID); got != "" {
		t.Errorf("scene's sticker on the slot after loading the autosave = %q; want none", got)
	}
}

func TestDecorate_AStickerNotUnlockedCannotBePutUpThroughThePicker(t *testing.T) {
	slot := houseSlot(t)
	store := writeHouseSlot(t, slot, "", "frog")
	g := startWallGame(t, store)

	g.pawWall(t)
	g.tapSticker(t, "bird")

	if !g.stack.Overlaid() {
		t.Error("the picker closed on a tap on the locked bird")
	}
	if got := g.decoration(slot); got != "" {
		t.Errorf("session sticker on the slot after tapping the locked bird = %q; want none", got)
	}
}
