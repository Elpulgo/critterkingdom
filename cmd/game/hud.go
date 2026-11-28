package main

import (
	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// hudScene is the base of the game's stack: the world scene with the quest
// HUD drawn over it. Overlays pushed on the stack draw over the HUD too, and
// pause it with the world.
type hudScene struct {
	world *world.Scene
	play  *session.Session
	// face draws the tracker's counters.
	face *text.GoTextFace
}

// hudScene is the stack's base, and it passes the world scene's debug lines
// and marks on to the debug overlay.
var (
	_ engine.Scene = (*hudScene)(nil)
	_ interface {
		DebugLines() []string
		DrawDebug(c engine.Canvas)
	} = (*hudScene)(nil)
)

// newHUDScene wraps scene, showing the quests of play, with text in font.
func newHUDScene(font *text.GoTextFaceSource, scene *world.Scene, play *session.Session) *hudScene {
	return &hudScene{world: scene, play: play, face: ui.NewTrackerFace(font)}
}

// Update updates the world.
func (h *hudScene) Update(f engine.Frame) error {
	return h.world.Update(f)
}

// DrawWorld draws the world.
func (h *hudScene) DrawWorld(c engine.Canvas) {
	h.world.DrawWorld(c)
}

// DrawUI draws the world's interface and then the quest tracker over it. The
// rows are read from the quest log on every draw, since starting a quest is
// not reported as a quest change.
func (h *hudScene) DrawUI(screen *ebiten.Image, u engine.UI) {
	h.world.DrawUI(screen, u)
	ui.DrawTracker(screen, u, h.face, ui.TrackerRows(h.play.Log().Entries()))
}

// DebugLines returns the world scene's debug lines.
func (h *hudScene) DebugLines() []string {
	return h.world.DebugLines()
}

// DrawDebug lets the world scene draw its debug marks.
func (h *hudScene) DrawDebug(c engine.Canvas) {
	h.world.DrawDebug(c)
}
