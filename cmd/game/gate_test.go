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
				world.WithEnemies(enemies), world.WithOpenGates(gateOpen(play, species)), world.WithStartAt(start))
			if err != nil {
				t.Fatalf("NewScene(meadow): %v", err)
			}

			holdFingerOn(t, scene, target)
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

func TestGateOpen_TheBridgeToTheWoodsIsShutUntilFixTheBridgeIsDone(t *testing.T) {
	defs, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	meadow, err := assets.LoadMap("meadow")
	if err != nil {
		t.Fatalf("LoadMap(meadow): %v", err)
	}
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	woods, err := assets.LoadMap("woods")
	if err != nil {
		t.Fatalf("LoadMap(woods): %v", err)
	}
	// from_woods stands just south of the bridge, which leads north.
	start, ok := meadow.Spawn("from_woods")
	if !ok {
		t.Fatal("meadow has no player_spawn from_woods")
	}
	arrival, ok := woods.Spawn("from_meadow")
	if !ok {
		t.Fatal("woods has no player_spawn from_meadow")
	}
	var bridge geom.Rect
	for _, w := range meadow.Warps() {
		if w.TargetMap == "woods" {
			bridge = w.Rect
		}
	}
	target := bridge.Min.Add(bridge.Max).Scale(0.5)
	var planks []session.ItemKey
	for _, it := range meadow.Items() {
		if it.ItemID == "plank" {
			planks = append(planks, session.ItemKey{Map: "meadow", ObjectID: it.ObjectID})
		}
	}

	tests := []struct {
		name    string
		started bool // whether the Beaver's offer was taken
		collect int  // meadow planks picked up after that
		handIn  bool // whether the critter then talks to the Beaver
		enters  bool
	}{
		{name: "the quest not started", enters: false},
		{name: "three planks collected but not yet handed in", started: true, collect: 3, enters: false},
		{name: "the three planks handed to the Beaver", started: true, collect: 3, handIn: true, enters: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(defs, items)
			if tc.started {
				if err := play.Log().Start("fix_bridge"); err != nil {
					t.Fatalf("Start(fix_bridge): %v", err)
				}
			}
			play.EnterArea("meadow")
			for _, key := range planks[:tc.collect] {
				if err := play.Collect(key, "plank"); err != nil {
					t.Fatalf("Collect plank %d: %v", key.ObjectID, err)
				}
			}
			if tc.handIn {
				play.TalkTo("beaver_woodcutter")
			}
			scene, err := world.NewScene(nil, assets.LoadMap, "meadow",
				world.WithEnemies(enemies), world.WithOpenGates(gateOpen(play, species)), world.WithStartAt(start))
			if err != nil {
				t.Fatalf("NewScene(meadow): %v", err)
			}

			holdFingerOn(t, scene, target)
			switch {
			case !tc.enters && scene.MapName() != "meadow":
				t.Errorf("walked into %s with fix_bridge %v; want the broken bridge to keep the critter on the meadow", scene.MapName(), play.Log().Status("fix_bridge"))
			case tc.enters && scene.MapName() != "woods":
				t.Errorf("still on %s at %v after walking at the bridge; want to arrive in the woods", scene.MapName(), scene.PlayerPos())
			case tc.enters && scene.PlayerPos() != arrival:
				t.Errorf("arrived in the woods at %v; want at spawn from_meadow %v", scene.PlayerPos(), arrival)
			}
		})
	}
}

// holdFingerOn holds a finger on the meadow at target for five seconds, ample
// to cross the few tiles to it, and stops early once the scene leaves the
// meadow. The scene plans the route, so it would find any way round a gate.
func holdFingerOn(t *testing.T, scene *world.Scene, target geom.Vec) {
	t.Helper()
	holdFingerOnMap(t, scene, target, "meadow")
}

// holdFingerOnMap holds a finger on startMap at target for five seconds,
// ample to cross the few tiles to it, and stops early once the scene leaves
// startMap.
func holdFingerOnMap(t *testing.T, scene *world.Scene, target geom.Vec, startMap string) {
	t.Helper()
	for range 300 {
		view := engine.View{Scale: 1, W: 320, H: 180}
		in := engine.Input{Pointing: true, Point: target.Sub(scene.ViewRect().Min)}
		if err := scene.Update(engine.Frame{Input: in, View: view, DT: 1.0 / 60}); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if scene.MapName() != startMap {
			return
		}
	}
}

// TestGateOpen_TheThicketWarpIsShutUntilTheSnippersCutTheBramble covers the
// Woods' bramble in front of the Thicket warp: the critter is held at the
// standing bramble regardless of how long it walks at the warp beyond it, and
// only a paw with the Snippers in the pack cuts it, after which the same walk
// carries the critter through to bramble_thicket.
func TestGateOpen_TheThicketWarpIsShutUntilTheSnippersCutTheBramble(t *testing.T) {
	defs, items := shippedContent(t)
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	woods, err := assets.LoadMap("woods")
	if err != nil {
		t.Fatalf("LoadMap(woods): %v", err)
	}
	thicket, err := assets.LoadMap("bramble_thicket")
	if err != nil {
		t.Fatalf("LoadMap(bramble_thicket): %v", err)
	}
	start, ok := woods.Spawn("from_meadow")
	if !ok {
		t.Fatal("woods has no player_spawn from_meadow")
	}
	arrival, ok := thicket.Spawn("from_woods")
	if !ok {
		t.Fatal("bramble_thicket has no player_spawn from_woods")
	}
	var gate geom.Rect
	for _, w := range woods.Warps() {
		if w.TargetMap == "bramble_thicket" {
			gate = w.Rect
		}
	}
	target := gate.Min.Add(gate.Max).Scale(0.5)

	tests := []struct {
		name     string
		snippers bool
		enters   bool
	}{
		{name: "no Snippers in the pack", enters: false},
		{name: "the Snippers in the pack", snippers: true, enters: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(defs, items)
			if tc.snippers {
				if err := play.Inventory().Add(world.SnippersItem, 1); err != nil {
					t.Fatalf("Add(snippers): %v", err)
				}
			}
			scene, err := world.NewScene(nil, assets.LoadMap, "woods",
				world.WithEnemies(enemies),
				world.WithStartAt(start),
				world.WithGates(
					func(itemID string) bool { return play.Inventory().Has(itemID, 1) },
					func(mapName string, objectID int) bool {
						return play.BrambleCut(session.ItemKey{Map: mapName, ObjectID: objectID})
					},
					func(mapName string, objectID int) {
						play.CutBramble(session.ItemKey{Map: mapName, ObjectID: objectID})
					},
				),
			)
			if err != nil {
				t.Fatalf("NewScene(woods): %v", err)
			}

			holdFingerOnMap(t, scene, target, "woods")
			if scene.MapName() != "woods" {
				t.Fatalf("already on %s before pawing the bramble; want still woods", scene.MapName())
			}
			if err := scene.Update(engine.Frame{
				Input: engine.Input{Paw: true},
				View:  engine.View{Scale: 1, W: 320, H: 180},
				DT:    1.0 / 60,
			}); err != nil {
				t.Fatalf("Update (paw): %v", err)
			}
			holdFingerOnMap(t, scene, target, "woods")

			switch {
			case !tc.enters && scene.MapName() != "woods":
				t.Errorf("walked into %s; want the standing bramble to keep the critter in the woods", scene.MapName())
			case tc.enters && scene.MapName() != "bramble_thicket":
				t.Errorf("still on %s at %v after pawing the bramble with the Snippers; want to arrive in bramble_thicket", scene.MapName(), scene.PlayerPos())
			case tc.enters && scene.PlayerPos() != arrival:
				t.Errorf("arrived in the thicket at %v; want at spawn from_woods %v", scene.PlayerPos(), arrival)
			}
		})
	}
}
