package world

import (
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Colours used by the remaining code-drawn effects and map elements.
var (
	waterDeep   = color.NRGBA{0x00, 0x99, 0xdb, 0xff}
	stoneGrey   = color.NRGBA{0x8b, 0x9b, 0xb4, 0xff}
	stoneLight  = color.NRGBA{0xc0, 0xcb, 0xdc, 0xff}
	barkBrown   = color.NRGBA{0x73, 0x3e, 0x39, 0xff}
	flowerHeart = color.NRGBA{0xfe, 0xae, 0x34, 0xff}
	petalWhite  = color.NRGBA{0xff, 0xff, 0xff, 0xff}
	petalPink   = color.NRGBA{0xf6, 0x75, 0x7a, 0xff}
	ink         = color.NRGBA{0x18, 0x14, 0x25, 0xff}
	cocoa       = color.NRGBA{0x3e, 0x27, 0x31, 0xff}
	shadow      = color.NRGBA{0x00, 0x00, 0x00, 0x3c}
	white       = color.NRGBA{0xff, 0xff, 0xff, 0xff}
	debugColor  = color.NRGBA{0xfe, 0xe7, 0x61, 0xff}
	missingTile = color.NRGBA{0xff, 0x00, 0xff, 0xff}
	zoneDebug   = color.NRGBA{0xff, 0x00, 0x44, 0xff}
	sparkle     = color.NRGBA{0xfe, 0xe7, 0x61, 0xff}
	// nightTint is the art bible's night tint, deep water blue at 40%
	// opacity, laid over the world at night.
	nightTint = color.NRGBA{0x12, 0x4e, 0x89, 0x66}
)

const (
	// critterHeight is how far the tips of the critter's ears are above its
	// feet, in world pixels.
	critterHeight = 17
	// villagerHeight is how far the tips of a villager's ears are above its
	// feet, in world pixels.
	villagerHeight = 20
	// reach is how far a prop shape can extend beyond its object rectangle, in
	// world pixels. Props further than this outside the view are not drawn.
	reach = 6
	// wildReach is how far a wild critter's drawing, hop, sparkles and
	// notice mark included, can extend from its feet, in world pixels.
	wildReach = 40
	// noticeTop is how far above a wild critter's feet the top of its notice
	// mark is, in world pixels; it sits clear of the top sparkle.
	noticeTop = 21.5
	// sparkleCount is how many stars twinkle around a rare critter.
	sparkleCount = 3
	// sparklePace is how fast a star twinkles, in radians per second.
	sparklePace = 2 * math.Pi / 1.2
	// enemyReach is how far an enemy's drawing, with its flowers and shake,
	// can extend beyond its sprite box, in world pixels.
	enemyReach = 12
	// itemReach is how far an item's drawing can extend from its position,
	// in world pixels.
	itemReach = 12
	// shakeRate is how many times a second a telegraphing Thistle Beast
	// shakes from side to side, and shakeWidth how far, in world pixels.
	shakeRate  = 12
	shakeWidth = 1.0
	// grubReach is how far the Grub's drawing, with its shake and the ring
	// of flowers around a friend, can extend beyond its sprite box, in world
	// pixels.
	grubReach = 16
	// grubShakeWidth is how far the Grub shakes from side to side while it
	// winds up its roll, in world pixels; it shakes at shakeRate.
	grubShakeWidth = 1.5
	// starSize is the width and height of each star in the boss's star row,
	// starGap the space between two stars and starTop the space above the
	// row, all in view pixels.
	starSize = 14.0
	starGap  = 4.0
	starTop  = 4.0
)

// drawTileArt handles map types that do not yet have exported artwork.
func drawTileArt(p *pen, kind string, x, y, w, h float64, row int) {
	switch kind {
	case "wall":
		drawWall(p, x, y, w, h, row)
	case "roof":
		drawRoof(p, x, y, w, h)
	case "door":
		drawDoor(p, x, y, w, h)
	default:
		p.rect(x, y, w, h, missingTile)
	}
}

// drawFlower draws four round petals around a heart.
func drawFlower(p *pen, x, y float64, petal color.NRGBA) {
	p.circle(x-0.9, y, 0.7, petal)
	p.circle(x+0.9, y, 0.7, petal)
	p.circle(x, y-0.9, 0.7, petal)
	p.circle(x, y+0.9, 0.7, petal)
	p.circle(x, y, 0.6, flowerHeart)
}

// drawWall draws a stone wall of two brick courses. row offsets the vertical
// joints of every other tile row, so a tall wall looks bonded.
func drawWall(p *pen, x, y, w, h float64, row int) {
	p.rect(x, y, w, h, stoneGrey)
	mortar := stoneLight
	p.rect(x, y+h/2-0.3, w, 0.6, mortar)
	p.rect(x, y+h-0.6, w, 0.6, mortar)
	shift := 0.0
	if row%2 != 0 {
		shift = w / 4
	}
	p.rect(x+w/4+shift-0.3, y, 0.6, h/2, mortar)
	p.rect(x+w*3/4-shift-0.3, y+h/2, 0.6, h/2, mortar)
}

// drawRoof draws red roof shingles: two rows of rounded tiles with a dark
// line under each row.
func drawRoof(p *pen, x, y, w, h float64) {
	p.rect(x, y, w, h, petalPink)
	edge := fade(cocoa, 0.45)
	for i := 0; i < 2; i++ {
		bottom := y + h*float64(i+1)/2
		p.rect(x, bottom-0.6, w, 0.6, edge)
		for j := 0; j < 4; j++ {
			p.ellipse(x+w*(float64(j)+0.5)/4, bottom-h/8, w/10, h/14, fade(white, 0.25))
		}
	}
}

// drawDoor draws a wooden door with a rounded top and a brass knob, set in a
// stone wall.
func drawDoor(p *pen, x, y, w, h float64) {
	p.rect(x, y, w, h, stoneGrey)
	dw := w * 0.6
	dx := x + (w-dw)/2
	top := y + h*0.25
	p.circle(x+w/2, top, dw/2, barkBrown)
	p.rect(dx, top, dw, y+h-top, barkBrown)
	p.rect(x+w/2-0.25, top-dw/2+1, 0.5, y+h-top+dw/2-1, cocoa)
	p.circle(dx+dw*0.8, y+h*0.62, 0.8, flowerHeart)
}

// The stick and swoosh of a swing, in world pixels from the swing's origin.
const (
	// stickArc is how far the stick sweeps over one swing, in radians: from
	// 60 degrees to one side of the swing's direction to 60 to the other.
	stickArc = 2 * math.Pi / 3
	// stickFrom and stickTo are where the stick starts and ends along its
	// direction, and stickWidth how thick it is.
	stickFrom  = 3
	stickTo    = 12
	stickWidth = 1.4
	// swooshInner and swooshOuter are the radii of the swoosh band, and
	// swooshSteps how many pieces its arc is drawn in.
	swooshInner = 7
	swooshOuter = 14
	swooshSteps = 8
	// swooshAlpha is the swoosh's opacity at the start of a swing; it fades
	// to nothing by the end.
	swooshAlpha = 0.7
)

// stickDir returns the unit vector the stick points along at progress, from
// 0 to 1, of a swing along dir: 60 degrees to one side of dir at 0, along dir
// at 0.5 and 60 degrees to the other side at 1. A swing to the right goes
// from above to below, a swing down from right to left and a swing up from
// left to right; a swing with any part to the left is the mirror image, in
// X, of the swing to the right. A zero dir gives the zero vector.
func stickDir(dir geom.Vec, progress float64) geom.Vec {
	d := dir.Normalized()
	mirrored := d.X < 0
	if mirrored {
		d.X = -d.X
	}
	sin, cos := math.Sincos((progress - 0.5) * stickArc)
	v := geom.Vec{X: d.X*cos - d.Y*sin, Y: d.X*sin + d.Y*cos}
	if mirrored {
		v.X = -v.X
	}
	return v
}

// drawSwing draws a swing along dir at progress, from 0 to 1, from the world
// point origin: a fading swoosh band over the arc the stick has swept so
// far, and the stick on top of it where stickDir says it points now.
func drawSwing(p *pen, origin, dir geom.Vec, progress float64) {
	if progress > 0 {
		xy := make([]float64, 0, 4*(swooshSteps+1))
		for i := 0; i <= swooshSteps; i++ {
			v := stickDir(dir, progress*float64(i)/swooshSteps)
			xy = append(xy, origin.X+swooshOuter*v.X, origin.Y+swooshOuter*v.Y)
		}
		for i := swooshSteps; i >= 0; i-- {
			v := stickDir(dir, progress*float64(i)/swooshSteps)
			xy = append(xy, origin.X+swooshInner*v.X, origin.Y+swooshInner*v.Y)
		}
		p.polygon(fade(white, swooshAlpha*(1-progress)), xy...)
	}
	v := stickDir(dir, progress)
	n := geom.Vec{X: -v.Y, Y: v.X}.Scale(stickWidth / 2)
	from, to := origin.Add(v.Scale(stickFrom)), origin.Add(v.Scale(stickTo))
	p.polygon(barkBrown,
		from.X+n.X, from.Y+n.Y, to.X+n.X, to.Y+n.Y,
		to.X-n.X, to.Y-n.Y, from.X-n.X, from.Y-n.Y)
}

// drawSparkle draws sparkleCount four-point stars around a rare critter whose
// body is centred on x, y. Each star grows and shrinks in turn as t, in
// seconds, goes on; phase shifts the twinkle so neighbouring critters do not
// twinkle in step.
func drawSparkle(p *pen, x, y, t, phase float64) {
	for i := range sparkleCount {
		a := 2 * math.Pi * float64(i) / sparkleCount
		sx := x + 7*math.Cos(a-math.Pi/2)
		sy := y + 6*math.Sin(a-math.Pi/2)
		size := math.Sin(sparklePace*t + phase + a)
		if size <= 0 {
			continue // this star is between twinkles
		}
		drawStar(p, sx, sy, 2.2*size, sparkle)
	}
}

// drawItem draws a generic star for items without a dedicated icon.
func drawItem(p *pen, x, y, t float64) {
	p.ellipse(x, y+1, 4, 1.5, shadow)
	size := 0.75 + 0.25*math.Sin(sparklePace*t)
	drawStar(p, x, y-3, 4*size, sparkle)
}

// drawStar draws a four-point star centred on x, y whose points are r from
// its centre.
func drawStar(p *pen, x, y, r float64, clr color.NRGBA) {
	in := r * 0.3
	p.polygon(clr,
		x, y-r, x+in, y-in,
		x+r, y, x+in, y+in,
		x, y+r, x-in, y+in,
		x-r, y, x-in, y-in,
	)
}

// drawPoofFlowers draws the ring of flowers a defeated enemy poofs into,
// around x, y.
func drawPoofFlowers(p *pen, x, y float64) {
	for i := 0; i < 6; i++ {
		a := math.Pi * float64(i) / 3
		petal := petalWhite
		if i%2 != 0 {
			petal = petalPink
		}
		drawFlower(p, x+9*math.Cos(a), y+7*math.Sin(a), petal)
	}
}

// drawSweatDrop draws a drop of sweat, a waterdrop pointing up, centred on
// x, y.
func drawSweatDrop(p *pen, x, y float64) {
	p.polygon(waterDeep, x-1.4, y, x, y-3, x+1.4, y)
	p.circle(x, y+0.3, 1.5, waterDeep)
	p.circle(x-0.4, y, 0.5, white)
}

// drawGlowBlob draws a glow-blob the Grub spat, filling the box r: a soft
// glowing disc with a halo and a bright heart.
func drawGlowBlob(p *pen, r geom.Rect) {
	c := r.Min.Add(r.Max).Scale(0.5)
	w := (r.Max.X - r.Min.X) / 2
	p.circle(c.X, c.Y, w*1.3, fade(sparkle, 0.25))
	p.circle(c.X, c.Y, w, fade(sparkle, 0.85))
	p.circle(c.X, c.Y, w*0.6, fade(white, 0.7))
	p.circle(c.X-w*0.3, c.Y-w*0.3, w*0.2, white)
}

// bossStarRow lays out the boss's row of total stars at the top of a view
// viewW view pixels wide: equal starSize squares starGap apart, starTop
// below the top edge, centred across the view. The boxes are in view pixels,
// left to right.
func bossStarRow(viewW float64, total int) []geom.Rect {
	if total <= 0 {
		return nil
	}
	width := float64(total)*starSize + float64(total-1)*starGap
	left := (viewW - width) / 2
	row := make([]geom.Rect, total)
	for i := range row {
		x := left + float64(i)*(starSize+starGap)
		row[i] = geom.Rect{
			Min: geom.Vec{X: x, Y: starTop},
			Max: geom.Vec{X: x + starSize, Y: starTop + starSize},
		}
	}
	return row
}

// fillBubble fills a speech bubble with rounded corners of radius r. The
// bubble is w by h, centred on x, with its bottom edge at bottom. Its tail is
// tail long and points down at tailX, kept clear of the corners.
func fillBubble(dst *ebiten.Image, x, bottom, w, h, r, tailX, tail float32, clr color.Color) {
	left, right, top := x-w/2, x+w/2, bottom-h
	tailX = max(left+r+tail, min(tailX, right-r-tail))
	var p vector.Path
	p.MoveTo(left+r, top)
	p.LineTo(right-r, top)
	p.ArcTo(right, top, right, top+r, r)
	p.LineTo(right, bottom-r)
	p.ArcTo(right, bottom, right-r, bottom, r)
	p.LineTo(tailX+tail, bottom)
	p.LineTo(tailX, bottom+tail)
	p.LineTo(tailX-tail, bottom)
	p.LineTo(left+r, bottom)
	p.ArcTo(left, bottom, left, bottom-r, r)
	p.LineTo(left, top+r)
	p.ArcTo(left, top, left+r, top, r)
	p.Close()
	op := &vector.DrawPathOptions{AntiAlias: true}
	op.ColorScale.ScaleWithColor(clr)
	vector.FillPath(dst, &p, nil, op)
}

// fade returns c with its opacity multiplied by a, from 0 to 1.
func fade(c color.NRGBA, a float64) color.NRGBA {
	c.A = uint8(math.Round(float64(c.A) * math.Max(0, math.Min(1, a))))
	return c
}
