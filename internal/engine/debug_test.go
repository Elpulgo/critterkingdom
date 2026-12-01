package engine

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/hajimehoshi/ebiten/v2"
)

// debugLinesScene formats its debug lines on every call, as the world scene
// does, so building the overlay's text allocates.
type debugLinesScene struct{ x float64 }

func (s *debugLinesScene) Update(Frame) error       { return nil }
func (s *debugLinesScene) DrawWorld(Canvas)         {}
func (s *debugLinesScene) DrawUI(*ebiten.Image, UI) {}
func (s *debugLinesScene) DrawDebug(Canvas)         {}
func (s *debugLinesScene) DebugLines() []string     { return []string{fmt.Sprintf("critter %.1f", s.x)} }

func shownOverlayGame() *Game {
	return &Game{scene: &debugLinesScene{x: 12.5}, unit: 1, view: viewFor(minWorldWidth, minWorldHeight)}
}

func TestDebugOverlay_FramesBetweenSamplesDoNotAllocate_SoAllocsPerFrameReadTheGame(t *testing.T) {
	g := shownOverlayGame()
	start := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	g.debug.refreshText(start, g)

	allocs := testing.AllocsPerRun(100, func() {
		g.debug.refreshText(start.Add(time.Second/2), g)
	})

	if allocs != 0 {
		t.Errorf("a frame between samples allocated %v times, want 0", allocs)
	}
}

func TestDebugOverlay_NextSampleRefreshesTheMemoryLine(t *testing.T) {
	g := shownOverlayGame()
	start := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	g.debug.refreshText(start, g)
	for i := range 59 {
		g.debug.refreshText(start.Add(time.Duration(i+1)*time.Second/60), g)
	}

	g.debug.refreshText(start.Add(time.Second), g)

	firstOnly := slices.ContainsFunc(g.debug.lines, func(l string) bool { return strings.HasSuffix(l, "allocs/frame -") })
	if firstOnly {
		t.Errorf("after a second sample the overlay still shows the first one: %q", g.debug.lines)
	}
}
