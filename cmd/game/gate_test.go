package main

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

func TestGateOpen_ALightGateOpensForALightingCompanionOrAHeldLantern(t *testing.T) {
	defs, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	gate := world.Gate{ObjectID: 7, Needs: world.GateNeedsLight}

	tests := []struct {
		name      string
		companion string // "" for none
		lantern   bool
		want      bool
	}{
		{name: "the firefly companion lights the way", companion: "firefly", want: true},
		{name: "a held lantern lights the way", lantern: true, want: true},
		{name: "no companion and no lantern stays shut", want: false},
		{name: "a snail companion stays shut", companion: "snail", want: false},
		{name: "a frog companion, whose ability is fetch, stays shut", companion: "frog", want: false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(defs, items)
			play.SetSpecies(speciesIDs(species))
			if tc.companion != "" {
				play.UnlockSticker(tc.companion)
				if err := play.SetCompanion(tc.companion); err != nil {
					t.Fatalf("SetCompanion(%q): %v", tc.companion, err)
				}
			}
			if tc.lantern {
				if err := play.Inventory().Add("lantern", 1); err != nil {
					t.Fatalf("Add(lantern): %v", err)
				}
			}

			if got := gateOpen(play, species)("meadow", gate); got != tc.want {
				t.Errorf("light gate open = %v; want %v", got, tc.want)
			}
		})
	}
}

func TestGateOpen_AQuestGateOpensOnlyOnceItsQuestIsDone(t *testing.T) {
	defs, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	play := session.New(defs, items)
	open := gateOpen(play, species)
	gate := world.Gate{ObjectID: 3, Needs: world.GateNeedsQuest, Quest: "missing_hat"}

	if open("meadow", gate) {
		t.Fatal("quest gate open before The Missing Hat is started; want shut")
	}
	if err := play.Log().Start("missing_hat"); err != nil {
		t.Fatalf("Start(missing_hat): %v", err)
	}
	play.EnterArea("meadow")
	if err := play.Collect(session.ItemKey{Map: "meadow", ObjectID: 1}, "grandmas_hat"); err != nil {
		t.Fatalf("Collect the hat: %v", err)
	}
	if open("meadow", gate) {
		t.Fatal("quest gate open with The Missing Hat on its last step; want shut until it is done")
	}
	play.TalkTo("grandma_hedgehog")
	if !open("meadow", gate) {
		t.Error("quest gate shut after The Missing Hat is done; want open")
	}
}

func TestGateOpen_TheGlowCaveCanOnlyBeEnteredFromTheMeadowWithTheFireflyCompanionOrALantern(t *testing.T) {
	defs, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	meadow, err := assets.LoadMap("meadow")
	if err != nil {
		t.Fatalf("LoadMap(meadow): %v", err)
	}
	cave, err := assets.LoadMap("glow_cave")
	if err != nil {
		t.Fatalf("LoadMap(glow_cave): %v", err)
	}
	// from_cave stands in front of the cave mouth, which lies due east of it
	// behind the light gate.
	start, ok := meadow.Spawn("from_cave")
	if !ok {
		t.Fatal("meadow has no player_spawn from_cave")
	}
	arrival, ok := cave.Spawn("from_meadow")
	if !ok {
		t.Fatal("glow_cave has no player_spawn from_meadow")
	}
	var mouth geom.Rect
	for _, w := range meadow.Warps() {
		if w.TargetMap == "glow_cave" {
			mouth = w.Rect
		}
	}
	target := mouth.Min.Add(mouth.Max).Scale(0.5)

	tests := []struct {
		name      string
		companion string // "" for none
		lantern   bool
		enters    bool
	}{
		{name: "no companion and no lantern", enters: false},
		{name: "a snail companion", companion: "snail", enters: false},
		{name: "the firefly companion", companion: "firefly", enters: true},
		{name: "a held lantern", lantern: true, enters: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(defs, items)
			play.SetSpecies(speciesIDs(species))
			if tc.companion != "" {
				play.UnlockSticker(tc.companion)
				if err := play.SetCompanion(tc.companion); err != nil {
					t.Fatalf("SetCompanion(%q): %v", tc.companion, err)
				}
			}
			if tc.lantern {
				if err := play.Inventory().Add("lantern", 1); err != nil {
					t.Fatalf("Add(lantern): %v", err)
				}
			}
			scene, err := world.NewScene(nil, assets.LoadMap, "meadow",
				world.WithEnemies(enemies), world.WithGates(gateOpen(play, species)), world.WithStartAt(start))
			if err != nil {
				t.Fatalf("NewScene(meadow): %v", err)
			}

			// A finger held on the cave mouth for five seconds, ample to
			// cross the few tiles to it. The scene plans the route, so it
			// would find any way round the gate.
			for range 300 {
				view := engine.View{Scale: 1, W: 320, H: 180}
				in := engine.Input{Pointing: true, Point: target.Sub(scene.ViewRect().Min)}
				if err := scene.Update(engine.Frame{Input: in, View: view, DT: 1.0 / 60}); err != nil {
					t.Fatalf("Update: %v", err)
				}
				if scene.MapName() != "meadow" {
					break
				}
			}
			switch {
			case !tc.enters && scene.MapName() != "meadow":
				t.Errorf("walked into %s; want the light gate to keep the critter on the meadow", scene.MapName())
			case tc.enters && scene.MapName() != "glow_cave":
				t.Errorf("still on %s at %v after walking at the cave mouth; want to arrive in glow_cave", scene.MapName(), scene.PlayerPos())
			case tc.enters && scene.PlayerPos() != arrival:
				t.Errorf("arrived in the cave at %v; want at spawn from_meadow %v", scene.PlayerPos(), arrival)
			}
		})
	}
}
