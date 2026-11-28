package main

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

func TestHUD_TheStackOverTheHUDStillReportsTheWorldScenesDebugLines(t *testing.T) {
	scene, err := world.NewScene(nil, assets.LoadMap, "village")
	if err != nil {
		t.Fatalf("NewScene(village): %v", err)
	}
	stack := engine.NewStack(newHUDScene(nil, scene, hatSession(t)))

	got := stack.DebugLines()
	if len(got) == 0 || got[0] != "map village" {
		t.Fatalf("stack debug lines = %q; want the world scene's, starting with %q", got, "map village")
	}
	if want := scene.DebugLines(); !slices.Equal(got, want) {
		t.Errorf("stack debug lines = %q; want the world scene's %q", got, want)
	}
}
