// Command game runs Critter Kingdom, on the desktop or, built for js/wasm, in
// the browser.
package main

import (
	"log"
	"math/rand/v2"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/audio"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/guide"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// options are the settings given at start: flags on the desktop, the page's
// query string in the browser.
type options struct {
	// touchPad turns on the floating touch pad.
	touchPad bool
	// startMap names the map the game starts on, such as "village".
	startMap string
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

// defaultStartMap is the map the game starts on unless -map names another.
const defaultStartMap = "village"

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
	play := session.New(quests, items)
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
	talk := &talker{font: font, dialogues: dialogues, session: play}
	sceneOpts := []world.Option{
		world.WithEnemies(enemies),
		world.WithPreset(preset),
		world.WithInteraction(talk.interact),
		world.WithItems(
			shownItems(play),
			func(mapName string, it world.ItemSpawn) {
				if err := play.Collect(itemKey(mapName, it), it.ItemID); err != nil {
					log.Printf("pick up %q (object %d on %s): %v", it.ItemID, it.ObjectID, mapName, err)
				}
			},
		),
		world.WithAreaEntered(play.EnterArea),
		world.WithCharacters(assets.LoadCharacter),
		world.WithAudio(sound),
	}
	if opts.peaceful {
		sceneOpts = append(sceneOpts, world.WithPeaceful())
	}
	scene, err := world.NewScene(font, assets.LoadMap, opts.startMap, sceneOpts...)
	if err != nil {
		log.Fatal(err)
	}
	// One generator, seeded once from the runtime's random source, drives
	// every wild critter for the whole run.
	scene.AddWildCritters(species, rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64())))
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
	hud.sound = sound
	talk.conditions = conditions{timeOfDay: scene.TimeOfDay, quests: play}
	game := engine.NewGame(talk.stack, engine.Options{
		Font:     font,
		TouchPad: opts.touchPad,
	})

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

// itemKey names the item object it on the map mapName for the session.
func itemKey(mapName string, it world.ItemSpawn) session.ItemKey {
	return session.ItemKey{Map: mapName, ObjectID: it.ObjectID}
}
