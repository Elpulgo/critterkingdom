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
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/settings"
	"github.com/Elpulgo/critterkingdom/internal/title"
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
	// startMap names the map the game starts on, such as "village"; "" when
	// not given, so the saved map or defaultStartMap applies.
	startMap string
	// slot is the -slot flag or the ?slot= query value as given, naming
	// the save slot the game loads at start when the title is skipped; see
	// startSlot.
	slot string
	// slotGiven is true when -slot or ?slot= was given at all, as the
	// flag's default alone cannot tell.
	slotGiven bool
	// lang is the language to start in, "sv" or "en". An empty or unknown
	// value keeps Swedish.
	lang string
	// preset names the age preset, "explorer" or "little-explorer"; "" when
	// not given, so the slot's saved preset applies, or the picker asks for
	// one. An unknown value gives Explorer.
	preset string
	// peaceful, when given, turns Peaceful mode on or off for this run over
	// the stored setting; nil when the flag was not given.
	peaceful *bool
	// arrow forces the helper arrow on with "on" or "1" and off with "off"
	// or "0". Empty or anything else leaves it to the preset.
	arrow string
	// title starts on the title screen, where the player picks the slot.
	// Without it the game starts straight in the world, playing slot.
	title bool
}

// defaultStartMap is the map the game starts on when neither -map nor the
// save names another.
const defaultStartMap = "village"

// befriendSound is the sound effect played when the critter befriends a boss.
const befriendSound = "befriend"

// rewardSound is the sound effect played after befriendSound when a boss
// hands over its rewards, on the first befriending only.
const rewardSound = "chest"

// bossSnack is the item the critter feeds a hungry boss, taken from the
// inventory when the player holds one.
const bossSnack = "berry"

func main() {
	// The browser bundle reads its files from assets.pack: mount it before
	// anything is loaded. Other builds use the embedded files.
	mountAssets()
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
	saved, err := save.ReadSettings(store)
	if err != nil {
		log.Printf("%v; using the default settings", err)
	}
	// A -lang or ?lang= start option wins for this run only; it is not
	// written to the settings.
	lang, err := startLanguage(opts.lang, saved.Lang)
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
	rewards, err := assets.LoadBossRewards()
	if err != nil {
		log.Fatal(err)
	}
	worldArt, err := loadWorldArt()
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
	hats, err := loadHatImages(items)
	if err != nil {
		log.Fatal(err)
	}
	wallStickers, err := loadWallStickerImages()
	if err != nil {
		log.Fatal(err)
	}
	// The manager holds the start map's music until the audio device is
	// ready: at once on the desktop, after the first tap in the browser.
	sound := audio.NewManager(audio.NewEbitenBackend(assets.LoadMusic, assets.LoadSound))
	live := loadSettings(store, opts)
	// Muted before the title or the scene asks for music, so a muted game
	// never makes a sound. The game and the scene are attached once a
	// playthrough starts.
	live.sound = sound
	sound.SetMuted(!live.Sound)
	// The talker and the snacker get the playthrough's session, the stack
	// and the scene once a playthrough starts.
	talk := &talker{font: font, dialogues: dialogues, portraits: portraits, images: uiImages}
	snack := &snacker{
		font: font, catalog: items, sounds: sound,
		// Its own generator, seeded like the wild critters' and the drops'
		// below, draws every round of Follow the Bounce.
		rng: rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64())),
	}
	sceneOpts := []world.Option{
		world.WithEnemies(enemies),
		world.WithPots(potDrops),
		world.WithInteraction(talk.interact),
		world.WithWildEncounter(snack.encounter),
		world.WithCharacters(assets.LoadCharacter),
		world.WithCharacterImages(assets.LoadCharacterImages),
		world.WithPreparedWorldArt(worldArt),
		world.WithUIImages(uiImages),
		world.WithItemSprites(items.Pickups()),
		world.WithAudio(sound),
	}
	// Built in Peaceful mode when it starts on, so the start map's bosses are
	// built hungry, as on every later map.
	if live.Peaceful {
		sceneOpts = append(sceneOpts, world.WithPeaceful())
	}
	// The stack's base is the title, or the first playthrough's HUD when
	// the title is skipped; both are set below, before the first tick.
	stack := engine.NewStack(nil)
	run := &autosavingStack{Stack: stack}
	game, err := engine.NewGame(run, engine.Options{
		Font:     font,
		TouchPad: live.Controls == settings.ControlsPad,
		UIImages: uiImages,
	})
	if err != nil {
		log.Fatal(err)
	}
	plays := &playthroughs{
		font:     font,
		store:    store,
		startMap: opts.startMap,
		quests:   quests,
		items:    items,
		rewards:  rewards,
		opts:     sceneOpts,
		species:  species,
		stickers: stickers,
		hats:     hats,
		// Every sticker with a drawing can go on a wall slot.
		wallStickers: wallStickers,
		// One generator, seeded once from the runtime's random source,
		// drives every wild critter for the whole run.
		wild: rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64())),
		// Another, seeded the same way, rolls every enemy's and pot's drops.
		drops:  rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64())),
		preset: opts.preset,
		arrow:  opts.arrow,
		game:   game,
		newPicker: func() *ui.PresetPicker {
			picker := ui.NewPresetPicker(font, nil, i18n.T)
			if err := picker.SetImages(uiImages); err != nil {
				log.Fatal(err)
			}
			return picker
		},
		sound:    sound,
		settings: live,
		talk:     talk,
		snack:    snack,
		stack:    stack,
		run:      run,
	}
	skipSlot, err := startSlot(opts)
	if err != nil {
		log.Print(err)
	}
	if opts.title {
		titleScene, err := title.NewScene(font, store, i18n.T, sound, func(slot int, c save.Critter) {
			if err := plays.play(slot, c); err != nil {
				log.Fatal(err)
			}
		},
			title.WithImages(uiImages),
			title.WithCritters(assets.LoadCharacter, assets.LoadCharacterImages),
			title.WithNamePrompt(namePrompt()))
		// A title comes back with an error only for missing art; a settings
		// error comes with the title, and is the one already logged above.
		if titleScene == nil {
			log.Fatal(err)
		}
		stack.SetBase(titleScene)
	} else if err := plays.play(skipSlot, save.Critter{}); err != nil {
		log.Fatal(err)
	}

	ebiten.SetWindowTitle("Critter Kingdom")
	ebiten.SetWindowSize(1280, 720)
	ebiten.SetWindowResizingMode(ebiten.WindowResizingModeEnabled)
	if err := ebiten.RunGame(game); err != nil {
		log.Fatal(err)
	}
}

// loadSettings reads the device's settings from store and lays the start
// flags in opts over them. A nil store, one that could not be opened such as
// localStorage in private browsing, is logged and the settings last for this
// run only; unreadable settings are logged and the defaults are used. The
// parts of the game to apply changes to are filled in once they exist.
func loadSettings(store save.Store, opts options) *liveSettings {
	if store == nil {
		log.Printf("settings: no save store; settings last for this run only")
	}
	s, stored, err := startSettings(store, opts)
	if err != nil {
		log.Printf("settings: %v; using the defaults", err)
	}
	return &liveSettings{Settings: s, stored: stored, store: store}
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

// loadWorldArt loads the embedded world art and prepares it for drawing, once
// for the whole run: every playthrough's scene draws from the same images.
// The decoded art is not returned, so nothing keeps it once this returns.
func loadWorldArt() (*world.PreparedArt, error) {
	art, err := assets.LoadWorldArt()
	if err != nil {
		return nil, err
	}
	return world.PrepareWorldArt(art)
}

// loadInterfaceImages loads the villager portraits, by villager id and then
// face, and the interface images, by name, with the pickup image of each
// item of the embedded catalog.
func loadInterfaceImages() (map[string]map[string]*ebiten.Image, map[string]*ebiten.Image, error) {
	portraitImages, err := assets.LoadVillagerPortraits()
	if err != nil {
		return nil, nil, err
	}
	items, err := assets.LoadItems()
	if err != nil {
		return nil, nil, err
	}
	uiImageData, err := assets.LoadUIImages(items)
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

// loadHatImages loads the drawing of each hat in items, by item id.
func loadHatImages(items *inventory.Catalog) (map[string]*ebiten.Image, error) {
	data, err := assets.LoadHatImages(items)
	if err != nil {
		return nil, err
	}
	hats := make(map[string]*ebiten.Image, len(data))
	for id, img := range data {
		hats[id] = ebiten.NewImageFromImage(img)
	}
	return hats, nil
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
// befriending without. Befriending it unlocks its sticker together with its
// rewards, by boss id, reaching one save point, and plays befriendSound on
// sound, which may be nil; when the sticker was new and the boss has rewards,
// so they were handed over, rewardSound follows, and growMaxPetals, which may
// also be nil, is called once for each item with ability
// inventory.AbilityExtraPetal they added to the inventory. A boss without
// rewards gives only its sticker, and a sticker already unlocked gives
// nothing again.
func bossOptions(play *session.Session, rewards map[string]combat.BossReward, sound fanfare, growMaxPetals func()) []world.Option {
	return []world.Option{
		world.WithBossFed(func() bool {
			return play.Spend(bossSnack)
		}),
		world.WithBossBefriended(func(ev world.BossBefriended) {
			reward, hasReward := rewards[ev.Boss]
			petals := play.Inventory().CountWith(inventory.AbilityExtraPetal)
			newSticker := play.Befriend(ev.Sticker, reward.Items, reward.Weapon)
			if growMaxPetals != nil {
				for range play.Inventory().CountWith(inventory.AbilityExtraPetal) - petals {
					growMaxPetals()
				}
			}
			if sound == nil {
				return
			}
			sound.PlaySound(befriendSound)
			if newSticker && hasReward {
				sound.PlaySound(rewardSound)
			}
		}),
	}
}

// fightOptions returns the scene options that report the fights in a scene to
// play: each defeated enemy to play.DefeatEnemy and each cleared room to
// play.ClearRoom, so they count towards play's defeat and clear quest steps.
func fightOptions(play *session.Session) []world.Option {
	return []world.Option{
		world.WithEnemyDefeated(func(ev combat.EnemyDefeated) {
			play.DefeatEnemy(ev.EnemyID)
		}),
		world.WithRoomCleared(func(ev world.RoomCleared) {
			play.ClearRoom(ev.Room)
		}),
	}
}

// loadAtlas builds the helper arrow's atlas of every shipped map.
func loadAtlas() (*guide.Atlas, error) {
	names, err := assets.MapNames()
	if err != nil {
		return nil, err
	}
	return guide.NewAtlas(assets.LoadMap, names)
}

// itemKey names the item object it on the map mapName for the session.
func itemKey(mapName string, it world.ItemSpawn) session.ItemKey {
	return session.ItemKey{Map: mapName, ObjectID: it.ObjectID}
}
