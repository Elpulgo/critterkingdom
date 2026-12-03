package main

import (
	"math/rand/v2"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/audio"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/dialogue"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/settings"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

func TestHUD_TheStackOverTheHUDStillReportsTheWorldScenesDebugLines(t *testing.T) {
	scene, err := world.NewScene(nil, assets.LoadMap, "village")
	if err != nil {
		t.Fatalf("NewScene(village): %v", err)
	}
	stack := engine.NewStack(newHUDScene(nil, scene, hatSession(t), nil))

	got := stack.DebugLines()
	if len(got) == 0 || got[0] != "map village" {
		t.Fatalf("stack debug lines = %q; want the world scene's, starting with %q", got, "map village")
	}
	if want := scene.DebugLines(); !slices.Equal(got, want) {
		t.Errorf("stack debug lines = %q; want the world scene's %q", got, want)
	}
}

func TestHUD_TheArrowIsOnForLittleExplorersOffForExplorers_AndTheStartOptionOverridesBoth(t *testing.T) {
	tests := []struct {
		name   string
		preset combat.Preset
		option string
		want   bool
	}{
		{"little-explorer by default", combat.PresetLittleExplorer, "", true},
		{"explorer by default", combat.PresetExplorer, "", false},
		{"explorer with -arrow=on", combat.PresetExplorer, "on", true},
		{"explorer with ?arrow=1", combat.PresetExplorer, "1", true},
		{"little-explorer with -arrow=off", combat.PresetLittleExplorer, "off", false},
		{"little-explorer with ?arrow=0", combat.PresetLittleExplorer, "0", false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := arrowEnabled(tc.preset, tc.option); got != tc.want {
				t.Errorf("arrowEnabled(%v, %q) = %v; want %v", tc.preset, tc.option, got, tc.want)
			}
		})
	}
}

func TestHUD_TheBackpackButtonOrMenuOpensTheBackpack_AndThePressOnTheButtonDoesNotWalkTheCritter(t *testing.T) {
	// A 1280x720 screen at unit 1 shows the world at scale 4 with no
	// offset. The backpack button is 64 px square, 12 px in from the top
	// and right edges, so its centre is at screen (1236,44), view (309,11).
	view := engine.View{Scale: 4, W: 320, H: 180}
	button := geom.Vec{X: 1236, Y: 44}
	pointAt := geom.Vec{X: 309, Y: 11}
	frame := func(in engine.Input) engine.Frame {
		return engine.Frame{Input: in, View: view, DT: 1.0 / 60, ScreenW: 1280, ScreenH: 720, Unit: 1}
	}
	tests := []struct {
		name  string
		first engine.Input
	}{
		{"a tap on the backpack button", engine.Input{Tap: true, TapAt: button, Pointing: true, Point: pointAt}},
		{"Menu", engine.Input{Menu: true}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			scene, err := world.NewScene(nil, assets.LoadMap, "village")
			if err != nil {
				t.Fatalf("NewScene(village): %v", err)
			}
			hud := newHUDScene(nil, scene, hatSession(t), nil)
			stack := engine.NewStack(hud)
			var pushed []engine.Overlay
			hud.push = func(o engine.Overlay) {
				pushed = append(pushed, o)
				stack.Push(o)
			}
			hud.overlaid = stack.Overlaid
			start := scene.PlayerPos()

			if err := stack.Update(frame(tc.first)); err != nil {
				t.Fatalf("Update: %v", err)
			}
			// The finger stays down on the button for a while.
			held := engine.Input{Pointing: tc.first.Pointing, Point: tc.first.Point}
			for range 30 {
				if err := stack.Update(frame(held)); err != nil {
					t.Fatalf("Update: %v", err)
				}
			}

			if len(pushed) != 1 {
				t.Fatalf("overlays pushed = %d; want the backpack once", len(pushed))
			}
			if _, ok := pushed[0].(*ui.Backpack); !ok {
				t.Errorf("pushed %T; want *ui.Backpack", pushed[0])
			}
			if !stack.Overlaid() || pushed[0].Done() {
				t.Errorf("backpack open = %v, done = %v; want it open on the stack", stack.Overlaid(), pushed[0].Done())
			}
			if got := scene.PlayerPos(); got != start {
				t.Errorf("critter at %v after the press; want it still at %v", got, start)
			}
		})
	}
}

func TestHUD_TheGearOpensTheSettingsNotTheBackpack_AndTheWorldSkipsThatTick(t *testing.T) {
	// The gear button sits in the top-left corner, centred at screen
	// (48,48) at unit 1. On the tick a finger lands on it the player also
	// pushes east, which would walk the critter if the world took the tick.
	frame := engine.Frame{
		Input: engine.Input{Settings: true, Tap: true, TapAt: geom.Vec{X: 48, Y: 48}, Move: geom.Vec{X: 1}},
		View:  engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60, ScreenW: 1280, ScreenH: 720, Unit: 1,
	}
	scene, err := world.NewScene(nil, assets.LoadMap, "village")
	if err != nil {
		t.Fatalf("NewScene(village): %v", err)
	}
	hud := newHUDScene(nil, scene, hatSession(t), nil)
	stack := engine.NewStack(hud)
	var pushed []engine.Overlay
	hud.push = func(o engine.Overlay) {
		pushed = append(pushed, o)
		stack.Push(o)
	}
	hud.openSettings = func() {
		hud.push(ui.NewSettings(nil, settings.Defaults(), func(settings.Settings) {}))
	}
	start := scene.PlayerPos()

	if err := stack.Update(frame); err != nil {
		t.Fatalf("Update: %v", err)
	}

	if len(pushed) != 1 {
		t.Fatalf("overlays pushed = %d; want the settings once", len(pushed))
	}
	if _, ok := pushed[0].(*ui.Settings); !ok {
		t.Errorf("pushed %T; want *ui.Settings", pushed[0])
	}
	if got := scene.PlayerPos(); got != start {
		t.Errorf("critter at %v after the gear press; want it still at %v", got, start)
	}
}

// soundDevice stands in for the sound device (a process boundary): it is
// always ready and records the sound effects it is asked to play and the
// volume of the looping track.
type soundDevice struct {
	musicVolume float64
	sounds      []string
}

func (d *soundDevice) Ready() bool { return true }
func (d *soundDevice) PlayMusic(_ string, volume float64) error {
	d.musicVolume = volume
	return nil
}
func (d *soundDevice) StopMusic()                    {}
func (d *soundDevice) SetMusicVolume(volume float64) { d.musicVolume = volume }
func (d *soundDevice) PlaySound(name string, _ float64) error {
	d.sounds = append(d.sounds, name)
	return nil
}

// game is the game's stack over the hud and the village, wired as main
// wires it, with the overlays the stack was given and the fake sound device.
type game struct {
	stack  *engine.Stack
	scene  *world.Scene
	talk   *talker
	pushed []engine.Overlay
	device *soundDevice
}

// newGame builds the game over play in the village, with the shipped font,
// dialogues, items, critter species and their stickers.
func newGame(t *testing.T, play *session.Session) *game {
	t.Helper()
	font, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	dialogues, err := assets.LoadDialogues()
	if err != nil {
		t.Fatalf("LoadDialogues: %v", err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	portraits, uiImages, err := loadInterfaceImages()
	if err != nil {
		t.Fatalf("loadInterfaceImages: %v", err)
	}
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	stickers, err := loadStickerImages(species)
	if err != nil {
		t.Fatalf("loadStickerImages: %v", err)
	}
	scene, err := world.NewScene(font, assets.LoadMap, "village")
	if err != nil {
		t.Fatalf("NewScene(village): %v", err)
	}
	g := &game{scene: scene, device: &soundDevice{}}
	hud := newHUDScene(font, scene, play, nil)
	g.stack = engine.NewStack(hud)
	hud.overlaid = g.stack.Overlaid
	hud.push = func(o engine.Overlay) {
		g.pushed = append(g.pushed, o)
		g.stack.Push(o)
	}
	hud.items = items
	hud.species = species
	hud.stickers = stickers
	hud.sound = audio.NewManager(g.device)
	g.talk = &talker{font: font, dialogues: dialogues, session: play, stack: g.stack,
		portraits: portraits, images: uiImages,
		conditions: conditions{timeOfDay: func() critter.TimeOfDay { return critter.Day }, quests: play}}
	return g
}

// tick runs one 1/60 s tick of a 1280x720 screen at unit 1 with input in.
func (g *game) tick(t *testing.T, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, View: engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60, ScreenW: 1280, ScreenH: 720, Unit: 1}
	if err := g.stack.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

// closeTop presses paw once a second until the overlay on top of the stack
// is done, failing after a minute.
func (g *game) closeTop(t *testing.T) {
	t.Helper()
	top := g.pushed[len(g.pushed)-1]
	for i := 0; !top.Done(); i++ {
		if i == 60*60 {
			t.Fatalf("%T still open after a minute of paw presses", top)
		}
		g.tick(t, engine.Input{Paw: i%60 == 59})
	}
}

// celebrated returns the givers of the quests celebrated so far.
func (g *game) celebrated() []string {
	var givers []string
	for _, o := range g.pushed {
		if c, ok := o.(*ui.Celebration); ok {
			givers = append(givers, c.Giver())
		}
	}
	return givers
}

func TestHUD_HandingTheHatToGrandmaCelebratesWithTheFanfareOnlyAfterHerDialogueHasClosed(t *testing.T) {
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	meadow, err := assets.LoadMap("meadow")
	if err != nil {
		t.Fatalf("LoadMap(meadow): %v", err)
	}
	play := session.New(defs, items)
	g := newGame(t, play)
	// Grandma's quest, on its last step: the hat is found.
	if err := play.Do(dialogue.Action(`{"startQuest": "missing_hat"}`)); err != nil {
		t.Fatalf("start missing_hat: %v", err)
	}
	play.EnterArea("meadow")
	for _, it := range meadow.Items() {
		if it.ItemID == "grandmas_hat" {
			if err := play.Collect(itemKey("meadow", it), it.ItemID); err != nil {
				t.Fatalf("Collect the hat: %v", err)
			}
		}
	}

	g.talk.interact(world.Interaction{NPC: "grandma_hedgehog"})
	if got := play.Log().Status("missing_hat"); got != quest.Done {
		t.Fatalf("missing_hat after handing the hat in = %v; want Done", got)
	}
	g.tick(t, engine.Input{})
	if len(g.pushed) != 0 || !g.stack.Overlaid() {
		t.Fatalf("overlays pushed by the hud = %d, stack overlaid = %v; want only grandma's dialogue on the stack", len(g.pushed), g.stack.Overlaid())
	}
	if len(g.device.sounds) != 0 {
		t.Errorf("sounds while the dialogue is open = %q; want none", g.device.sounds)
	}

	for g.stack.Overlaid() {
		g.tick(t, engine.Input{Paw: true})
		if len(g.pushed) > 0 {
			t.Fatalf("the hud pushed %T while the dialogue was open", g.pushed[0])
		}
	}
	g.tick(t, engine.Input{})

	if got, want := g.celebrated(), []string{"grandma_hedgehog"}; !slices.Equal(got, want) || len(g.pushed) != 1 {
		t.Fatalf("pushed %d overlays celebrating %q; want one celebrating %q", len(g.pushed), got, want)
	}
	if !g.stack.Overlaid() {
		t.Errorf("the celebration is not on the stack")
	}
	if want := []string{"quest_done"}; !slices.Equal(g.device.sounds, want) {
		t.Errorf("sounds played = %q; want %q exactly once", g.device.sounds, want)
	}
}

func TestHUD_TwoQuestsFinishedByOneTalkAreCelebratedOneAfterTheOther(t *testing.T) {
	var defs []quest.Definition
	for _, giver := range []string{"mayor_owl", "baker_badger"} {
		def, err := quest.Parse([]byte(`{"id": "ask_` + giver + `", "giver": "` + giver + `",
			"title": {"en": "Ask", "sv": "Fråga"},
			"steps": [{"type": "talk", "npc": "mayor_owl", "icon": "speech"}],
			"reward": {"sticker": "` + giver + `"}}`))
		if err != nil {
			t.Fatalf("quest.Parse: %v", err)
		}
		defs = append(defs, def)
	}
	play := session.New(defs, nil)
	g := newGame(t, play)
	for _, d := range defs {
		if err := play.Do(dialogue.Action(`{"startQuest": "` + d.ID + `"}`)); err != nil {
			t.Fatalf("start %s: %v", d.ID, err)
		}
	}

	play.TalkTo("mayor_owl")
	for range 30 {
		g.tick(t, engine.Input{})
	}
	if got, want := g.celebrated(), []string{"mayor_owl"}; !slices.Equal(got, want) {
		t.Fatalf("celebrated %q while the first celebration is open; want %q", got, want)
	}
	g.closeTop(t)
	g.tick(t, engine.Input{})

	if got, want := g.celebrated(), []string{"mayor_owl", "baker_badger"}; !slices.Equal(got, want) {
		t.Errorf("celebrated %q; want %q, one after the other", got, want)
	}
	if want := []string{"quest_done", "quest_done"}; !slices.Equal(g.device.sounds, want) {
		t.Errorf("sounds played = %q; want %q, once per celebration", g.device.sounds, want)
	}
}

func TestHUD_ABefriendedCritterShowsUpInTheStickerBookTheBackpackOpens(t *testing.T) {
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	play := session.New(defs, items)
	g := newGame(t, play)

	play.Befriend("frog", nil, "")
	g.tick(t, engine.Input{Menu: true})

	if len(g.pushed) != 1 {
		t.Fatalf("overlays pushed = %d; want the backpack once", len(g.pushed))
	}
	b, ok := g.pushed[0].(*ui.Backpack)
	if !ok {
		t.Fatalf("pushed %T; want *ui.Backpack", g.pushed[0])
	}
	if b.Book() == nil {
		t.Fatal("the backpack has no sticker book")
	}
	if got := b.Book().Progress(); got != "1/15" {
		t.Errorf("sticker book progress = %q; want %q", got, "1/15")
	}
}

func TestHUD_AnyBefriendedCritterCanBeChosenAsCompanionFromItsStickerAndSentHomeAgain(t *testing.T) {
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	const w, h = 1280, 720
	tap := func(r geom.Rect) engine.Input {
		return engine.Input{Tap: true, TapAt: r.Min.Add(r.Max).Scale(0.5)}
	}
	cells := ui.LayoutStickerGrid(w, h, 1, len(species))
	button := tap(ui.LayoutStickerDetail(w, h, 1).Companion)
	for i, sp := range species {
		t.Run(sp.ID, func(t *testing.T) {
			play := session.New(defs, items)
			play.SetSpecies(speciesIDs(species))
			g := newGame(t, play)
			play.Befriend(sp.ID, nil, "")

			g.tick(t, engine.Input{Menu: true})
			g.tick(t, tap(ui.LayoutTabbedBackpack(w, h, 1, 0).Tabs[1]))
			g.tick(t, tap(cells[i]))
			g.tick(t, button)

			if got, ok := play.Companion(); !ok || got != sp.ID {
				t.Fatalf("companion after a tap on the button = %q, %v; want %q", got, ok, sp.ID)
			}
			if _, ok := g.scene.CompanionPos(); !ok {
				t.Fatal("no companion in the world after a tap on the button; want it following at once")
			}
			g.tick(t, button)
			if got, ok := play.Companion(); ok {
				t.Errorf("companion after a second tap on the button = %q; want none", got)
			}
			if pos, ok := g.scene.CompanionPos(); ok {
				t.Errorf("companion in the world at %v after a second tap on the button; want it gone at once", pos)
			}
		})
	}
}

// hatSlot is a playthrough started from save slot 1 of a store as the
// title starts it, with the shipped content and hat drawings, ticked
// through the autosaving stack on a 1280x720 screen at unit 1.
type hatSlot struct {
	run *autosavingStack
	hud *hudScene
}

// startHatSlot starts slot 1 of store.
func startHatSlot(t *testing.T, store save.Store) *hatSlot {
	t.Helper()
	quests, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	hats, err := loadHatImages(items)
	if err != nil {
		t.Fatalf("loadHatImages: %v", err)
	}
	stack := engine.NewStack(nil)
	run := &autosavingStack{Stack: stack}
	plays := &playthroughs{
		store: store, quests: quests, items: items, species: species, hats: hats,
		wild: rand.New(rand.NewPCG(1, 2)), talk: &talker{}, snack: &snacker{},
		stack: stack, run: run,
	}
	base, err := plays.start(1, save.Critter{})
	if err != nil {
		t.Fatalf("start(1): %v", err)
	}
	stack.SetBase(base)
	return &hatSlot{run: run, hud: base.(*hudScene)}
}

// tap ticks once with a tap at the centre of r.
func (s *hatSlot) tap(t *testing.T, r geom.Rect) {
	t.Helper()
	s.tick(t, engine.Input{Tap: true, TapAt: r.Min.Add(r.Max).Scale(0.5)})
}

func (s *hatSlot) tick(t *testing.T, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, View: engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60, ScreenW: 1280, ScreenH: 720, Unit: 1}
	if err := s.run.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

// tapOnlyHat opens the backpack, turns to the hat page and taps its one hat.
func (s *hatSlot) tapOnlyHat(t *testing.T) {
	t.Helper()
	s.tick(t, engine.Input{Menu: true})
	s.tap(t, ui.LayoutTabbedBackpack(1280, 720, 1, 0).Tabs[2])
	s.tap(t, ui.LayoutHatGrid(1280, 720, 1, 1)[0])
}

// writeGlowHatSlot writes slot 1 of a new store: a game in the village
// holding the Glow Hat, worn when worn is true.
func writeGlowHatSlot(t *testing.T, worn bool) save.Store {
	t.Helper()
	inv := inventory.State{Items: map[string]int{"glow_hat": 1}}
	if worn {
		inv.Hat = "glow_hat"
	}
	store := save.FileStore{Dir: t.TempDir()}
	sg := save.SaveGame{Progress: &save.Progress{Map: "village", X: 100, Y: 100, Session: session.State{Inventory: inv}}}
	if err := save.Write(store, "slot1", sg); err != nil {
		t.Fatalf("Write(slot1): %v", err)
	}
	return store
}

func TestHUD_AHatPickedInTheBackpackIsWornInTheWorld_AndStillWornAfterLoadingTheSave(t *testing.T) {
	store := writeGlowHatSlot(t, false)
	g := startHatSlot(t, store)

	g.tapOnlyHat(t)

	if got := g.hud.play.Hat(); got != "glow_hat" {
		t.Errorf("session hat after the tap = %q; want %q", got, "glow_hat")
	}
	if got := g.hud.world.Hat(); got != "glow_hat" {
		t.Errorf("hat in the world after the tap = %q; want %q", got, "glow_hat")
	}
	if got := startHatSlot(t, store).hud.world.Hat(); got != "glow_hat" {
		t.Errorf("hat in the world after loading the autosave = %q; want %q", got, "glow_hat")
	}
}

func TestHUD_TakingTheWornHatOffInTheBackpackTakesItOffInTheWorld(t *testing.T) {
	store := writeGlowHatSlot(t, true)
	g := startHatSlot(t, store)

	g.tapOnlyHat(t)

	if got := g.hud.play.Hat(); got != "" {
		t.Errorf("session hat after tapping the worn hat = %q; want none", got)
	}
	if got := g.hud.world.Hat(); got != "" {
		t.Errorf("hat in the world after tapping the worn hat = %q; want none", got)
	}
	if got := startHatSlot(t, store).hud.world.Hat(); got != "" {
		t.Errorf("hat in the world after loading the autosave = %q; want none", got)
	}
}
