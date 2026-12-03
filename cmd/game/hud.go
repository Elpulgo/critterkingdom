package main

import (
	"image"
	"log"
	"math"
	"math/rand/v2"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/guide"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/preset"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// hudScene is the base of the game's stack: the world scene with the quest
// HUD drawn over it: the quest tracker, the backpack button and, when the
// game has one, the helper arrow. It opens the backpack on Menu and the
// settings on the gear button. Overlays pushed on the stack draw over the
// HUD too, and pause it with the world. It also opens the celebration of each
// quest the player finishes, once no other overlay is up.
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
	// openSettings opens the settings screen over the world. Nil opens
	// nothing.
	openSettings func()
	// holdPointer hides Pointing from the world from a press on the
	// backpack button until the pointer is released, so the press does not
	// walk the critter.
	holdPointer bool
	// keepOut holds the screen rectangles of the tracker rows, the backpack
	// button and the gear button the arrow keeps out of, reused on every draw.
	keepOut []geom.Rect
	// entries is the quest log as DrawUI last read it, into the same buffer
	// on every draw. rows are the tracker's rows for rowsFrom, the entries
	// they were made from, and are made again only when a quest's status,
	// step or count has moved since, so a steady frame formats no counter.
	// Before the first draw all three are empty, which are the rows of an
	// empty log.
	entries  []quest.Entry
	rowsFrom []quest.Entry
	rows     []ui.TrackerRow
	// tracker is the part of trackerOf, the screen image, below the gear
	// button, at trackerRect; see trackerArea.
	tracker     *ebiten.Image
	trackerOf   *ebiten.Image
	trackerRect image.Rectangle
	// clock is the time the hud has run, in seconds, for the arrow's bob.
	clock float64
	// finished holds the ids of the quests completed and not celebrated
	// yet, oldest first.
	finished []string
	// items is the item catalog the celebration finds the reward's picture
	// in; nil shows only the sticker.
	items *inventory.Catalog
	// species are the critter species the backpack's sticker page lists,
	// in critters.json order, and stickers their sticker images by species
	// id. Without species, or without items to find the liked snacks in,
	// the backpack has no sticker page.
	species  []critter.Species
	stickers map[string]*ebiten.Image
	// hats are the hat drawings by item id for the backpack's hat page,
	// which lists the session's held hats and is part of the sticker
	// page's tabbed backpack.
	hats map[string]*ebiten.Image
	// wall decorates the wall slots of the playthrough: its sticker method
	// is the scene's source of each slot's sticker. Nil when the hud was
	// made without a playthrough's start.
	wall *decorator
	// speaker reads a befriended sticker's name and fact aloud in the
	// sticker page's detail view. It is nil, which is silent, until a speech
	// voice is wired in.
	speaker ui.Speaker
	// sound plays the fanfare when a celebration opens; nil plays nothing.
	sound fanfare
	// confetti drives the celebrations' confetti.
	confetti *rand.Rand
}

// fanfare plays a sound effect; *audio.Manager is one.
type fanfare interface {
	PlaySound(name string)
}

// celebrationSound is the sound effect played when a celebration opens.
const celebrationSound = "quest_done"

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
//
// Every quest play reports Completed from now on is queued for its
// celebration.
func newHUDScene(font *text.GoTextFaceSource, scene *world.Scene, play *session.Session, atlas *guide.Atlas) *hudScene {
	h := &hudScene{
		world:    scene,
		play:     play,
		font:     font,
		face:     ui.NewTrackerFace(font),
		atlas:    atlas,
		here:     guide.Here{NPCPos: scene.NPCPos, ItemShown: shownItems(play)},
		confetti: rand.New(rand.NewPCG(confettiSeed1, confettiSeed2)),
	}
	play.OnChange(func(c quest.Change) {
		if c.Kind == quest.Completed {
			h.finished = append(h.finished, c.Quest)
		}
	})
	return h
}

// The confetti's seed. The confetti only looks random, so a fixed seed will
// do, and each celebration carries on from where the last one stopped.
const (
	confettiSeed1 = 0x636f6e66
	confettiSeed2 = 0x65747469
)

// arrowEnabled reports whether the helper arrow is shown: forced on by the
// start option "on" or "1" and off by "off" or "0", and otherwise as the
// preset p's profile says: on for little-explorer and off for explorer.
func arrowEnabled(p combat.Preset, option string) bool {
	switch option {
	case "on", "1":
		return true
	case "off", "0":
		return false
	}
	return preset.For(p).HelperArrow
}

// setArrow shows the helper arrow, finding its target with atlas, or hides
// it when atlas is nil. It can be called during play and takes effect from
// the next draw.
func (h *hudScene) setArrow(atlas *guide.Atlas) {
	h.atlas = atlas
}

// Update opens the celebration of the oldest quest finished and not
// celebrated yet, if there is one, and does nothing else on that tick.
// Otherwise it opens the settings on the gear button (Input.Settings) and
// skips the world's tick, as the press's paw, move and pointer belong to
// it; or it opens the backpack on Menu or a tap on the backpack button,
// then updates the world. Either way it moves the hud's clock on. From a press
// on the button until the pointer is released the world sees no Pointing.
//
// The hud is the stack's base, so it only updates while no overlay is up:
// a quest finished while the villager's dialogue is open is celebrated once
// the dialogue has closed, and a second quest once the first celebration has.
func (h *hudScene) Update(f engine.Frame) error {
	h.clock += f.DT
	if h.celebrate() {
		return nil
	}
	in := f.Input
	if in.Settings && h.openSettings != nil {
		h.openSettings()
		return nil
	}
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
// are now and, when the hud has species, the sticker page of the session's
// stickers and companion and the hat page of the session's held hats; the
// world is paused while it is open, so the pages do not change. The sticker
// page's companion button chooses the companion in the session, through
// chooseCompanion, and a tap on a hat wears it or takes it off, through
// wearHat.
func (h *hudScene) openBackpack() {
	if h.push == nil {
		return
	}
	lang := i18n.Language()
	rows := ui.QuestPageRows(h.play.Log().Entries(), lang)
	b := ui.NewBackpack(h.font, rows, i18n.T)
	if len(h.species) > 0 && h.items != nil {
		companion, _ := h.play.Companion()
		book := ui.NewStickerBook(h.species, h.play.Inventory().HasSticker, companion, h.items, lang)
		b.WithStickers(book, h.stickers).WithSpeaker(h.speaker).WithChooser(h.chooseCompanion).
			WithHats(heldHats(h.play, h.items), h.hats, h.wearHat)
	}
	h.push(b)
}

// chooseCompanion makes the species id the session's companion, or sends
// the companion home when id is empty, as the sticker page's companion
// button asks, and then has the world scene show the session's companion.
// The button is only on befriended critter species, so the session refusing
// it is a bug, which is logged.
func (h *hudScene) chooseCompanion(id string) {
	defer showCompanion(h.world, h.play, h.species)
	if id == "" {
		h.play.ClearCompanion()
		return
	}
	if err := h.play.SetCompanion(id); err != nil {
		log.Printf("sticker book: %v", err)
	}
}

// heldHats returns the hats of catalog that play holds, in catalog order,
// with the one the critter wears marked.
func heldHats(play *session.Session, catalog *inventory.Catalog) []ui.HatEntry {
	var hats []ui.HatEntry
	worn := play.Hat()
	for _, it := range catalog.Hats() {
		if play.Inventory().Count(it.ID) > 0 {
			hats = append(hats, ui.HatEntry{ID: it.ID, Worn: it.ID == worn})
		}
	}
	return hats
}

// wearHat puts the hat itemID on the critter in the session, or takes the
// worn hat off when itemID is empty, as a tap on the hat page asks, and then
// has the world scene show the session's hat. The page lists only held hats,
// so the session refusing one is a bug, which is logged.
func (h *hudScene) wearHat(itemID string) {
	defer func() { h.world.SetHat(h.play.Hat()) }()
	if itemID == "" {
		h.play.TakeOffHat()
		return
	}
	if err := h.play.WearHat(itemID); err != nil {
		log.Printf("hat page: %v", err)
	}
}

// celebrate pushes the celebration of the oldest quest in the queue, plays
// the fanfare for it, and reports whether it did. A quest the log does not
// know is dropped from the queue.
func (h *hudScene) celebrate() bool {
	if h.push == nil {
		return false
	}
	for len(h.finished) > 0 {
		id := h.finished[0]
		h.finished = h.finished[1:]
		def, ok := h.play.Log().Definition(id)
		if !ok {
			continue
		}
		h.push(ui.NewCelebration(h.font, def, h.items, i18n.Language(), h.confetti, i18n.T))
		if h.sound != nil {
			h.sound.PlaySound(celebrationSound)
		}
		return true
	}
	return false
}

// DrawWorld draws the world.
func (h *hudScene) DrawWorld(c engine.Canvas) {
	h.world.DrawWorld(c)
}

// DrawUI draws the world's interface, then the helper arrow, the quest
// tracker below the gear button and, while no overlay is up, the backpack
// button over it. The quest log is read on every draw, since starting a
// quest is not reported as a quest change (see trackerRows).
func (h *hudScene) DrawUI(screen *ebiten.Image, u engine.UI) {
	h.world.DrawUI(screen, u)
	entries, rows := h.trackerRows()
	tracker := h.trackerArea(screen, u.Unit)
	h.drawArrow(screen, tracker, u, entries, rows)
	ui.DrawTracker(tracker, u, h.face, rows)
	if h.overlaid == nil || !h.overlaid() {
		ui.DrawBackpackButton(screen, u)
	}
}

// drawArrow draws the helper arrow towards the target of the top tracker
// row's step. It draws nothing when the arrow is off, an overlay is up, no
// quest is active, the step has no target on this map, or the world has not
// been shown yet. tracker is the part of screen the tracker is drawn in.
func (h *hudScene) drawArrow(screen, tracker *ebiten.Image, u engine.UI, entries []quest.Entry, rows []ui.TrackerRow) {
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
	at := geom.Vec{X: tx, Y: ty}
	margin := ui.ArrowMargin * u.Unit
	a := ui.PlaceArrow(onScreen, at, margin)
	// Keep the arrow out from under the tracker rows, the backpack button
	// and the gear button, which are drawn over it.
	tb := tracker.Bounds()
	h.keepOut = ui.AppendTrackerLayout(h.keepOut[:0], geom.Vec{X: float64(tb.Min.X), Y: float64(tb.Min.Y)}, u.Unit, h.face, rows)
	h.keepOut = append(h.keepOut, ui.LayoutBackpackButton(float64(b.Dx()), float64(b.Dy()), u.Unit), engine.GearButtonRect(u.Unit))
	a = ui.AvoidRects(a, onScreen, at, margin, ui.ArrowRadius*u.Unit, h.keepOut)
	ui.DrawArrow(screen, a, h.clock, u.Unit)
}

// trackerRows reads the quest log's entries and returns them with the
// tracker's rows for them. The rows, with their counter text, are made again
// only when an entry's quest, status, step or count differs from the entries
// they were last made from, so a steady frame makes no new rows or text. The
// returned slices are the hud's, reused by the next call.
func (h *hudScene) trackerRows() ([]quest.Entry, []ui.TrackerRow) {
	h.entries = h.play.Log().AppendEntries(h.entries[:0])
	if !sameProgress(h.entries, h.rowsFrom) {
		h.rows = ui.TrackerRows(h.entries)
		h.rowsFrom = append(h.rowsFrom[:0], h.entries...)
	}
	return h.entries, h.rows
}

// sameProgress reports whether a and b list the same quests, in the same
// order, each with the same status, step and counter, so the tracker's rows
// for one are the rows for the other.
func sameProgress(a, b []quest.Entry) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		x, y := a[i], b[i]
		if x.Definition.ID != y.Definition.ID || x.Definition.Main != y.Definition.Main ||
			x.Status != y.Status || x.Step != y.Step || x.Count != y.Count || x.Of != y.Of {
			return false
		}
	}
	return true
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

// trackerArea returns the part of screen below the gear button, which the
// engine draws in the top-left corner, so the tracker rows start under it.
// The sub-image is made again only when the screen image or that part of it
// changes, so a steady frame makes none.
func (h *hudScene) trackerArea(screen *ebiten.Image, unit float64) *ebiten.Image {
	b := screen.Bounds()
	top := b.Min.Y + int(math.Ceil(engine.GearButtonRect(unit).Max.Y))
	area := image.Rect(b.Min.X, min(top, b.Max.Y), b.Max.X, b.Max.Y)
	if h.tracker == nil || h.trackerOf != screen || h.trackerRect != area {
		h.tracker = screen.SubImage(area).(*ebiten.Image)
		h.trackerOf, h.trackerRect = screen, area
	}
	return h.tracker
}
