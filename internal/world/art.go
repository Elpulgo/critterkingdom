package world

import (
	"image/color"
	"math"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Colours used by the remaining code-drawn effects and map elements.
var (
	waterDeep   = color.NRGBA{0x00, 0x99, 0xdb, 0xff}
	stoneGrey   = color.NRGBA{0x8b, 0x9b, 0xb4, 0xff}
	barkBrown   = color.NRGBA{0x73, 0x3e, 0x39, 0xff}
	flowerHeart = color.NRGBA{0xfe, 0xae, 0x34, 0xff}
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
	// petalSize is the width and height of each petal in the HUD's petal
	// row, petalGap the space between two petals and petalMargin the space
	// above the row and left of it, all in view pixels. Five petals end at
	// 72, left of the boss's star row even in the narrowest view (240).
	petalSize   = 12.0
	petalGap    = 2.0
	petalMargin = 4.0
)

// drawTileArt handles map types that do not yet have exported artwork.
func drawTileArt(p *pen, kind string, x, y, w, h float64) {
	switch kind {
	case "roof":
		drawRoof(p, x, y, w, h)
	case "door":
		drawDoor(p, x, y, w, h)
	default:
		p.rect(x, y, w, h, missingTile)
	}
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
	// stickFrom and stickTo are where the stick starts and ends along its direction.
	stickFrom = 3
	stickTo   = 12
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

// petalRow lays out the HUD's row of maxPetals petals at the top-left of the
// view: equal petalSize squares petalGap apart, petalMargin from the top and
// left edges. The boxes are in view pixels, left to right.
func petalRow(maxPetals int) []geom.Rect {
	if maxPetals <= 0 {
		return nil
	}
	row := make([]geom.Rect, maxPetals)
	for i := range row {
		x := petalMargin + float64(i)*(petalSize+petalGap)
		row[i] = geom.Rect{
			Min: geom.Vec{X: x, Y: petalMargin},
			Max: geom.Vec{X: x + petalSize, Y: petalMargin + petalSize},
		}
	}
	return row
}

// fade returns c with its opacity multiplied by a, from 0 to 1.
func fade(c color.NRGBA, a float64) color.NRGBA {
	c.A = uint8(math.Round(float64(c.A) * math.Max(0, math.Min(1, a))))
	return c
}
