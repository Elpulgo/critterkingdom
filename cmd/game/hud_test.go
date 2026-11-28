package main

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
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
