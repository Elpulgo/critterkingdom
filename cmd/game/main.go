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
	"github.com/Elpulgo/critterkingdom/internal/engine"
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
}

// defaultStartMap is the map the game starts on when neither -map nor the
// save names another.
const defaultStartMap = "village"

// befriendSound is the sound effect played when the critter befriends a boss.
const befriendSound = "befriend"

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
	potDrops, err := assets.LoadPotDrops()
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
	portraitImages, err := assets.LoadVillagerPortraits()
	if err != nil {
		log.Fatal(err)
	}
	uiImageData, err := assets.LoadUIImages()
	if err != nil {
		log.Fatal(err)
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
	// collected is told of every item the session took in from the scene; a
	// Big Petal raises the critter's petal maximum at once. The scene exists
	// by the time the critter can pick anything up.
	collected := func(itemID string) {
		if itemID == bigPetal {
			scene.GrowMaxPetals()
		}
	}
	sceneOpts := []world.Option{
		world.WithEnemies(enemies),
		world.WithPreset(preset),
		world.WithInteraction(talk.interact),
		world.WithItems(
			func(mapName string, it world.ItemSpawn) bool {
				return play.ItemShown(itemKey(mapName, it), it.Quest)
			},
			func(mapName string, it world.ItemSpawn) {
				if err := play.Collect(itemKey(mapName, it), it.ItemID); err != nil {
					log.Printf("pick up %q (object %d on %s): %v", it.ItemID, it.ObjectID, mapName, err)
					return
				}
				collected(it.ItemID)
			},
		),
		// One generator, seeded once from the runtime's random source, rolls
		// every drop table for the whole run.
		world.WithDrops(
			rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64())),
			func(itemID string) {
				if err := play.CollectDrop(itemID); err != nil {
					log.Printf("pick up dropped %q: %v", itemID, err)
					return
				}
				collected(itemID)
			},
		),
		world.WithPots(potDrops),
		world.WithAreaEntered(func(mapName string) {
			play.EnterArea(mapName)
			markSavePoint()
		}),
		world.WithCharacters(assets.LoadCharacter),
		world.WithCharacterImages(assets.LoadCharacterImages),
		world.WithWorldArt(worldArt),
		world.WithUIImages(uiImages),
		world.WithAudio(sound),
		// Befriending a boss plays its sound; unlocking its sticker in the
		// session's inventory is a follow-up (#49).
		world.WithBossBefriended(func(world.BossBefriended) {
			sound.PlaySound(befriendSound)
		}),
	}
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
	talk.stack = engine.NewStack(scene)
	talk.conditions = conditions{timeOfDay: scene.TimeOfDay, quests: play}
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

// startScene builds the world scene the playthrough p starts on: at the
// saved position when p resumes a save, else at the start map's default
// spawn, with the petal maximum p's inventory gives (see startPetals). When a
// saved map cannot be loaded, maps having changed since the save, it logs
// that and starts on defaultStartMap's default spawn; the session's quests
// and inventory are kept either way.
func startScene(font *text.GoTextFaceSource, p playthrough, opts []world.Option) (*world.Scene, error) {
	opts = append(slices.Clip(opts), world.WithMaxPetals(startPetals(p.session)))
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

// itemKey names the item object it on the map mapName for the session.
func itemKey(mapName string, it world.ItemSpawn) session.ItemKey {
	return session.ItemKey{Map: mapName, ObjectID: it.ObjectID}
}
