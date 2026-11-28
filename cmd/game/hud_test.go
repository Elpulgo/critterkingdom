package main

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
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
