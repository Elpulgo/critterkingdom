package engine

import (
	"fmt"
	"image/color"
	"math"
	"runtime"
	"time"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/inpututil"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"
)

// debugScene is implemented by scenes that add their own lines and drawings
// to the debug overlay.
type debugScene interface {
	// DebugLines returns extra lines of text for the overlay.
	DebugLines() []string
	// DrawDebug draws on the canvas after the scene has drawn the world.
	DrawDebug(c Canvas)
}

// debugBackdrop is boxed into a color.Color once, here, so painting the
// overlay does not box it again.
var debugBackdrop color.Color = color.NRGBA{0x18, 0x14, 0x25, 0xb0}

// debugOverlay shows the frame rate, memory and allocations per frame, the
// screen and world sizes and the latest input on top of the game. It is only
// shown in builds with the debug tag, and F3 hides and shows it.
//
// Its text is built and painted onto panel only when a memory sample is
// taken (once a second), when the overlay is shown again and when the unit
// changes, so the readings, the input included, refresh once a second. A
// frame in between formats nothing: it draws panel and the scene's debug
// marks. That keeps the overlay's own cost out of the allocations per frame
// it reports, except for the text built once a second (tens of
// allocations, spread over the frames of that second) and whatever
// Ebitengine allocates to draw panel and the marks.
type debugOverlay struct {
	hidden  bool
	face    *text.GoTextFace
	paws    int
	menus   int
	last    Input
	fingers int
	mem     memSampler
	stats   runtime.MemStats

	// lines is the overlay's text. textReady is false until it is built and
	// again once the overlay is shown after being hidden, and textUnit is
	// the unit it was built at.
	lines     []string
	textReady bool
	textUnit  float64
	// panel is lines painted on their backdrop. It only grows, so a reading
	// a few pixels wider than the last needs no new image.
	panel   *ebiten.Image
	panelOp ebiten.DrawImageOptions
}

func (d *debugOverlay) update(in Input, fingers int) {
	if inpututil.IsKeyJustPressed(ebiten.KeyF3) {
		d.hidden = !d.hidden
		if !d.hidden {
			d.textReady = false
		}
	}
	if in.Paw {
		d.paws++
	}
	if in.Menu {
		d.menus++
	}
	d.last = in
	d.fingers = fingers
}

func (d *debugOverlay) drawWorld(c Canvas, scene Scene) {
	if d.hidden {
		return
	}
	if s, ok := scene.(debugScene); ok {
		s.DrawDebug(c)
	}
}

// sampleMemory counts a drawn frame at now and, once a second, reads the
// runtime's memory statistics. It reports whether it read them. ReadMemStats
// stops the world, so it is only called here, from the overlay that Game.Draw
// draws only when debugEnabled. Frames are counted while the overlay is
// hidden too, so a reading that spans time with the overlay hidden still
// divides the allocations by every frame drawn.
func (d *debugOverlay) sampleMemory(now time.Time) bool {
	if !d.mem.frame(now) {
		return false
	}
	runtime.ReadMemStats(&d.stats)
	d.mem.add(now, d.stats.HeapInuse, d.stats.Sys, d.stats.Mallocs)
	return true
}

// refreshText counts a frame drawn at now and builds the overlay's text again
// when a memory sample was just taken, the overlay was just shown or the unit
// changed. It reports whether it built the text. While the overlay is hidden
// it builds nothing.
func (d *debugOverlay) refreshText(now time.Time, g *Game) bool {
	sampled := d.sampleMemory(now)
	if d.hidden || (!sampled && d.textReady && d.textUnit == g.unit) {
		return false
	}
	d.writeLines(g)
	d.textReady, d.textUnit = true, g.unit
	return true
}

// writeLines formats the overlay's text from the latest readings.
func (d *debugOverlay) writeLines(g *Game) {
	in, v := d.last, g.view
	point := "-"
	if in.Pointing {
		point = fmt.Sprintf("%.0f,%.0f", in.Point.X, in.Point.Y)
	}
	d.lines = append(d.lines[:0],
		fmt.Sprintf("fps %.0f  tps %.0f", ebiten.ActualFPS(), ebiten.ActualTPS()),
		d.mem.line,
		fmt.Sprintf("screen %dx%d  dpr %.2f", g.screenW, g.screenH, g.unit),
		fmt.Sprintf("world %dx%d  scale %d", v.W, v.H, v.Scale),
		fmt.Sprintf("move %+.2f,%+.2f  point %s", in.Move.X, in.Move.Y, point),
		fmt.Sprintf("paw %d  menu %d  fingers %d", d.paws, d.menus, d.fingers),
	)
	if s, ok := g.scene.(debugScene); ok {
		d.lines = append(d.lines, s.DebugLines()...)
	}
}

func (d *debugOverlay) draw(screen *ebiten.Image, g *Game) {
	if d.refreshText(time.Now(), g) && d.face != nil {
		d.paint(g.unit)
	}
	if d.hidden || d.panel == nil {
		return
	}
	screen.DrawImage(d.panel, &d.panelOp)
}

// paint draws lines on their backdrop onto panel, at unit screen pixels per
// CSS pixel.
func (d *debugOverlay) paint(unit float64) {
	d.face.Size = debugTextSize * unit
	lh := LineHeight(d.face)
	pad := 6 * unit
	w := 0.0
	for _, l := range d.lines {
		w = max(w, text.Advance(l, d.face))
	}
	h := lh * float64(len(d.lines))
	pw, ph := int(math.Ceil(w+2*pad)), int(math.Ceil(h+2*pad))
	if d.panel == nil || d.panel.Bounds().Dx() < pw || d.panel.Bounds().Dy() < ph {
		if d.panel != nil {
			b := d.panel.Bounds()
			pw, ph = max(pw, b.Dx()), max(ph, b.Dy())
			d.panel.Deallocate()
		}
		d.panel = ebiten.NewImage(pw, ph)
	}
	d.panel.Clear()
	vector.FillRect(d.panel, 0, 0, float32(w+2*pad), float32(h+2*pad), debugBackdrop, false)
	for i, l := range d.lines {
		DrawText(d.panel, l, d.face, pad, pad+float64(i)*lh, text.AlignStart, color.White)
	}
}
