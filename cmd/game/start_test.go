package main

import (
	"bytes"
	"math/rand/v2"
	"reflect"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

func TestStartPlaythrough_TheTitlesSlotResumesThatSlotAndAutosavesOnlyToIt(t *testing.T) {
	quests, items := shippedContent(t)
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	pip := save.Critter{Name: "Pip", Species: "fox", Colour: "orange"}
	luna := save.Critter{Name: "Luna", Species: "bunny", Colour: "pink"}
	slot1 := save.SaveGame{Critter: pip, Progress: &save.Progress{Map: "village", X: 100, Y: 100, Session: hatAndBerries}}
	inProgress := save.SaveGame{Critter: luna, Progress: &save.Progress{Map: "meadow", X: 312.5, Y: 148, Session: hatAndBerries}}

	tests := []struct {
		name  string
		slot2 save.SaveGame
		// wantMap and wantAt are where the critter starts; wantAt is only
		// checked when resumed is true.
		wantMap string
		wantAt  geom.Vec
		resumed bool
	}{
		{
			name:    "a game in progress in slot 2 resumes its map, position and quests",
			slot2:   inProgress,
			wantMap: "meadow",
			wantAt:  geom.Vec{X: 312.5, Y: 148},
			resumed: true,
		},
		{
			name:    "a new critter the title wrote to slot 2 starts a new game on the start map",
			slot2:   save.SaveGame{Critter: luna},
			wantMap: "village",
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			for key, sg := range map[string]save.SaveGame{"slot1": slot1, "slot2": tc.slot2} {
				if err := save.Write(store, key, sg); err != nil {
					t.Fatalf("Write(%s): %v", key, err)
				}
			}
			slot1Before, err := store.Load("slot1")
			if err != nil {
				t.Fatalf("Load(slot1): %v", err)
			}
			stack := engine.NewStack(nil)
			run := &autosavingStack{Stack: stack}
			plays := &playthroughs{
				store:  store,
				quests: quests,
				items:  items,
				opts:   []world.Option{world.WithEnemies(enemies)},
				wild:   rand.New(rand.NewPCG(1, 2)),
				talk:   &talker{},
				snack:  &snacker{},
				stack:  stack,
				run:    run,
			}

			base, err := plays.start(2, luna)
			if err != nil {
				t.Fatalf("start(2): %v", err)
			}
			stack.SetBase(base)
			hud := base.(*hudScene)

			if got := hud.world.MapName(); got != tc.wantMap {
				t.Errorf("started on map %q; want %q", got, tc.wantMap)
			}
			state := hud.play.Snapshot()
			if tc.resumed {
				if got := hud.world.PlayerPos(); got != tc.wantAt {
					t.Errorf("critter at %v; want the saved %v", got, tc.wantAt)
				}
				if !reflect.DeepEqual(state.Quests, hatAndBerries.Quests) || !reflect.DeepEqual(state.Inventory.Items, hatAndBerries.Inventory.Items) {
					t.Errorf("session = %+v; want slot 2's quests and items %+v", state, hatAndBerries)
				}
			} else if !isNewGame(state) {
				t.Errorf("session = %+v; want a new game", state)
			}

			// A new sticker is a save point; the autosave is written at the
			// end of the tick.
			hud.play.UnlockSticker("snail")
			f := engine.Frame{View: engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60, ScreenW: 1280, ScreenH: 720, Unit: 1}
			if err := run.Update(f); err != nil {
				t.Fatalf("Update: %v", err)
			}

			got, err := save.Read(store, "slot2")
			if err != nil {
				t.Fatalf("Read(slot2) after the autosave: %v", err)
			}
			if got.Critter != luna || got.Progress == nil || got.Progress.Map != tc.wantMap {
				t.Errorf("slot2 after the autosave = %+v; want Luna's playthrough on %s", got, tc.wantMap)
			}
			if got.Progress != nil && !slices.Contains(got.Progress.Session.Inventory.Stickers, "snail") {
				t.Errorf("slot2 progress = %+v; want the snail sticker unlocked in it", got.Progress.Session)
			}
			if after, err := store.Load("slot1"); err != nil || !bytes.Equal(after, slot1Before) {
				t.Errorf("slot1 = %q, %v; want it unchanged as %q", after, err, slot1Before)
			}
		})
	}
}

func TestStartPlaythrough_ASavedCompanionIsFollowingAgain_AndOneThatIsNoSpeciesIsLeftHome(t *testing.T) {
	quests, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	tests := []struct {
		name      string
		companion string
		want      bool
	}{
		{name: "the frog follows again", companion: "frog", want: true},
		{name: "a companion no longer in critters.json is left home", companion: "dragon", want: false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			store := save.FileStore{Dir: t.TempDir()}
			progress := session.State{Inventory: inventory.State{
				Stickers:  []string{tc.companion},
				Companion: tc.companion,
			}}
			sg := save.SaveGame{Progress: &save.Progress{Map: "village", Session: progress}}
			if err := save.Write(store, "slot1", sg); err != nil {
				t.Fatalf("Write(slot1): %v", err)
			}
			stack := engine.NewStack(nil)
			plays := &playthroughs{
				store:   store,
				quests:  quests,
				items:   items,
				species: species,
				wild:    rand.New(rand.NewPCG(1, 2)),
				talk:    &talker{},
				snack:   &snacker{},
				stack:   stack,
				run:     &autosavingStack{Stack: stack},
			}

			base, err := plays.start(1, save.Critter{})
			if err != nil {
				t.Fatalf("start(1): %v", err)
			}
			scene := base.(*hudScene).world

			pos, ok := scene.CompanionPos()
			switch {
			case ok != tc.want:
				t.Errorf("companion in the world = %v at %v; want %v", ok, pos, tc.want)
			case ok && pos != scene.PlayerPos():
				t.Errorf("companion at %v; want at the critter's feet %v", pos, scene.PlayerPos())
			}
		})
	}
}

func TestStartPlaythrough_AHatWornBeforeTheSaveIsOnTheCritterBeforeAnyInput(t *testing.T) {
	store := writeGlowHatSlot(t, true)

	g := startHatSlot(t, store)

	if got := g.hud.world.Hat(); got != "glow_hat" {
		t.Errorf("hat in the world on resuming the slot = %q; want the saved %q", got, "glow_hat")
	}
}
