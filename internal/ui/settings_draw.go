package ui

import (
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/settings"
)

// More placeholder interface colours from the Endesga 32 palette, for the
// settings screen.
var (
	// backdropDim darkens the paused world behind the settings panel.
	backdropDim = color.NRGBA{0x18, 0x14, 0x25, 0xa0}
	// offGrey is the face of a setting button that is off.
	offGrey = color.NRGBA{0xc0, 0xcb, 0xdc, 0xff}
	skyBlue = color.NRGBA{0x2c, 0xe8, 0xf5, 0xff}
)

// Settings screen drawing sizes, in CSS pixels; they are multiplied by the
// unit.
const (
	// ringGap and ringWidth are the ring around the highlighted button: it
	// starts ringGap outside the button and is ringWidth wide, so it stays
	// inside the settingGap between two buttons.
	ringGap   = 3
	ringWidth = 4
	// slashWidth is the red slash across a setting that is off.
	slashWidth = 6
	// settingOutline is the outline of the close button and of each
	// setting button.
	settingOutline = 3
)

// DrawUI draws the settings screen at the places LayoutSettings gives: a
// dimmed backdrop over the paused world, the panel, the close button and the
// four setting buttons, each a picture a child understands without reading.
// A setting that is on is bright with a green check; one that is off is
// grey with a red slash. The controls button is never off: it shows the
// picture of the current choice, a joystick for the pad or a pointing finger
// for tap. The highlighted button has a dark ring around it.
func (s *Settings) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if s.done {
		return
	}
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	b := screen.Bounds()
	w, h := float64(b.Dx()), float64(b.Dy())
	l := LayoutSettings(w, h, u)

	vector.FillRect(screen, 0, 0, float32(w), float32(h), backdropDim, false)

	fillRoundRect(screen, offset(l.Panel, shadowDrop*u), panelRadius*u, dropShadow)
	fillRoundRect(screen, l.Panel, panelRadius*u, panelCream)
	strokeRoundRect(screen, l.Panel, panelRadius*u, panelOutline*u, warmTaupe)

	drawCloseButton(screen, l.Close, u)

	hi := s.Highlighted()
	for i, r := range l.Buttons {
		s.drawSettingButton(screen, i, r, i == hi, u)
	}
}

// drawCloseButton draws the close button in r: a white rounded square with a
// white cross on a red disc.
func drawCloseButton(screen *ebiten.Image, r geom.Rect, u float64) {
	fillRoundRect(screen, offset(r, shadowDrop*u), buttonRadius*u, dropShadow)
	fillRoundRect(screen, r, buttonRadius*u, white)
	strokeRoundRect(screen, r, buttonRadius*u, settingOutline*u, warmTaupe)
	c := center(r)
	drawIcon(screen, "cross", c.X, c.Y, (r.Max.X-r.Min.X)*0.32, u)
}

// drawSettingButton draws setting button i in r, with its picture, its on or
// off state and, when highlighted, the ring around it.
func (s *Settings) drawSettingButton(screen *ebiten.Image, i int, r geom.Rect, highlighted bool, u float64) {
	on, toggles := s.settingOn(i)
	fill, edge := white, leafGreen
	if !on {
		fill, edge = offGrey, headOutline
	}
	if highlighted {
		ring := r.Inset(-(ringGap + ringWidth) * u)
		strokeRoundRect(screen, ring, (buttonRadius+ringGap+ringWidth)*u, ringWidth*u, cocoa)
	}
	fillRoundRect(screen, offset(r, shadowDrop*u), buttonRadius*u, dropShadow)
	fillRoundRect(screen, r, buttonRadius*u, fill)
	strokeRoundRect(screen, r, buttonRadius*u, settingOutline*u, edge)

	side := r.Max.X - r.Min.X
	c := center(r)
	p := picture{cx: c.X, cy: c.Y, s: side * 0.3}
	p.w = p.s * 0.1
	p.line, p.accent = cocoa, settingAccent(i, s.current)
	if !on {
		p.line, p.accent = headOutline, headGrey
	}
	switch i {
	case SettingSound:
		p.speaker(screen)
	case SettingReadAloud:
		p.speechBubble(screen)
	case SettingControls:
		if s.current.Controls == settings.ControlsPad {
			p.joystick(screen)
		} else {
			p.pointingFinger(screen)
		}
	case SettingPeaceful:
		p.sleepingFace(screen)
	}

	if !toggles {
		return
	}
	if on {
		// The check badge hangs over the bottom-right corner, clear of the
		// picture.
		drawIcon(screen, "check", r.Max.X-side*0.1, r.Max.Y-side*0.1, side*0.14, u)
		return
	}
	k := p.s * 0.95
	var slash vector.Path
	slash.MoveTo(float32(c.X-k), float32(c.Y-k))
	slash.LineTo(float32(c.X+k), float32(c.Y+k))
	strokePath(screen, &slash, (slashWidth+4)*u, offGrey)
	strokePath(screen, &slash, slashWidth*u, poppyRed)
}

// settingOn reports whether setting button i shows the on state, and
// whether the button is an on/off switch at all. The controls button
// chooses between two ways to play, neither of them off, so it always
// shows as on and carries neither a check nor a slash.
func (s *Settings) settingOn(i int) (on, toggles bool) {
	switch i {
	case SettingSound:
		return s.current.Sound, true
	case SettingReadAloud:
		return s.current.ReadAloud, true
	case SettingPeaceful:
		return s.current.Peaceful, true
	}
	return true, false
}

// settingAccent is the bright colour of setting button i's picture when the
// setting is on.
func settingAccent(i int, cur settings.Settings) color.Color {
	switch i {
	case SettingSound:
		return sunnyYellow
	case SettingReadAloud:
		return skyBlue
	case SettingControls:
		if cur.Controls == settings.ControlsPad {
			return poppyRed
		}
	}
	return portraitPeach
}

// center returns the middle of r.
func center(r geom.Rect) geom.Vec {
	return geom.Vec{X: (r.Min.X + r.Max.X) / 2, Y: (r.Min.Y + r.Max.Y) / 2}
}

// picture draws one of the setting pictures centred on cx, cy, in a square
// reaching s from the centre on every side. Shapes are filled with accent and
// outlined w wide in line.
type picture struct {
	cx, cy, s, w float64
	line, accent color.Color
}

// at returns the point x, y given in units of s from the picture's centre.
func (p picture) at(x, y float64) (float32, float32) {
	return float32(p.cx + x*p.s), float32(p.cy + y*p.s)
}

// rect returns the rectangle from x0, y0 to x1, y1, in units of s from the
// picture's centre.
func (p picture) rect(x0, y0, x1, y1 float64) geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: p.cx + x0*p.s, Y: p.cy + y0*p.s},
		Max: geom.Vec{X: p.cx + x1*p.s, Y: p.cy + y1*p.s},
	}
}

// polygon returns the closed path through pts, given as x, y pairs in units
// of s from the picture's centre.
func (p picture) polygon(pts ...float64) *vector.Path {
	var path vector.Path
	path.MoveTo(p.at(pts[0], pts[1]))
	for i := 2; i+1 < len(pts); i += 2 {
		path.LineTo(p.at(pts[i], pts[i+1]))
	}
	path.Close()
	return &path
}

// capsuleOutline and capsuleFill draw a line from x0, y0 to x1, y1 with
// round ends, width wide in units of s: first the outline, then, once every
// outline of a picture is drawn, the fill, so touching parts share one
// outline.
func (p picture) capsuleOutline(dst *ebiten.Image, x0, y0, x1, y1, width float64) {
	p.capsule(dst, x0, y0, x1, y1, width*p.s+2*p.w, p.line)
}

func (p picture) capsuleFill(dst *ebiten.Image, x0, y0, x1, y1, width float64) {
	p.capsule(dst, x0, y0, x1, y1, width*p.s, p.accent)
}

func (p picture) capsule(dst *ebiten.Image, x0, y0, x1, y1, width float64, clr color.Color) {
	var path vector.Path
	path.MoveTo(p.at(x0, y0))
	path.LineTo(p.at(x1, y1))
	strokePath(dst, &path, width, clr)
}

// speaker draws a loudspeaker with two sound waves.
func (p picture) speaker(dst *ebiten.Image) {
	body := p.rect(-0.8, -0.28, -0.42, 0.28)
	cone := p.polygon(-0.42, -0.28, 0.02, -0.68, 0.02, 0.68, -0.42, 0.28)
	fillRoundRect(dst, body.Inset(-p.w), p.w, p.line)
	strokePath(dst, cone, 2*p.w, p.line)
	fillRoundRect(dst, body, p.w/2, p.accent)
	fillPath(dst, cone, p.accent)

	x, y := p.at(0.08, 0)
	for _, r := range []float64{0.36, 0.68} {
		var wave vector.Path
		wave.Arc(x, y, float32(r*p.s), -0.27*math.Pi, 0.27*math.Pi, vector.Clockwise)
		strokePath(dst, &wave, 1.4*p.w, p.line)
	}
}

// speechBubble draws a round speech bubble with a tail and three dots: words
// being said.
func (p picture) speechBubble(dst *ebiten.Image) {
	bubble := p.rect(-0.85, -0.7, 0.85, 0.35)
	radius := 0.35 * p.s
	tail := p.polygon(-0.4, 0.25, -0.6, 0.8, 0.05, 0.25)
	fillRoundRect(dst, bubble.Inset(-p.w), radius+p.w, p.line)
	strokePath(dst, tail, 2*p.w, p.line)
	fillRoundRect(dst, bubble, radius, p.accent)
	fillPath(dst, tail, p.accent)

	for _, x := range []float64{-0.42, 0, 0.42} {
		dx, dy := p.at(x, -0.18)
		vector.FillCircle(dst, dx, dy, float32(0.12*p.s), p.line, true)
	}
}

// joystick draws a joystick: a stick on a flat base with a round knob, the
// picture of the on-screen pad.
func (p picture) joystick(dst *ebiten.Image) {
	fillEllipse(dst, p.cx, p.cy+0.55*p.s, 0.75*p.s, 0.28*p.s, p.line)
	p.capsule(dst, 0, 0.5, 0, -0.2, 0.2*p.s, p.line)
	kx, ky := p.at(0, -0.4)
	vector.FillCircle(dst, kx, ky, float32(0.38*p.s+p.w), p.line, true)
	vector.FillCircle(dst, kx, ky, float32(0.38*p.s), p.accent, true)
	// A shine on the knob makes it read as a ball.
	sx, sy := p.at(-0.12, -0.52)
	vector.FillCircle(dst, sx, sy, float32(0.1*p.s), white, true)
}

// pointingFinger draws a hand pointing up with its finger, touching the
// screen where two small arcs ripple out: the picture of tap to walk.
func (p picture) pointingFinger(dst *ebiten.Image) {
	palm := p.rect(-0.38, 0.05, 0.42, 0.85)
	radius := 0.22 * p.s
	fillRoundRect(dst, palm.Inset(-p.w), radius+p.w, p.line)
	p.capsuleOutline(dst, -0.06, -0.45, -0.06, 0.3, 0.3)
	p.capsuleOutline(dst, -0.36, 0.45, -0.58, 0.18, 0.24)
	fillRoundRect(dst, palm, radius, p.accent)
	p.capsuleFill(dst, -0.06, -0.45, -0.06, 0.3, 0.3)
	p.capsuleFill(dst, -0.36, 0.45, -0.58, 0.18, 0.24)

	// The ripple sits round the fingertip, above it.
	x, y := p.at(-0.06, -0.6)
	for _, r := range []float64{0.22, 0.4} {
		var ripple vector.Path
		ripple.Arc(x, y, float32(r*p.s), 1.15*math.Pi, 1.85*math.Pi, vector.Clockwise)
		strokePath(dst, &ripple, p.w, p.line)
	}
}

// sleepingFace draws a round face with closed eyes and a small open mouth,
// with "zzz" rising from it: the enemies sleep in Peaceful mode.
func (p picture) sleepingFace(dst *ebiten.Image) {
	fx, fy := p.cx-0.15*p.s, p.cy+0.18*p.s
	r := 0.6 * p.s
	fillEllipse(dst, fx, fy, r+p.w, r+p.w, p.line)
	fillEllipse(dst, fx, fy, r, r, p.accent)

	for _, side := range []float64{-1, 1} {
		var eye vector.Path
		eye.Arc(float32(fx+side*0.25*p.s), float32(fy-0.12*p.s), float32(0.13*p.s), 0.1*math.Pi, 0.9*math.Pi, vector.Clockwise)
		strokePath(dst, &eye, p.w, p.line)
	}
	fillEllipse(dst, fx, fy+0.28*p.s, 0.08*p.s, 0.1*p.s, p.line)

	// Three z letters, each smaller and higher, off to the top right.
	zs := [3][3]float64{{0.48, -0.42, 0.18}, {0.7, -0.7, 0.14}, {0.88, -0.92, 0.1}}
	for _, z := range zs {
		x, y, h := z[0], z[1], z[2]
		var path vector.Path
		path.MoveTo(p.at(x-h, y-h))
		path.LineTo(p.at(x+h, y-h))
		path.LineTo(p.at(x-h, y+h))
		path.LineTo(p.at(x+h, y+h))
		strokePath(dst, &path, p.w, p.line)
	}
}
