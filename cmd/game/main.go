// Command game runs Critter Kingdom, on the desktop or, built for js/wasm, in
// the browser.
package main

import (
	"log"
	"math/rand/v2"
	"slices"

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
	"github.com/Elpulgo/critterkingdom/internal/title"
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
	// title starts on the title screen. Without it the game starts straight
	// in the world, as the fox in its first coat.
	title bool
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
	store := openStore(save.DefaultStore)
	settings, err := save.ReadSettings(store)
	if err != nil {
		log.Printf("%v; using the default settings", err)
	}
	// A -lang or ?lang= start option wins for this run only; it is not
	// written to the settings.
	lang, err := startLanguage(opts.lang, settings.Lang)
	if err != nil {
		log.Print(err)
	}
	if err := i18n.SetLanguage(lang); err != nil {
		log.Printf("lang %q: %v; starting in %s", lang, err, i18n.Language())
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
	if opts.peaceful {
		sceneOpts = append(sceneOpts, world.WithPeaceful())
	}
	// One generator, seeded once from the runtime's random source, drives
	// every wild critter for the whole run.
	wild := rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))
	// newWorld builds the world scene on the start map. Without extra
	// options the critter is the fox in its first coat.
	newWorld := func(extra ...world.Option) *world.Scene {
		scene, err := world.NewScene(font, assets.LoadMap, opts.startMap, append(slices.Clone(sceneOpts), extra...)...)
		if err != nil {
			log.Fatal(err)
		}
		scene.AddWildCritters(species, wild)
		talk.conditions = conditions{timeOfDay: scene.TimeOfDay, quests: play}
		return scene
	}
	if opts.title {
		// The title's settings error is the one already logged above.
		titleScene, _ := title.NewScene(font, store, i18n.T, sound, func(slot int, c save.Critter) {
			log.Printf("slot %d: playing %s %s %q", slot, c.Colour, c.Species, c.Name)
			talk.stack.SetBase(newWorld(world.WithCritter(c.Species, c.Colour)))
		}, title.WithNamePrompt(namePrompt()))
		talk.stack = engine.NewStack(titleScene)
	} else {
		talk.stack = engine.NewStack(newWorld())
	}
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
