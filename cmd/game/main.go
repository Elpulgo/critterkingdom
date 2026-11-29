// Command game runs Critter Kingdom, on the desktop or, built for js/wasm, in
// the browser.
package main

import (
	"log"
	"math/rand/v2"
	"slices"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/audio"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/guide"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// options are the settings given at start: flags on the desktop, the page's
// query string in the browser.
type options struct {
	// touchPad turns on the floating touch pad.
	touchPad bool
	// startMap names the map the game starts on, such as "village"; "" when
	// not given, so the saved map or defaultStartMap applies.
	startMap string
	// slot is the save slot, 1 to save.SlotCount, the game loads at start.
	slot int
	// lang is the language to start in, "sv" or "en". An empty or unknown
	// value keeps Swedish.
	lang string
	// preset names the age preset, "explorer" or "little-explorer". An empty
	// or unknown value keeps Explorer.
	preset string
	// peaceful puts every enemy to sleep.
	peaceful bool
	// arrow forces the helper arrow on with "on" or "1" and off with "off"
	// or "0". Empty or anything else leaves it to the preset.
	arrow string
}

// defaultStartMap is the map the game starts on when neither -map nor the
// save names another.
const defaultStartMap = "village"

// befriendSound is the sound effect played when the critter befriends a boss.
const befriendSound = "befriend"

// bossSnack is the item the critter feeds a hungry boss, taken from the
// inventory when the player holds one.
const bossSnack = "berry"

func main() {
	opts := parseOptions()
	font, err := assets.LoadFont()
	if err != nil {
		log.Fatal(err)
	}
	strs, err := assets.LoadStrings()
	if err != nil {
		log.Fatal(err)
	}
	i18n.Use(strs)
	if opts.lang != "" {
		if err := i18n.SetLanguage(i18n.Lang(opts.lang)); err != nil {
			log.Printf("lang %q: %v; starting in %s", opts.lang, err, i18n.Language())
		}
	}
	species, err := assets.LoadCritters()
	if err != nil {
		log.Fatal(err)
	}
	enemies, err := assets.LoadEnemies()
	if err != nil {
		log.Fatal(err)
	}
	dialogues, err := assets.LoadDialogues()
	if err != nil {
		log.Fatal(err)
	}
	quests, err := assets.LoadQuests()
	if err != nil {
		log.Fatal(err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		log.Fatal(err)
	}
	worldArt, err := assets.LoadWorldArt()
	if err != nil {
		log.Fatal(err)
	}
	portraits, uiImages, err := loadInterfaceImages()
	if err != nil {
		log.Fatal(err)
	}
	stickers, err := loadStickerImages(species)
	if err != nil {
		log.Fatal(err)
	}
	slotKey, err := save.SlotKey(opts.slot)
	if err != nil {
		// parseOptions already turned a bad slot into slot 1.
		log.Fatal(err)
	}
	store, err := save.DefaultStore()
	if err != nil {
		log.Printf("save %s: %v; playing without saving", slotKey, err)
	}
	loaded := loadPlaythrough(store, slotKey, opts.startMap, quests, items)
	play := loaded.session
	play.SetSpecies(speciesIDs(species))
	// scene is filled in once it exists; the autosaver reads its position
	// only when it flushes, after a tick, never while NewScene runs.
	var scene *world.Scene
	var autosaver *save.Autosaver
	markSavePoint := func() {}
	if loaded.autosave {
		autosaver = save.NewAutosaver(store, slotKey, func() save.SaveGame {
			return save.Capture(loaded.critter, play, scene.Position)
		})
		markSavePoint = autosaver.MarkDirty
	}
	play.OnSavePoint(markSavePoint)
	preset := combat.PresetExplorer
	if opts.preset != "" {
		if preset, err = combat.ParsePreset(opts.preset); err != nil {
			log.Printf("preset: %v; starting on explorer", err)
		}
	}
	// The manager holds the start map's music until the audio device is
	// ready: at once on the desktop, after the first tap in the browser.
	sound := audio.NewManager(audio.NewEbitenBackend(assets.LoadMusic, assets.LoadSound))
	// The talker needs the stack, which needs the scene, which needs the
	// talker's sink: the stack is filled in once the scene exists.
	talk := &talker{font: font, dialogues: dialogues, session: play, portraits: portraits, images: uiImages}
	// The snacker, likewise, gets the stack and the scene once they exist.
	snack := &snacker{font: font, catalog: items, session: play, sounds: sound}
	sceneOpts := []world.Option{
		world.WithEnemies(enemies),
		world.WithPreset(preset),
		world.WithInteraction(talk.interact),
		world.WithWildEncounter(snack.encounter),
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
		world.WithCharacters(assets.LoadCharacter),
		world.WithCharacterImages(assets.LoadCharacterImages),
		world.WithWorldArt(worldArt),
		world.WithUIImages(uiImages),
		world.WithAudio(sound),
	}
	sceneOpts = append(sceneOpts, bossOptions(play, sound)...)
	if opts.peaceful {
		sceneOpts = append(sceneOpts, world.WithPeaceful())
	}
	scene, err = startScene(font, loaded, sceneOpts)
	if err != nil {
		log.Fatal(err)
	}
	// One generator, seeded once from the runtime's random source, drives
	// every wild critter for the whole run.
	if err := scene.AddWildCritters(species, rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))); err != nil {
		log.Fatal(err)
	}
	// A resumed save's companion follows from the start.
	showCompanion(scene, play, species)
	var atlas *guide.Atlas
	if arrowEnabled(preset, opts.arrow) {
		names, err := assets.MapNames()
		if err != nil {
			log.Fatal(err)
		}
		if atlas, err = guide.NewAtlas(assets.LoadMap, names); err != nil {
			log.Fatal(err)
		}
	}
	hud := newHUDScene(font, scene, play, atlas)
	talk.stack = engine.NewStack(hud)
	hud.overlaid = talk.stack.Overlaid
	hud.push = talk.stack.Push
	hud.items = items
	hud.species = species
	hud.stickers = stickers
	hud.sound = sound
	talk.conditions = conditions{timeOfDay: scene.TimeOfDay, quests: play}
	snack.stack, snack.scene = talk.stack, scene
	var run engine.Scene = talk.stack
	if autosaver != nil {
		run = &autosavingStack{Stack: talk.stack, autosaver: autosaver}
	}
	game, err := engine.NewGame(run, engine.Options{
		Font:     font,
		TouchPad: opts.touchPad,
		UIImages: uiImages,
	})
	if err != nil {
		log.Fatal(err)
	}

	ebiten.SetWindowTitle("Critter Kingdom")
	ebiten.SetWindowSize(1280, 720)
	ebiten.SetWindowResizingMode(ebiten.WindowResizingModeEnabled)
	if err := ebiten.RunGame(game); err != nil {
		log.Fatal(err)
	}
}

// shownItems returns whether the item it on the map mapName lies there to be
// picked up now, as play says.
func shownItems(play *session.Session) func(mapName string, it world.ItemSpawn) bool {
	return func(mapName string, it world.ItemSpawn) bool {
		return play.ItemShown(itemKey(mapName, it), it.Quest)
	}
}

// startScene builds the world scene the playthrough p starts on: at the
// saved position when p resumes a save, else at the start map's default
// spawn. When a saved map cannot be loaded, maps having changed since the
// save, it logs that and starts on defaultStartMap's default spawn; the
// session's quests and inventory are kept either way.
func startScene(font *text.GoTextFaceSource, p playthrough, opts []world.Option) (*world.Scene, error) {
	if !p.resume {
		return world.NewScene(font, assets.LoadMap, p.startMap, opts...)
	}
	resumed := append(slices.Clip(opts), world.WithStartAt(p.startAt))
	scene, err := world.NewScene(font, assets.LoadMap, p.startMap, resumed...)
	if err == nil || p.startMap == defaultStartMap {
		return scene, err
	}
	log.Printf("saved map %q: %v; starting on %s", p.startMap, err, defaultStartMap)
	return world.NewScene(font, assets.LoadMap, defaultStartMap, opts...)
}

// loadInterfaceImages loads the villager portraits, by villager id and then
// face, and the interface images, by name.
func loadInterfaceImages() (map[string]map[string]*ebiten.Image, map[string]*ebiten.Image, error) {
	portraitImages, err := assets.LoadVillagerPortraits()
	if err != nil {
		return nil, nil, err
	}
	uiImageData, err := assets.LoadUIImages()
	if err != nil {
		return nil, nil, err
	}
	uiImages := make(map[string]*ebiten.Image, len(uiImageData))
	for name, img := range uiImageData {
		uiImages[name] = ebiten.NewImageFromImage(img)
	}
	portraits := make(map[string]map[string]*ebiten.Image, len(portraitImages))
	for id, faces := range portraitImages {
		portraits[id] = make(map[string]*ebiten.Image, len(faces))
		for face, img := range faces {
			portraits[id][face] = ebiten.NewImageFromImage(img)
		}
	}
	return portraits, uiImages, nil
}

// loadStickerImages loads the sticker image of each of species, by species
// id.
func loadStickerImages(species []critter.Species) (map[string]*ebiten.Image, error) {
	data, err := assets.LoadStickerImages(species)
	if err != nil {
		return nil, err
	}
	stickers := make(map[string]*ebiten.Image, len(data))
	for id, img := range data {
		stickers[id] = ebiten.NewImageFromImage(img)
	}
	return stickers, nil
}

// speciesIDs returns the ids of species in their order, the critter species
// the session lets become the companion.
func speciesIDs(species []critter.Species) []string {
	ids := make([]string, len(species))
	for i, sp := range species {
		ids[i] = sp.ID
	}
	return ids
}

// showCompanion makes the session's companion, one of species, follow the
// critter in scene, or sends the scene's companion away when the session has
// none. A companion id that is no species in species, as a save from older
// game data may hold, or one the scene has no art for, is logged and leaves
// the scene without a companion; the session is left as it is.
func showCompanion(scene *world.Scene, play *session.Session, species []critter.Species) {
	var sp *critter.Species
	if id, ok := play.Companion(); ok {
		i := slices.IndexFunc(species, func(s critter.Species) bool { return s.ID == id })
		if i < 0 {
			log.Printf("companion %q: not a critter species; playing without a companion", id)
		} else {
			sp = &species[i]
		}
	}
	if err := scene.SetCompanion(sp); err != nil {
		log.Printf("%v; playing without a companion", err)
		// The scene keeps the companion it had on an error; it must not
		// show one the session no longer has.
		_ = scene.SetCompanion(nil)
	}
}

// bossOptions returns the scene options that befriend a boss in play:
// feeding it takes a bossSnack when the player holds one, and is no less a
// befriending without, and befriending it unlocks its sticker, reaching a
// save point, and plays befriendSound on sound.
func bossOptions(play *session.Session, sound *audio.Manager) []world.Option {
	return []world.Option{
		world.WithBossFed(func() bool {
			return play.Spend(bossSnack)
		}),
		world.WithBossBefriended(func(ev world.BossBefriended) {
			play.UnlockSticker(ev.Sticker)
			sound.PlaySound(befriendSound)
		}),
	}
}

// itemKey names the item object it on the map mapName for the session.
func itemKey(mapName string, it world.ItemSpawn) session.ItemKey {
	return session.ItemKey{Map: mapName, ObjectID: it.ObjectID}
}
