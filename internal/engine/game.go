// Package engine glues the game to Ebitengine: the game loop, the input
// abstraction, the touch controls, the camera and the view that places the
// world on the screen.
package engine

import (
	"image"
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Scene is one screen of the game, such as the meadow.
type Scene interface {
	// Update advances the scene by one tick.
	Update(f Frame) error
	// DrawWorld draws the world on the canvas.
	DrawWorld(c Canvas)
	// DrawUI draws text and other interface over the world at full screen
	// resolution, so text stays sharp.
	DrawUI(screen *ebiten.Image, ui UI)
}

// Frame is what a scene gets every tick.
type Frame struct {
	Input Input
	View  View
	// DT is the length of a tick, in seconds.
	DT float64
	// ScreenW and ScreenH are the size of the screen, in screen pixels, and
	// Unit is the number of screen pixels per CSS pixel, as in UI. They let a
	// scene hit-test its interface in Update, before it is drawn.
	ScreenW, ScreenH float64
	Unit             float64
}

// Canvas is the part of the screen that shows the world. Scenes draw on it
// at full screen resolution.
type Canvas struct {
	Image *ebiten.Image
	// Scale is how many screen pixels one world pixel covers.
	Scale float64
	// OffX and OffY are where the top-left corner of the view lands on Image.
	OffX, OffY float64
}

// At returns where the point p, in view pixels, lands on Image.
func (c Canvas) At(p geom.Vec) (x, y float32) {
	return float32(p.X*c.Scale + c.OffX), float32(p.Y*c.Scale + c.OffY)
}

// UI tells a scene how to place its interface on the screen.
type UI struct {
	View View
	// Unit is the number of screen pixels per CSS pixel. Interface sizes are
	// given in CSS pixels and multiplied by Unit, so a button or a line of
	// text has the same physical size on every screen.
	Unit float64
}

// Options configure a Game.
type Options struct {
	// Font is used by the debug overlay.
	Font *text.GoTextFaceSource
	// TouchPad turns on the floating touch pad on the left half of the
	// screen. Without it, a finger anywhere on the world walks the critter
	// there.
	TouchPad bool
	// UIImages supplies the exported touch control artwork.
	UIImages map[string]*ebiten.Image
}

// borderColor fills the screen around the world on very wide or tall screens.
var borderColor = color.NRGBA{0x18, 0x14, 0x25, 0xff}

// debugTextSize is the size of the debug overlay text, in CSS pixels.
const debugTextSize = 13

// Game runs a scene. It implements ebiten.Game.
type Game struct {
	scene Scene
	input inputReader
	debug debugOverlay

	screenW, screenH int
	unit             float64
	view             View

	// world is the sub-image of worldOf, the screen image, that shows the
	// world, at worldArea. It is made again only when the screen image or
	// the area changes, so a steady frame makes no new sub-image.
	world     *ebiten.Image
	worldOf   *ebiten.Image
	worldArea image.Rectangle
}

// NewGame returns a game that runs scene, or an error if touch artwork is missing.
func NewGame(scene Scene, opts Options) (*Game, error) {
	if err := ValidateImages(opts.UIImages, "paw_button", "joystick_ring", "joystick_knob", gearImage); err != nil {
		return nil, err
	}
	g := &Game{
		scene: scene,
		input: inputReader{touch: touchControls{padEnabled: opts.TouchPad, images: opts.UIImages}},
		unit:  1,
		view:  viewFor(minWorldWidth, minWorldHeight),
	}
	if opts.Font != nil {
		g.debug.face = NewFace(opts.Font, debugTextSize, 500)
	}
	return g, nil
}

// SetTouchPad turns the floating touch pad on the left half of the screen on
// or off during play, as Options.TouchPad does at start. With it off, a new
// finger anywhere on the world walks the critter there; a finger steering
// with the pad when it is turned off stops steering until it lifts.
func (g *Game) SetTouchPad(on bool) {
	g.input.touch.setPad(on)
}

// TouchPad reports whether the floating touch pad is on, as Options.TouchPad
// or the last SetTouchPad left it.
func (g *Game) TouchPad() bool {
	return g.input.touch.padEnabled
}

// Layout is never called, because Game implements LayoutF. It is here to
// satisfy ebiten.Game.
func (g *Game) Layout(outsideWidth, outsideHeight int) (int, int) {
	w, h := g.LayoutF(float64(outsideWidth), float64(outsideHeight))
	return int(w), int(h)
}

// LayoutF makes the screen image as large as the window in device pixels, so
// text and interface are drawn at full resolution, and picks the world view
// for that size.
func (g *Game) LayoutF(outsideWidth, outsideHeight float64) (float64, float64) {
	unit := 1.0
	if m := ebiten.Monitor(); m != nil && m.DeviceScaleFactor() > 0 {
		unit = m.DeviceScaleFactor()
	}
	w := math.Max(1, math.Ceil(outsideWidth*unit))
	h := math.Max(1, math.Ceil(outsideHeight*unit))
	g.screenW, g.screenH = int(w), int(h)
	g.unit = unit
	g.view = viewFor(g.screenW, g.screenH)
	return w, h
}

// overlaidScene is implemented by scenes, such as a Stack, that can have an
// overlay up which takes all the input.
type overlaidScene interface {
	// Overlaid reports whether an overlay is up.
	Overlaid() bool
}

// overlaid reports whether the scene has an overlay up.
func (g *Game) overlaid() bool {
	s, ok := g.scene.(overlaidScene)
	return ok && s.Overlaid()
}

// Update reads the input and advances the scene by one tick. While the scene
// has an overlay up, the touch controls are modal: a new finger only taps.
func (g *Game) Update() error {
	g.input.touch.modal = g.overlaid()
	l := g.touchLayout()
	in := g.input.read(g.view, l)
	if debugEnabled {
		g.debug.update(in, g.input.touch.count())
	}
	tps := ebiten.TPS()
	if tps <= 0 {
		tps = ebiten.DefaultTPS
	}
	return g.scene.Update(Frame{
		Input:   in,
		View:    g.view,
		DT:      1 / float64(tps),
		ScreenW: l.screenW,
		ScreenH: l.screenH,
		Unit:    l.unit,
	})
}

// Draw draws the world and then the interface on top, both at full screen
// resolution.
func (g *Game) Draw(screen *ebiten.Image) {
	screen.Fill(borderColor)
	g.drawWorld(screen)
	g.scene.DrawUI(screen, UI{View: g.view, Unit: g.unit})
	// An overlay pushed during the last Update hides the controls at once.
	g.input.touch.modal = g.overlaid()
	g.input.touch.draw(screen, g.touchLayout(), g.input.mouse.onGear)
	if debugEnabled {
		g.debug.draw(screen, g)
	}
}

// drawWorld lets the scene draw on the part of the screen that shows the
// world, so nothing spills onto the border.
func (g *Game) drawWorld(screen *ebiten.Image) {
	v := g.view
	area := image.Rect(v.OffX, v.OffY, v.OffX+v.W*v.Scale, v.OffY+v.H*v.Scale)
	if g.world == nil || g.worldOf != screen || g.worldArea != area {
		g.world = screen.SubImage(area).(*ebiten.Image)
		g.worldOf, g.worldArea = screen, area
	}
	c := Canvas{
		Image: g.world,
		Scale: float64(v.Scale),
		OffX:  float64(v.OffX),
		OffY:  float64(v.OffY),
	}
	g.scene.DrawWorld(c)
	if debugEnabled {
		g.debug.drawWorld(c, g.scene)
	}
}

func (g *Game) touchLayout() touchLayout {
	return touchLayout{screenW: float64(g.screenW), screenH: float64(g.screenH), unit: g.unit}
}
