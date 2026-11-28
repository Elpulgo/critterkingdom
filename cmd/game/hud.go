package main

import (
	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/guide"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// hudScene is the base of the game's stack: the world scene with the quest
// HUD drawn over it: the quest tracker, the backpack button and, when the
// game has one, the helper arrow. Overlays pushed on the stack draw over the
// HUD too, and pause it with the world.
type hudScene struct {
	world *world.Scene
	play  *session.Session
	// font is the game's font, for the backpack overlay.
	font *text.GoTextFaceSource
	// face draws the tracker's counters.
	face *text.GoTextFace
	// atlas finds the helper arrow's target; nil shows no arrow.
	atlas *guide.Atlas
	// here tells the atlas about the map the critter is on. Its functions
	// are made once, so asking for the target allocates nothing.
	here guide.Here
	// overlaid reports whether an overlay is up on the stack, which hides
	// the arrow. Nil counts as no overlay.
	overlaid func() bool
	// push puts an overlay, such as the backpack, on the stack. Nil opens
	// nothing.
	push func(engine.Overlay)
	// holdPointer hides Pointing from the world from a press on the
	// backpack button until the pointer is released, so the press does not
	// walk the critter.
	holdPointer bool
	// clock is the time the hud has run, in seconds, for the arrow's bob.
	clock float64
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
// With atlas not nil it shows the helper arrow towards the target of the top
// tracker row's step.
func newHUDScene(font *text.GoTextFaceSource, scene *world.Scene, play *session.Session, atlas *guide.Atlas) *hudScene {
	return &hudScene{
		world: scene,
		play:  play,
		font:  font,
		face:  ui.NewTrackerFace(font),
		atlas: atlas,
		here:  guide.Here{NPCPos: scene.NPCPos, ItemShown: shownItems(play)},
	}
}

// arrowEnabled reports whether the helper arrow is shown: forced on by the
// start option "on" or "1" and off by "off" or "0", and otherwise on for the
// little-explorer preset and off for explorer.
func arrowEnabled(preset combat.Preset, option string) bool {
	switch option {
	case "on", "1":
		return true
	case "off", "0":
		return false
	}
	return preset == combat.PresetLittleExplorer
}

// Update opens the backpack on Menu or a tap on the backpack button, then
// updates the world and moves the hud's clock on. From a press on the button
// until the pointer is released the world sees no Pointing.
func (h *hudScene) Update(f engine.Frame) error {
	h.clock += f.DT
	in := f.Input
	onButton := in.Tap && ui.LayoutBackpackButton(f.ScreenW, f.ScreenH, f.Unit).Contains(in.TapAt)
	if onButton {
		h.holdPointer = true
	}
	if h.holdPointer {
		if in.Pointing {
			f.Input.Pointing = false
			f.Input.Point = geom.Vec{}
		} else {
			h.holdPointer = false
		}
	}
	if onButton || in.Menu {
		h.openBackpack()
	}
	return h.world.Update(f)
}

// openBackpack pushes the backpack with the quest page of the quests as they
// are now; the world is paused while it is open, so the page does not change.
func (h *hudScene) openBackpack() {
	if h.push == nil {
		return
	}
	rows := ui.QuestPageRows(h.play.Log().Entries(), i18n.Language())
	h.push(ui.NewBackpack(h.font, rows, i18n.T))
}

// DrawWorld draws the world.
func (h *hudScene) DrawWorld(c engine.Canvas) {
	h.world.DrawWorld(c)
}

// DrawUI draws the world's interface, then the helper arrow, the quest
// tracker and, while no overlay is up, the backpack button over it. The rows
// are read from the quest log on every draw, since starting a quest is not
// reported as a quest change.
func (h *hudScene) DrawUI(screen *ebiten.Image, u engine.UI) {
	h.world.DrawUI(screen, u)
	entries := h.play.Log().Entries()
	rows := ui.TrackerRows(entries)
	h.drawArrow(screen, u, entries, rows)
	ui.DrawTracker(screen, u, h.face, rows)
	if h.overlaid == nil || !h.overlaid() {
		ui.DrawBackpackButton(screen, u)
	}
}

// drawArrow draws the helper arrow towards the target of the top tracker
// row's step. It draws nothing when the arrow is off, an overlay is up, no
// quest is active, the step has no target on this map, or the world has not
// been shown yet.
func (h *hudScene) drawArrow(screen *ebiten.Image, u engine.UI, entries []quest.Entry, rows []ui.TrackerRow) {
	if h.atlas == nil || len(rows) == 0 || (h.overlaid != nil && h.overlaid()) {
		return
	}
	step, ok := currentStep(entries, rows[0].Quest)
	if !ok {
		return
	}
	view := h.world.ViewRect()
	if view.Max == view.Min {
		return
	}
	h.here.Map = h.world.MapName()
	h.here.Player = h.world.PlayerPos()
	target, ok := h.atlas.Target(step, h.here)
	if !ok {
		return
	}
	// The world's view on the screen, cut to the screen where the view
	// overhangs it.
	b := screen.Bounds()
	x0, y0 := u.View.ViewToScreen(geom.Vec{})
	x1, y1 := u.View.ViewToScreen(view.Max.Sub(view.Min))
	onScreen := geom.Rect{
		Min: geom.Vec{X: max(x0, float64(b.Min.X)), Y: max(y0, float64(b.Min.Y))},
		Max: geom.Vec{X: min(x1, float64(b.Max.X)), Y: min(y1, float64(b.Max.Y))},
	}
	tx, ty := u.View.ViewToScreen(target.Sub(view.Min))
	a := ui.PlaceArrow(onScreen, geom.Vec{X: tx, Y: ty}, ui.ArrowMargin*u.Unit)
	ui.DrawArrow(screen, a, h.clock, u.Unit)
}

// currentStep returns the current step of the quest id in entries, and false
// when entries has no such quest or its step is out of range.
func currentStep(entries []quest.Entry, id string) (quest.Step, bool) {
	for _, e := range entries {
		if e.Definition.ID == id && e.Step < len(e.Definition.Steps) {
			return e.Definition.Steps[e.Step], true
		}
	}
	return quest.Step{}, false
}

// DebugLines returns the world scene's debug lines.
func (h *hudScene) DebugLines() []string {
	return h.world.DebugLines()
}

// DrawDebug lets the world scene draw its debug marks.
func (h *hudScene) DrawDebug(c engine.Canvas) {
	h.world.DrawDebug(c)
}
