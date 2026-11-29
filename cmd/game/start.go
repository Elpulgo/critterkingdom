package main

import (
	"log"
	"math/rand/v2"
	"slices"

	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/guide"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// playthroughs starts the playthrough saved in a slot, the same way for the
// title's start and for -title=false: what the run shares is held here, and
// start builds what belongs to one playthrough (its session, autosaver,
// world scene and HUD).
type playthroughs struct {
	font  *text.GoTextFaceSource
	store save.Store
	// startMap is the -map option, "" when not given.
	startMap string
	quests   []quest.Definition
	items    *inventory.Catalog
	// opts are the world options every playthrough shares; start adds the
	// ones that need the playthrough's session and critter.
	opts []world.Option
	// species are the wild critters, spawned with the generator wild.
	species []critter.Species
	wild    *rand.Rand
	// atlas finds the helper arrow's target; nil shows no arrow.
	atlas *guide.Atlas
	// sound plays the HUD's fanfare; nil plays nothing.
	sound fanfare
	// talk and snack get the playthrough's session and scene.
	talk  *talker
	snack *snacker
	// stack is the game's stack, and run the autosaving stack around it,
	// which gets the playthrough's autosaver.
	stack *engine.Stack
	run   *autosavingStack
}

// start loads the playthrough saved in save slot slot with loadPlaythrough
// and returns the HUD over its world scene, for the stack's base. The game
// resumes the slot's saved map, position and session, and autosaves to that
// slot only. The critter is the one saved in the slot; when the slot holds
// none (the title could not write its new critter, or the title was skipped
// on an empty slot), it is chosen, which for the zero Critter is the fox in
// its first coat.
func (p *playthroughs) start(slot int, chosen save.Critter) (engine.Scene, error) {
	key, err := save.SlotKey(slot)
	if err != nil {
		return nil, err
	}
	loaded := loadPlaythrough(p.store, key, p.startMap, p.quests, p.items)
	if loaded.critter == (save.Critter{}) {
		loaded.critter = chosen
	}
	c := loaded.critter
	log.Printf("slot %d: playing %s %s %q", slot, c.Colour, c.Species, c.Name)
	play := loaded.session
	// scene is filled in once it exists; the autosaver reads its position
	// only when it flushes, after a tick, never while NewScene runs.
	var scene *world.Scene
	var autosaver *save.Autosaver
	markSavePoint := func() {}
	if loaded.autosave {
		autosaver = save.NewAutosaver(p.store, key, func() save.SaveGame {
			return save.Capture(loaded.critter, play, scene.Position)
		})
		markSavePoint = autosaver.MarkDirty
	}
	play.OnSavePoint(markSavePoint)
	p.talk.session = play
	p.snack.session = play
	opts := append(slices.Clip(p.opts),
		world.WithCritter(c.Species, c.Colour),
		world.WithItems(
			shownItems(play),
			func(mapName string, it world.ItemSpawn) {
				if err := play.Collect(itemKey(mapName, it), it.ItemID); err != nil {
					log.Printf("pick up %q (object %d on %s): %v", it.ItemID, it.ObjectID, mapName, err)
				}
			},
		),
		world.WithPuzzles(
			func(mapName, puzzleID string) bool {
				return play.PuzzleSolved(session.PuzzleKey{Map: mapName, ID: puzzleID})
			},
			func(mapName, puzzleID string) {
				play.SolvePuzzle(session.PuzzleKey{Map: mapName, ID: puzzleID})
			},
		),
		world.WithDoors(
			func(mapName string, objectID int) bool {
				return play.DoorOpened(session.ItemKey{Map: mapName, ObjectID: objectID})
			},
			func(mapName string, objectID int) bool {
				return play.UnlockDoor(session.ItemKey{Map: mapName, ObjectID: objectID})
			},
		),
		world.WithAreaEntered(func(mapName string) {
			play.EnterArea(mapName)
			markSavePoint()
		}),
	)
	scene, err = startScene(p.font, loaded, opts)
	if err != nil {
		return nil, err
	}
	if err := scene.AddWildCritters(p.species, p.wild); err != nil {
		return nil, err
	}
	hud := newHUDScene(p.font, scene, play, p.atlas)
	hud.overlaid = p.stack.Overlaid
	hud.push = p.stack.Push
	hud.items = p.items
	hud.sound = p.sound
	p.talk.stack = p.stack
	p.talk.conditions = conditions{timeOfDay: scene.TimeOfDay, quests: play}
	p.snack.stack, p.snack.scene = p.stack, scene
	p.run.autosaver = autosaver
	return hud, nil
}
