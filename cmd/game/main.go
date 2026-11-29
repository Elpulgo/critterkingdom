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
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/settings"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// options are the settings given at start: flags on the desktop, the page's
// query string in the browser.
type options struct {
	// touchPad, when given, picks the floating touch pad (true) or
	// tap-to-walk (false) for this run over the stored setting; nil when the
	// flag was not given.
	touchPad *bool
	// startMap names the map the game starts on, such as "village".
	startMap string
	// lang is the language to start in, "sv" or "en". An empty or unknown
	// value keeps Swedish.
	lang string
	// preset names the age preset, "explorer" or "little-explorer". An empty
	// or unknown value keeps Explorer.
	preset string
	// peaceful, when given, turns Peaceful mode on or off for this run over
	// the stored setting; nil when the flag was not given.
	peaceful *bool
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
	play := newSession(quests, items)
	preset := combat.PresetExplorer
	if opts.preset != "" {
		if preset, err = combat.ParsePreset(opts.preset); err != nil {
			log.Printf("preset: %v; starting on explorer", err)
		}
	}
	// The manager holds the start map's music until the audio device is
	// ready: at once on the desktop, after the first tap in the browser.
	sound := audio.NewManager(audio.NewEbitenBackend(assets.LoadMusic, assets.LoadSound))
	live := loadSettings(opts)
	// Muted before the scene asks for the start map's music, so a muted game
	// never makes a sound.
	sound.SetMuted(!live.Sound)
	// The talker needs the stack, which needs the scene, which needs the
	// talker's sink: the stack is filled in once the scene exists.
	talk := &talker{font: font, dialogues: dialogues, session: play}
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
				}
			},
		),
		world.WithAreaEntered(play.EnterArea),
		world.WithCharacters(assets.LoadCharacter),
		world.WithAudio(sound),
	}
	// The menu sink opens the settings screen over the world. Esc, Tab and
	// Start/Y press Menu too, so they open settings only until the backpack
	// lands and takes those keys over (docs/PLAN.md section 3); the gear
	// button stays the way to settings.
	sceneOpts = append(sceneOpts, world.WithMenu(func() {
		// The world only sees Menu with no overlay up, so this never opens
		// on top of a dialogue; the check keeps it that way.
		if !talk.stack.Overlaid() {
			talk.stack.Push(ui.NewSettings(font, live.Settings, live.change))
		}
	}))
	scene, err := world.NewScene(font, assets.LoadMap, opts.startMap, sceneOpts...)
	if err != nil {
		log.Fatal(err)
	}
	// One generator, seeded once from the runtime's random source, drives
	// every wild critter for the whole run.
	scene.AddWildCritters(species, rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64())))
	talk.stack = engine.NewStack(scene)
	talk.conditions = conditions{timeOfDay: scene.TimeOfDay, quests: play}
	game := engine.NewGame(talk.stack, engine.Options{
		Font:     font,
		TouchPad: live.Controls == settings.ControlsPad,
	})
	// Applies sound, pad and Peaceful mode before the first frame.
	live.attach(sound, game, scene)

	ebiten.SetWindowTitle("Critter Kingdom")
	ebiten.SetWindowSize(1280, 720)
	ebiten.SetWindowResizingMode(ebiten.WindowResizingModeEnabled)
	if err := ebiten.RunGame(game); err != nil {
		log.Fatal(err)
	}
}

// loadSettings reads the device's settings from the default store and lays
// the start flags in opts over them. A store that cannot be opened, such as
// localStorage in private browsing, is logged and the settings last for this
// run only; unreadable settings are logged and the defaults are used. The
// parts of the game to apply changes to are filled in once they exist.
func loadSettings(opts options) *liveSettings {
	store, err := save.DefaultStore()
	if err != nil {
		log.Printf("settings: %v; settings last for this run only", err)
		store = nil
	}
	s, stored, err := startSettings(store, opts)
	if err != nil {
		log.Printf("settings: %v; using the defaults", err)
	}
	return &liveSettings{Settings: s, stored: stored, store: store}
}

// newSession starts the playthrough over the quest definitions and the item
// catalog, logging every way a quest moves until the quest HUD shows it.
func newSession(quests []quest.Definition, items *inventory.Catalog) *session.Session {
	play := session.New(quests, items)
	play.OnChange(func(c quest.Change) {
		switch c.Kind {
		case quest.Progressed:
			log.Printf("quest %s: step %d at %d/%d", c.Quest, c.Step, c.Count, c.Of)
		case quest.StepAdvanced:
			log.Printf("quest %s: on step %d", c.Quest, c.Step)
		case quest.Completed:
			log.Printf("quest %s: completed, reward sticker %q item %q", c.Quest, c.Reward.Sticker, c.Reward.Item)
		default:
			log.Printf("quest %s: change %+v", c.Quest, c)
		}
	})
	return play
}

// itemKey names the item object it on the map mapName for the session.
func itemKey(mapName string, it world.ItemSpawn) session.ItemKey {
	return session.ItemKey{Map: mapName, ObjectID: it.ObjectID}
}
