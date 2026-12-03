package main

import (
	"log"
	"math/rand/v2"
	"slices"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/ui"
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
	// rewards are what each boss hands over when first befriended, by
	// boss id.
	rewards map[string]combat.BossReward
	// opts are the world options every playthrough shares; start adds the
	// ones that need the playthrough's session and critter.
	opts []world.Option
	// species are the wild critters, spawned with the generator wild, and
	// the critter species the sticker book lists and the companion is
	// chosen from; stickers are their sticker images by species id.
	species  []critter.Species
	stickers map[string]*ebiten.Image
	// hats are the hat drawings by item id, which the world draws on the
	// critter's head and the backpack's hat page shows.
	hats map[string]*ebiten.Image
	// wallStickers are the sticker drawings that can go on a wall slot, by
	// sticker id; see decorator.
	wallStickers map[string]*ebiten.Image
	wild         *rand.Rand
	// drops rolls what defeated enemies and lifted pots drop.
	drops *rand.Rand
	// preset is the -preset / ?preset= start option, "" when not given, and
	// arrow the -arrow / ?arrow= one; see choosePreset and arrowEnabled.
	preset string
	arrow  string
	// game runs the stack; a preset turns its touch pad off or on.
	game *engine.Game
	// newPicker returns the preset picker pushed when a slot has no preset.
	newPicker func() *ui.PresetPicker
	// sound plays the HUD's fanfare and the befriend sound; nil plays
	// nothing.
	sound fanfare
	// settings are the live device settings, which the gear button opens
	// and which follow the playthrough's scene.
	settings *liveSettings
	// talk and snack get the playthrough's session and scene.
	talk  *talker
	snack *snacker
	// stack is the game's stack, and run the autosaving stack around it,
	// which gets the playthrough's autosaver.
	stack *engine.Stack
	run   *autosavingStack

	// begin sets the playthrough start last built going; see play.
	begin func()
}

// play starts the playthrough saved in save slot slot with start, sets it as
// the stack's base, and then sets it going: the live settings are applied to
// its scene, the gear button opens the settings over it, and the start
// option's or the slot's saved preset is applied, or, when the slot has
// none, the preset picker is pushed over the paused world. The preset comes
// after the settings, so Little Explorer's tap-to-walk wins at start. The
// picker is pushed only after the base is set, since setting the base drops
// every overlay.
func (p *playthroughs) play(slot int, chosen save.Critter) error {
	hud, err := p.start(slot, chosen)
	if err != nil {
		return err
	}
	p.stack.SetBase(hud)
	p.begin()
	return nil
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
	play.SetSpecies(speciesIDs(p.species))
	// scene is filled in once it exists; the autosaver reads its position
	// only when it flushes, after a tick, never while NewScene runs.
	var scene *world.Scene
	// presets applies a preset during play and holds the name the
	// autosaver writes to the slot, "" while none is picked; it starts as
	// the slot's saved one. Its scene, game and HUD are filled in once they
	// exist.
	presets := &presetApplier{
		stack:         p.stack,
		game:          p.game,
		arrow:         p.arrow,
		loadAtlas:     loadAtlas,
		markSavePoint: func() {},
		name:          loaded.preset,
	}
	var autosaver *save.Autosaver
	markSavePoint := func() {}
	if loaded.autosave {
		autosaver = newSlotAutosaver(p.store, key, loaded.critter, play,
			func() (string, geom.Vec) { return scene.Position() },
			func() string { return presets.name })
		markSavePoint = autosaver.MarkDirty
	}
	presets.markSavePoint = markSavePoint
	play.OnSavePoint(markSavePoint)
	// The start's preset: the start option's, else the slot's saved one,
	// else ask is true and the scene starts on Explorer under the picker.
	preset, ask := choosePreset(p.preset, loaded.preset)
	p.talk.session = play
	p.snack.session = play
	// collected is told of every item the session took in from the scene;
	// an item with ability inventory.AbilityExtraPetal, such as the Big
	// Petal, raises the critter's petal maximum at once. The scene exists by
	// the time the critter can pick anything up.
	collected := func(itemID string) {
		if p.items.Ability(itemID) == inventory.AbilityExtraPetal {
			scene.GrowMaxPetals()
		}
	}
	opts := append(slices.Clip(p.opts),
		world.WithPreset(preset),
		world.WithCritter(c.Species, c.Colour),
		world.WithHatImages(p.hats),
		world.WithItems(
			shownItems(play),
			func(mapName string, it world.ItemSpawn) {
				if err := play.Collect(itemKey(mapName, it), it.ItemID); err != nil {
					log.Printf("pick up %q (object %d on %s): %v", it.ItemID, it.ObjectID, mapName, err)
					return
				}
				collected(it.ItemID)
			},
		),
		world.WithDrops(p.drops, func(itemID string) {
			if err := play.CollectDrop(itemID); err != nil {
				log.Printf("pick up dropped %q: %v", itemID, err)
				return
			}
			collected(itemID)
		}),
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
		world.WithGates(
			holdsAbility(play),
			func(mapName string, objectID int) bool {
				return play.BrambleCut(session.ItemKey{Map: mapName, ObjectID: objectID})
			},
			func(mapName string, objectID int) {
				play.CutBramble(session.ItemKey{Map: mapName, ObjectID: objectID})
			},
		),
		world.WithAreaEntered(func(mapName string) {
			play.EnterArea(mapName)
			markSavePoint()
		}),
		world.WithOpenGates(gateOpen(play, p.species)),
		world.WithQuestDone(questDone(play)),
	)
	opts = append(opts, bossOptions(play, p.rewards, p.sound, func() { scene.GrowMaxPetals() })...)
	opts = append(opts, fightOptions(play)...)
	opts = append(opts, weaponOptions(play)...)
	// Pawing a wall slot opens the sticker picker over the world.
	wall := &decorator{
		font:     p.font,
		play:     play,
		stickers: wallStickerOrder(p.species, p.wallStickers),
		images:   p.wallStickers,
		push:     p.stack.Push,
	}
	opts = append(opts, wall.options()...)
	scene, err = startScene(p.font, loaded, opts)
	if err != nil {
		return nil, err
	}
	if err := scene.AddWildCritters(p.species, p.wild); err != nil {
		return nil, err
	}
	// A resumed save's companion follows from the start.
	showCompanion(scene, play, p.species)
	// And its worn hat is on the critter from the start.
	scene.SetHat(play.Hat())
	// The HUD starts with no arrow; the preset turns it on.
	hud := newHUDScene(p.font, scene, play, nil)
	hud.overlaid = p.stack.Overlaid
	hud.push = p.stack.Push
	hud.items = p.items
	hud.species = p.species
	hud.stickers = p.stickers
	hud.hats = p.hats
	hud.wall = wall
	hud.sound = p.sound
	p.talk.stack = p.stack
	p.talk.conditions = conditions{timeOfDay: scene.TimeOfDay, quests: play}
	play.SetTimeOfDay(func() string { return string(scene.TimeOfDay()) })
	p.snack.stack, p.snack.scene = p.stack, scene
	p.run.autosaver = autosaver
	presets.scene, presets.hud = scene, hud
	p.begin = func() {
		// The hud only updates with no overlay up, so the settings never
		// open over a dialogue.
		hud.openSettings = func() {
			p.stack.Push(ui.NewSettings(p.font, p.settings.Settings, p.settings.change))
		}
		p.settings.attach(p.settings.sound, p.game, scene)
		presets.start(preset, ask, p.newPicker)
	}
	return hud, nil
}

// weaponOptions returns the scene options that let the weapon in use in
// play's inventory decide each swing: its damage (swingDamage) and whether it
// shoots a sparkle (shootsSparkle).
func weaponOptions(play *session.Session) []world.Option {
	return []world.Option{
		world.WithSwingDamage(swingDamage(play)),
		world.WithSparkle(shootsSparkle(play)),
	}
}

// weaponInUse returns the weapon in use among those play's inventory owns:
// the newest in combat's weapon order, whatever order they were granted in.
func weaponInUse(play *session.Session) string {
	return combat.WeaponInUse(play.Inventory().Weapons())
}

// swingDamage returns the function the scene asks on each swing for its
// damage: that of the weapon in use (weaponInUse), read anew each time so a
// weapon granted during play applies at once.
func swingDamage(play *session.Session) func() int {
	return func() int {
		return combat.WeaponDamage(weaponInUse(play))
	}
}

// shootsSparkle returns the function the scene asks on each swing whether it
// shoots a sparkle: whether the weapon in use (weaponInUse) is one that
// shoots, such as the Sparkle Wand, read anew each time so a weapon granted
// during play applies at once.
func shootsSparkle(play *session.Session) func() bool {
	return func() bool {
		return combat.ShootsSparkle(weaponInUse(play))
	}
}
