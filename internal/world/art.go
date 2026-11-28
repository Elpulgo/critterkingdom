package world

import (
	"hash/fnv"
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Placeholder art drawn in code with smooth shapes, in colours from the
// Endesga 32 palette. Sprites made from vector drawings replace it later.
var (
	grass       = color.NRGBA{0x63, 0xc7, 0x4d, 0xff}
	grassDark   = color.NRGBA{0x3e, 0x89, 0x48, 0xff}
	dirtPath    = color.NRGBA{0xd7, 0x76, 0x43, 0xff}
	waterBlue   = color.NRGBA{0x2c, 0xe8, 0xf5, 0xff}
	waterDeep   = color.NRGBA{0x00, 0x99, 0xdb, 0xff}
	stoneGrey   = color.NRGBA{0x8b, 0x9b, 0xb4, 0xff}
	stoneLight  = color.NRGBA{0xc0, 0xcb, 0xdc, 0xff}
	barkBrown   = color.NRGBA{0x73, 0x3e, 0x39, 0xff}
	flowerHeart = color.NRGBA{0xfe, 0xae, 0x34, 0xff}
	petalWhite  = color.NRGBA{0xff, 0xff, 0xff, 0xff}
	petalPink   = color.NRGBA{0xf6, 0x75, 0x7a, 0xff}
	fur         = color.NRGBA{0xf7, 0x76, 0x22, 0xff}
	cream       = color.NRGBA{0xea, 0xd4, 0xaa, 0xff}
	ink         = color.NRGBA{0x18, 0x14, 0x25, 0xff}
	cocoa       = color.NRGBA{0x3e, 0x27, 0x31, 0xff}
	shadow      = color.NRGBA{0x00, 0x00, 0x00, 0x3c}
	white       = color.NRGBA{0xff, 0xff, 0xff, 0xff}
	plum        = color.NRGBA{0x68, 0x38, 0x6c, 0xff}
	orchid      = color.NRGBA{0xb5, 0x50, 0x88, 0xff}
	pineGreen   = color.NRGBA{0x26, 0x5c, 0x42, 0xff}
	poppyRed    = color.NRGBA{0xe4, 0x3b, 0x44, 0xff}
	berryRed    = color.NRGBA{0xa2, 0x26, 0x33, 0xff}
	taupe       = color.NRGBA{0xc2, 0x85, 0x69, 0xff}
	slateBlue   = color.NRGBA{0x5a, 0x69, 0x88, 0xff}
	midnight    = color.NRGBA{0x26, 0x2b, 0x44, 0xff}
	duskIndigo  = color.NRGBA{0x3a, 0x44, 0x66, 0xff}
	woodBrown   = color.NRGBA{0xb8, 0x6f, 0x50, 0xff}
	lightTan    = color.NRGBA{0xe4, 0xa6, 0x72, 0xff}
	sunnyYellow = color.NRGBA{0xfe, 0xe7, 0x61, 0xff}
	debugColor  = color.NRGBA{0xfe, 0xe7, 0x61, 0xff}
	missingTile = color.NRGBA{0xff, 0x00, 0xff, 0xff}
	zoneDebug   = color.NRGBA{0xff, 0x00, 0x44, 0xff}
	sparkle     = color.NRGBA{0xfe, 0xe7, 0x61, 0xff}
	// nightTint is the art bible's night tint, deep water blue at 40%
	// opacity, laid over the world at night.
	nightTint = color.NRGBA{0x12, 0x4e, 0x89, 0x66}
)

// wildBodies are the body colours of placeholder wild critters, one picked
// per species. Greens and light blues are left out, so a critter stands out
// on grass and by water.
var wildBodies = []color.NRGBA{
	{0xbe, 0x4a, 0x2f, 0xff},
	{0xfe, 0xae, 0x34, 0xff},
	{0xb5, 0x50, 0x88, 0xff},
	{0x12, 0x4e, 0x89, 0xff},
	{0xe8, 0xb7, 0x96, 0xff},
	{0x68, 0x38, 0x6c, 0xff},
	{0xc0, 0xcb, 0xdc, 0xff},
	{0xe4, 0x3b, 0x44, 0xff},
}

// villagerCoats are the coat colours of placeholder villagers, picked by the
// villager's place among the map's villagers so neighbours look different.
var villagerCoats = []color.NRGBA{
	{0x5a, 0x69, 0x88, 0xff}, // slate blue
	{0xb8, 0x6f, 0x50, 0xff}, // clay
	{0x68, 0x38, 0x6c, 0xff}, // plum
	{0x26, 0x5c, 0x42, 0xff}, // pine
}

const (
	// critterHeight is how far the tips of the critter's ears are above its
	// feet, in world pixels.
	critterHeight = 17
	// villagerHeight is how far the tips of a villager's ears are above its
	// feet, in world pixels.
	villagerHeight = 20
	// eyeRadius is how wide each of the critter's eyes is from its middle
	// to its side, in world pixels.
	eyeRadius = 0.6
	// reach is how far a prop shape can extend beyond its object rectangle, in
	// world pixels. Props further than this outside the view are not drawn.
	reach = 6
	// wildRadius is the radius of a placeholder wild critter's body, about
	// half the size of the player's.
	wildRadius = 4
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

// drawTileArt draws the art for a tile or prop of the given type filling the
// w by h rectangle at world position x, y. col and row pick between variants
// of the same type, such as the petal colour of a flower. An unknown type is
// a magenta square, so a missing drawing stands out.
func drawTileArt(p *pen, kind string, x, y, w, h float64, col, row int) {
	cx, cy := x+w/2, y+h/2
	switch kind {
	case "grass":
		p.rect(x, y, w, h, grass)
	case "path":
		p.rect(x, y, w, h, dirtPath)
		p.ellipse(cx-3, cy-2, 2.2, 1.2, cream)
		p.ellipse(cx+3, cy+3, 1.8, 1.0, cream)
	case "water_1":
		p.rect(x, y, w, h, waterDeep)
		p.ellipse(cx-2, cy-3, 3.5, 1.1, waterBlue)
		p.ellipse(cx+2, cy+3, 2.5, 0.9, waterBlue)
	case "water_2":
		p.rect(x, y, w, h, waterDeep)
		p.ellipse(cx, cy-1, 4.0, 1.2, waterBlue)
		p.ellipse(cx-1, cy+4, 2.2, 0.8, waterBlue)
	case "water_3":
		p.rect(x, y, w, h, waterDeep)
		p.ellipse(cx+2, cy-2, 3.2, 1.0, waterBlue)
		p.ellipse(cx-2, cy+2, 3.8, 1.1, waterBlue)
	case "tuft":
		drawTuft(p, cx, cy+2)
	case "flower":
		petal := petalWhite
		if (col+row)%2 != 0 {
			petal = petalPink
		}
		drawFlower(p, cx, cy, petal)
	case "bush":
		drawBush(p, cx, cy)
	case "rock":
		drawRock(p, cx, cy)
	case "tree":
		drawTree(p, cx, cy)
	case "tree_top":
		drawTreeTop(p, cx, cy)
	case "floor":
		drawFloor(p, x, y, w, h)
	case "wall":
		drawWall(p, x, y, w, h, row)
	case "roof":
		drawRoof(p, x, y, w, h)
	case "door":
		drawDoor(p, x, y, w, h)
	case "bed":
		drawBed(p, x, y, w, h)
	case "table":
		drawTable(p, x, y, w, h)
	case "shelf":
		drawShelf(p, x, y, w, h)
	case "rug":
		drawRug(p, x, y, w, h)
	case "room_door_open":
		drawRoomDoor(p, x, y, w, h, false)
	case "room_door_locked":
		drawRoomDoor(p, x, y, w, h, true)
	case "sunflower_checkpoint":
		drawSunflower(p, x, y, w, h)
	default:
		p.rect(x, y, w, h, missingTile)
	}
}

// drawTuft draws three pointed blades of grass standing on y.
func drawTuft(p *pen, x, y float64) {
	p.polygon(grassDark, x-2.6, y, x-1.4, y, x-2.4, y-2.4)
	p.polygon(grassDark, x-0.6, y, x+0.6, y, x, y-3.4)
	p.polygon(grassDark, x+1.4, y, x+2.6, y, x+2.4, y-2.4)
}

// drawFlower draws four round petals around a heart.
func drawFlower(p *pen, x, y float64, petal color.NRGBA) {
	p.circle(x-0.9, y, 0.7, petal)
	p.circle(x+0.9, y, 0.7, petal)
	p.circle(x, y-0.9, 0.7, petal)
	p.circle(x, y+0.9, 0.7, petal)
	p.circle(x, y, 0.6, flowerHeart)
}

// drawBush draws a round bush centred on x, y.
func drawBush(p *pen, x, y float64) {
	p.circle(x, y, 6, grassDark)
	p.ellipse(x-2, y-2.5, 1.6, 0.9, grass)
}

// drawRock draws a grey boulder on its shadow, centred on x, y.
func drawRock(p *pen, x, y float64) {
	p.ellipse(x, y+2, 6, 2.5, shadow)
	p.ellipse(x, y, 5.5, 4.2, stoneGrey)
	p.ellipse(x-1.5, y-1.5, 2.5, 1.4, stoneLight)
}

// drawTree draws a tree trunk with the bottom of its crown, centred on x, y.
// The rest of the crown is a tree_top tile in the above layer.
func drawTree(p *pen, x, y float64) {
	p.ellipse(x, y+4, 6, 2.5, shadow)
	p.rect(x-2.5, y-4, 5, 8, barkBrown)
	p.circle(x, y-4, 5.5, grassDark)
}

// drawTreeTop draws the part of a tree crown the critter walks behind.
func drawTreeTop(p *pen, x, y float64) {
	p.circle(x, y+2, 7.5, grassDark)
	p.circle(x-2, y-1, 5, grass)
}

// drawFloor draws wooden floorboards: a cream floor with three planks
// running across the tile.
func drawFloor(p *pen, x, y, w, h float64) {
	p.rect(x, y, w, h, cream)
	seam := fade(barkBrown, 0.35)
	for i := 1; i < 3; i++ {
		p.rect(x, y+h*float64(i)/3-0.25, w, 0.5, seam)
	}
	// One butt joint per plank, staggered so the boards do not line up.
	p.rect(x+w*0.3, y, 0.5, h/3, seam)
	p.rect(x+w*0.75, y+h/3, 0.5, h/3, seam)
	p.rect(x+w*0.15, y+h*2/3, 0.5, h/3, seam)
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

// drawBed draws a wooden bed seen from above, filling the w by h rectangle at
// x, y with its headboard at the top: a pillow, a white sheet and a pink
// blanket folded back over the lower part.
func drawBed(p *pen, x, y, w, h float64) {
	cx := x + w/2
	p.ellipse(cx, y+h, w/2, 1.5, shadow)
	p.rect(x+1, y+2, w-2, h-3, barkBrown)
	p.rect(x, y, w, 4, cocoa)
	p.rect(x+2, y+4, w-4, h-7, white)
	p.ellipse(cx, y+7, w/2-3.5, 2, cream)
	blanket := y + h*0.45
	p.rect(x+2, blanket, w-4, y+h-3-blanket, petalPink)
	p.rect(x+2, blanket, w-4, 1.2, fade(white, 0.6))
}

// drawTable draws a wooden table with a flower on it, its legs standing on
// the bottom of the w by h rectangle at x, y.
func drawTable(p *pen, x, y, w, h float64) {
	p.ellipse(x+w/2, y+h-1, w/2-1, 2, shadow)
	p.rect(x+2.5, y+h/2, 1.5, h/2-1, cocoa)
	p.rect(x+w-4, y+h/2, 1.5, h/2-1, cocoa)
	p.rect(x+1, y+1, w-2, h/2, barkBrown)
	p.rect(x+1, y+h/2, w-2, 1.2, cocoa)
	drawFlower(p, x+w*0.7, y+h/4+0.5, petalPink)
}

// shelfBooks are the colours of the books on a shelf, left to right.
var shelfBooks = []color.NRGBA{poppyRed, plum, pineGreen, flowerHeart, stoneGrey}

// drawShelf draws a bookshelf standing against the wall, its foot on the
// bottom of the w by h rectangle at x, y and its top rising reach world
// pixels above the rectangle: books on the upper shelf and jars on the
// lower one.
func drawShelf(p *pen, x, y, w, h float64) {
	top, bottom := y-reach, y+h-1
	mid := (top + bottom) / 2
	p.ellipse(x+w/2, bottom, w/2-1, 1.5, shadow)
	p.rect(x+1, top, w-2, bottom-top, barkBrown)
	p.rect(x+2.5, top+1.5, w-5, mid-top-2.25, cocoa)
	p.rect(x+2.5, mid+0.75, w-5, bottom-mid-2.25, cocoa)
	for i, clr := range shelfBooks {
		bh := 4.5 + float64(i%2)
		p.rect(x+3.5+float64(i)*2, mid-0.75-bh, 1.6, bh, clr)
	}
	for _, jx := range []float64{x + 5, x + w/2, x + w - 5} {
		p.circle(jx, bottom-3.5, 1.8, stoneLight)
		p.rect(jx-1.2, bottom-6, 2.4, 1, cream)
	}
}

// drawRug draws an oval rug with a striped border lying flat in the w by h
// rectangle at x, y.
func drawRug(p *pen, x, y, w, h float64) {
	cx, cy := x+w/2, y+h/2
	for i, clr := range []color.NRGBA{berryRed, petalPink, berryRed, petalPink} {
		inset := 1 + 2*float64(i)
		p.ellipse(cx, cy, w/2-inset, h/2-inset, clr)
	}
	drawFlower(p, cx, cy, white)
}

// drawRoomDoor draws a stone archway in a room's wall filling the w by h
// rectangle at x, y: standing open onto a dark doorway, or, when locked, shut
// by a wooden door with a padlock on it. A door is part of a wall, so it has
// no ground shadow.
func drawRoomDoor(p *pen, x, y, w, h float64, locked bool) {
	// u and v are a sixteenth of the width and height, a world pixel on a
	// 16 by 16 door.
	u, v := w/16, h/16
	cx := x + w/2
	ru := math.Min(u, v) // radius unit, so the arch stays round

	// The stone arch: a slate outline, grey stones, a pale highlight on the
	// upper left and a slate shade on the right.
	drawArch(p, cx, y+7*v, 6.75*ru, y+15*v, slateBlue)
	drawArch(p, cx, y+7*v, 6.25*ru, y+14.5*v, stoneGrey)
	p.rect(x+13*u, y+7*v, 1.25*u, 7.5*v, slateBlue)
	p.ellipse(x+4.5*u, y+4.5*v, 1.1*ru, 1.6*ru, stoneLight)
	p.rect(x+1.75*u, y+10.25*v, 2.5*u, 0.75*v, slateBlue)
	p.rect(x+11.75*u, y+10.25*v, 2.5*u, 0.75*v, slateBlue)

	// The doorway inside the arch.
	top, bottom := y+7.5*v, y+14.5*v
	if !locked {
		drawArch(p, cx, top, 4.25*ru, bottom+0.5*v, slateBlue)
		drawArch(p, cx, top, 3.75*ru, bottom, midnight)
		p.rect(x+4.25*u, y+12.25*v, 7.5*u, bottom-(y+12.25*v), duskIndigo)
		return
	}
	drawArch(p, cx, top, 4.25*ru, bottom+0.5*v, barkBrown)
	drawArch(p, cx, top, 3.75*ru, bottom, woodBrown)
	p.rect(x+4.25*u, top, 1.5*u, bottom-top, lightTan)
	p.rect(x+10.25*u, top, 1.5*u, bottom-top, barkBrown)
	p.rect(x+6.375*u, y+4.25*v, 0.75*u, 9.75*v, barkBrown)
	p.rect(x+8.875*u, y+4.25*v, 0.75*u, 9.75*v, barkBrown)

	// The padlock: a shackle over a marigold body with a keyhole.
	p.circle(cx, y+8.5*v, 1.5*ru, dirtPath)
	p.circle(cx, y+8.5*v, 0.75*ru, woodBrown)
	p.rect(x+5.5*u, y+8.75*v, 5*u, 4.25*v, dirtPath)
	p.rect(x+6*u, y+9.25*v, 4*u, 3.25*v, flowerHeart)
	p.circle(cx, y+10.5*v, 0.5*ru, cocoa)
	p.rect(cx-0.25*u, y+10.5*v, 0.5*u, 1.25*v, cocoa)
}

// drawArch draws an arch centred on x: a half circle of radius r on the
// spring line springY and straight sides from there down to bottom.
func drawArch(p *pen, x, springY, r, bottom float64, clr color.NRGBA) {
	p.circle(x, springY, r, clr)
	p.rect(x-r, springY, 2*r, bottom-springY, clr)
}

// sunflowerPetals is how many petals ring a sunflower's heart.
const sunflowerPetals = 12

// drawSunflower draws a tall sunflower marking a checkpoint, filling the w by
// h rectangle at x, y with the foot of its stem on the bottom edge: a green
// stem with two leaves, a ring of yellow petals and a brown seed heart.
func drawSunflower(p *pen, x, y, w, h float64) {
	// u and v are a sixteenth of the width and a thirty-second of the
	// height, a world pixel on a 16 by 32 sunflower.
	u, v := w/16, h/32
	ru := math.Min(u, v) // radius unit, so the flower stays round
	cx := x + w/2
	p.ellipse(x+8.5*u, y+30*v, 3.75*u, 1*v, fade(ink, 0.22))

	// The stem, a pine green edge round a leaf green middle, and its leaves.
	p.rect(cx-1.5*u, y+12.5*v, 3*u, 17*v, pineGreen)
	p.rect(cx-0.5*u, y+12.5*v, 1*u, 17*v, grassDark)
	drawTiltedEllipse(p, x+4.75*u, y+21.25*v, 3.5*ru, 1.9*ru, math.Pi/6, pineGreen)
	drawTiltedEllipse(p, x+4.75*u, y+21.25*v, 3*ru, 1.4*ru, math.Pi/6, grassDark)
	drawTiltedEllipse(p, x+11*u, y+25*v, 3.5*ru, 1.9*ru, -math.Pi/6, pineGreen)
	drawTiltedEllipse(p, x+11*u, y+25*v, 3*ru, 1.4*ru, -math.Pi/6, grassDark)

	// The petals round the heart, long side out, each a marigold outline
	// round sunny yellow; all outlines go first so they do not cover the
	// neighbouring petals.
	hx, hy := cx, y+9.5*v
	for _, petal := range []struct {
		grow float64
		clr  color.NRGBA
	}{{0.5, flowerHeart}, {0, sunnyYellow}} {
		for i := range sunflowerPetals {
			a := 2 * math.Pi * float64(i) / sunflowerPetals
			px := hx + 4.25*ru*math.Sin(a)
			py := hy - 4.25*ru*math.Cos(a)
			drawTiltedEllipse(p, px, py, (2.5+petal.grow)*ru, (1.6+petal.grow)*ru, a-math.Pi/2, petal.clr)
		}
	}

	// The heart: a cocoa rim, bark brown seeds with wood brown dots and a
	// highlight on its upper left.
	p.circle(hx, hy, 3.75*ru, cocoa)
	p.circle(hx, hy, 3.25*ru, barkBrown)
	drawTiltedEllipse(p, hx-1.25*ru, hy-1.25*ru, 1.5*ru, 0.9*ru, -math.Pi*35/180, woodBrown)
	for _, d := range [][2]float64{{1, -0.75}, {-0.25, 1}, {1.75, 1.25}, {-2, 0.75}, {0.25, 2.5}} {
		p.circle(hx+d[0]*ru, hy+d[1]*ru, 0.5*ru, woodBrown)
	}
}

// drawTiltedEllipse draws an ellipse centred on x, y with radius rx along its
// own axis, turned by angle radians clockwise from the x axis, and ry across
// it.
func drawTiltedEllipse(p *pen, x, y, rx, ry, angle float64, clr color.NRGBA) {
	const steps = 16
	sin, cos := math.Sincos(angle)
	xy := make([]float64, 0, 2*steps)
	for i := range steps {
		t := 2 * math.Pi * float64(i) / steps
		ex, ey := rx*math.Cos(t), ry*math.Sin(t)
		xy = append(xy, x+ex*cos-ey*sin, y+ex*sin+ey*cos)
	}
	p.polygon(clr, xy...)
}

// drawCritter draws the placeholder critter from its posed parts, in their
// drawing order, with its feet at the world point feet. Each part is a shape drawn in code, picked by the
// part's name, filling the part's box; the exported part drawings replace
// these shapes later.
func drawCritter(p *pen, feet geom.Vec, poses []anim.PartPose) {
	p.ellipse(feet.X, feet.Y, 5, 2, shadow)
	for _, pp := range poses {
		drawPart(p, feet, pp)
	}
}

// drawPart draws the placeholder shape of one posed part, its feet drawn at
// the world point origin: ears are fur triangles standing on the bottom of
// their box, eyes are dark ovals, the muzzle is a cream oval, feet and the
// nose are cocoa ovals, and the body, head, tail and any part without a shape
// of its own are fur ovals. Every colour is blended toward white by the
// part's Flash.
func drawPart(p *pen, origin geom.Vec, pp anim.PartPose) {
	fur, cream, ink, cocoa := whiten(fur, pp.Flash), whiten(cream, pp.Flash), whiten(ink, pp.Flash), whiten(cocoa, pp.Flash)
	b := pp.Box
	c := b.Min.Add(b.Max).Scale(0.5)
	w, h := b.Max.X-b.Min.X, b.Max.Y-b.Min.Y
	switch pp.Name {
	case "ear_left", "ear_right":
		p.posedPolygon(origin, pp, fur, b.Min.X, b.Max.Y, b.Max.X, b.Max.Y, c.X, b.Min.Y)
		p.posedPolygon(origin, pp, cream, b.Min.X+0.3*w, b.Max.Y, b.Max.X-0.3*w, b.Max.Y, c.X, b.Min.Y+0.4*h)
	case "eyes":
		// A box wide enough holds a pair of eyes at its ends, as seen from
		// the front; a narrow one holds the single eye of the side view.
		rx := math.Min(eyeRadius, w/2)
		if w > 4*rx {
			p.posedEllipse(origin, pp, b.Min.X+rx, c.Y, rx, h/2, ink)
			p.posedEllipse(origin, pp, b.Max.X-rx, c.Y, rx, h/2, ink)
		} else {
			p.posedEllipse(origin, pp, c.X, c.Y, rx, h/2, ink)
		}
	case "muzzle":
		p.posedEllipse(origin, pp, c.X, c.Y, w/2, h/2, cream)
	case "foot_left", "foot_right", "nose":
		p.posedEllipse(origin, pp, c.X, c.Y, w/2, h/2, cocoa)
	default:
		p.posedEllipse(origin, pp, c.X, c.Y, w/2, h/2, fur)
	}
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

// speciesColor returns the body colour of a placeholder critter of the
// species with the given id. The same id always gets the same colour.
func speciesColor(id string) color.NRGBA {
	h := fnv.New32a()
	h.Write([]byte(id))
	return wildBodies[h.Sum32()%uint32(len(wildBodies))]
}

// drawWildCritter draws a placeholder wild critter, a round blob in the body
// colour, with its feet at the world point x, y and its body lifted lift world
// pixels off the ground. Its eyes show which way it faces.
func drawWildCritter(p *pen, x, y, lift float64, facing entity.Facing, body color.NRGBA) {
	// The shadow stays on the ground while the critter hops.
	p.ellipse(x, y, 3.5, 1.4, shadow)

	by := y - wildRadius - lift // centre of the body
	p.ellipse(x, by, wildRadius+0.5, wildRadius, body)
	p.ellipse(x-1.2, by-1.8, 1.4, 0.8, fade(white, 0.4))

	switch facing {
	case entity.FacingUp:
		// Seen from behind: no face, just a little tail.
		p.circle(x, by+2.5, 1, fade(white, 0.6))
	case entity.FacingLeft:
		p.ellipse(x-2.6, by-0.3, 0.5, 0.9, ink)
	case entity.FacingRight:
		p.ellipse(x+2.6, by-0.3, 0.5, 0.9, ink)
	default:
		p.ellipse(x-1.5, by-0.3, 0.5, 0.9, ink)
		p.ellipse(x+1.5, by-0.3, 0.5, 0.9, ink)
	}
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

// drawItem draws an item lying on the map at the world point x, y: a bunch
// of berries for "berry", a hat for "grandmas_hat" and a twinkling star for
// any other item id. t, in seconds, drives the twinkle.
func drawItem(p *pen, x, y float64, itemID string, t float64) {
	p.ellipse(x, y+1, 4, 1.5, shadow)
	switch itemID {
	case "berry":
		// Three berries in a heap, a shine on each and a leaf on top.
		p.circle(x-2, y-1.5, 2, berryRed)
		p.circle(x+2, y-1.5, 2, berryRed)
		p.circle(x, y-4.5, 2, berryRed)
		for _, b := range [][2]float64{{-2, -1.5}, {2, -1.5}, {0, -4.5}} {
			p.circle(x+b[0]-0.7, y+b[1]-0.7, 0.5, fade(white, 0.8))
		}
		p.ellipse(x+1.5, y-7, 1.6, 0.8, grassDark)
	case "grandmas_hat":
		// A wide brim, a round crown with a band and a flower on the band.
		p.ellipse(x, y-1, 6, 2, plum)
		p.ellipse(x, y-3.5, 3.5, 3.5, plum)
		p.rect(x-3.5, y-3, 7, 1.2, orchid)
		p.circle(x+2.2, y-2.4, 1.2, petalPink)
		p.circle(x+2.2, y-2.4, 0.5, flowerHeart)
	default:
		// The star grows and shrinks between half and full size.
		size := 0.75 + 0.25*math.Sin(sparklePace*t)
		drawStar(p, x, y-3, 4*size, sparkle)
	}
}

// drawNotice draws the "!" over a wild critter that has noticed the player,
// with the top of the mark at the world point x, top. It is a placeholder for
// the shared exclamation emote of the art bible.
func drawNotice(p *pen, x, top float64) {
	// An ink outline first, then the white mark on it, so the "!" reads on
	// grass, water and sand alike.
	drawExclaim(p, x, top, 0.5, ink)
	drawExclaim(p, x, top, 0, white)
}

// drawExclaim draws a "!" 7 world pixels tall with its top at x, top, every
// edge pushed out by grow.
func drawExclaim(p *pen, x, top, grow float64, clr color.NRGBA) {
	// A bar that narrows towards its foot, then a dot below it.
	p.polygon(clr,
		x-0.9-grow, top-grow, x+0.9+grow, top-grow,
		x+0.5+grow, top+4.6+grow, x-0.5-grow, top+4.6+grow,
	)
	p.circle(x, top+6.1, 0.85+grow, clr)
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

// drawVillager draws a placeholder villager, a round animal in a coat, with
// its feet at the world point x, y. index picks the coat colour.
func drawVillager(p *pen, x, y float64, facing entity.Facing, index int) {
	coat := villagerCoats[index%len(villagerCoats)]
	p.ellipse(x, y, 5, 2, shadow)

	// A coat for a body and a round head with two round ears on top.
	p.ellipse(x, y-5, 5, 5, coat)
	hy := y - 13 // centre of the head
	p.circle(x-3.5, hy-4.5, 1.8, stoneGrey)
	p.circle(x+3.5, hy-4.5, 1.8, stoneGrey)
	p.circle(x, hy, 5, stoneGrey)

	switch facing {
	case entity.FacingUp:
		// The back of the head, and the bow of the coat's belt.
		p.circle(x, y-5, 1.5, cream)
	case entity.FacingLeft:
		p.ellipse(x-2, hy+1, 2.6, 2.4, cream)
		p.ellipse(x-2.5, hy-0.5, 0.6, 1.05, ink)
		p.circle(x-4.6, hy+1.2, 0.7, cocoa)
	case entity.FacingRight:
		p.ellipse(x+2, hy+1, 2.6, 2.4, cream)
		p.ellipse(x+2.5, hy-0.5, 0.6, 1.05, ink)
		p.circle(x+4.6, hy+1.2, 0.7, cocoa)
	default:
		p.ellipse(x, hy+1, 3.2, 2.6, cream)
		p.ellipse(x-1.8, hy-0.5, 0.6, 1.05, ink)
		p.ellipse(x+1.8, hy-0.5, 0.6, 1.05, ink)
		p.ellipse(x, hy+1.2, 1.1, 0.6, cocoa)
		p.rect(x-0.5, y-8, 1, 6, fade(cream, 0.6))
	}
}

// drawEnemy draws the placeholder art of e, with its feet at e.Pos: a grumpy
// face while it fights, its telegraph (the slime squashes, the beast shakes,
// the mushroom puffs up), a smiling face among flowers once defeated, and a
// sleep mark above it while it sleeps. elapsed is the scene's game time in seconds, which drives the shake. An
// enemy without a drawing is a magenta square, so it stands out.
func drawEnemy(p *pen, e *entity.Enemy, elapsed float64) {
	x, y := e.Pos.X, e.Pos.Y
	phase := e.Phase()
	happy := e.Defeated()
	p.ellipse(x, y, 6, 2, shadow)
	switch e.Def().ID {
	case "sulky_slime":
		drawSlime(p, x, y, phase, happy)
	case "thistle_beast":
		if phase == combat.Telegraph {
			x += shakeWidth * math.Sin(2*math.Pi*shakeRate*elapsed)
		}
		drawThistleBeast(p, x, y, happy)
	case "grumpy_mushroom":
		drawMushroom(p, x, y, phase == combat.Telegraph, happy)
	default:
		p.rect(x-combat.EnemySize/2, y-combat.EnemySize, combat.EnemySize, combat.EnemySize, missingTile)
		return
	}
	if happy {
		drawPoofFlowers(p, x, y-combat.EnemySize/2)
	}
	if e.Asleep() {
		drawSleepMark(p, x+5, y-combat.EnemySize-1)
	}
}

// drawSleepMark draws the placeholder sleep mark, a big and a small "z"
// rising to the upper right of x, y, the bottom left corner of the big one.
func drawSleepMark(p *pen, x, y float64) {
	drawZ(p, x, y, 4, ink)
	drawZ(p, x+4.5, y-4.5, 2.5, ink)
}

// drawZ draws a "z" of size s with its bottom left corner at x, y.
func drawZ(p *pen, x, y, s float64, clr color.NRGBA) {
	const thick = 0.7
	p.rect(x, y-s, s, thick, clr)
	p.rect(x, y-thick, s, thick, clr)
	p.polygon(clr, x+s-thick, y-s+thick, x+s, y-s+thick, x+thick, y-thick, x, y-thick)
}

// drawSlime draws the Sulky Slime, an orchid blob: wide and flat while it
// squashes for its hop, lifted off the ground while it hops.
func drawSlime(p *pen, x, y float64, phase combat.Phase, happy bool) {
	rx, ry, lift := 6.5, 5.5, 0.0
	switch phase {
	case combat.Telegraph:
		rx, ry = 7.5, 4.0
	case combat.Attack:
		rx, ry, lift = 5.8, 6.2, 3
	}
	cy := y - ry - lift
	p.ellipse(x, cy, rx+1, ry+1, plum)
	p.ellipse(x, cy, rx, ry, orchid)
	p.ellipse(x-rx*0.45, cy-ry*0.45, rx*0.3, ry*0.2, petalPink)
	drawFace(p, x, cy+ry*0.15, happy)
}

// drawThistleBeast draws the Thistle Beast, a round leafy body with a crown of
// orchid thistle spikes, soft and rounded rather than sharp.
func drawThistleBeast(p *pen, x, y float64, happy bool) {
	cy := y - 6
	for i := -2; i <= 2; i++ {
		tx := x + float64(i)*2.4
		ty := cy - 6 + math.Abs(float64(i))*0.8
		p.circle(tx, ty, 2.0, plum)
		p.circle(tx, ty, 1.4, orchid)
	}
	p.ellipse(x, cy, 7.5, 6.5, pineGreen)
	p.ellipse(x, cy, 6.5, 5.5, grassDark)
	p.ellipse(x-3, cy-3, 1.8, 1.0, grass)
	drawFace(p, x, cy+0.5, happy)
}

// drawMushroom draws the Grumpy Mushroom, a red spotted cap on a cream stem
// with its face on the stem. puffed swells the cap while it gathers spores.
func drawMushroom(p *pen, x, y float64, puffed, happy bool) {
	k := 1.0
	if puffed {
		k = 1.25
	}
	p.rect(x-4.5, y-7, 9, 7, taupe)
	p.rect(x-3.8, y-7, 7.6, 6.3, cream)
	capY := y - 9
	p.ellipse(x, capY, 8*k+1, 4.5*k+1, berryRed)
	p.ellipse(x, capY, 8*k, 4.5*k, poppyRed)
	p.circle(x-3.5*k, capY-1*k, 1.2*k, white)
	p.circle(x+2.5*k, capY-2*k, 1.0*k, white)
	p.circle(x+4.5*k, capY+0.8*k, 0.8*k, white)
	drawFace(p, x, y-3.5, happy)
}

// drawFace draws a small face centred on x, y: big dark eyes with a white
// highlight, and either a grumpy look (eyebrows tilted inward and a little
// pout) or a happy smile.
func drawFace(p *pen, x, y float64, happy bool) {
	for _, side := range []float64{-1, 1} {
		ex := x + side*2.2
		p.ellipse(ex, y-1, 0.9, 1.2, ink)
		p.circle(ex-0.3, y-1.5, 0.35, white)
		if !happy {
			// The inner end of each eyebrow sits lower: grumpy, not angry.
			inner, outer := x+side*1.0, x+side*3.4
			p.polygon(cocoa, outer, y-3.4, inner, y-2.6, inner, y-2.0, outer, y-2.8)
		}
	}
	if happy {
		drawArc(p, x, y+0.6, 1.6, true, cocoa)
	} else {
		drawArc(p, x, y+2.0, 1.0, false, cocoa)
	}
}

// drawArc draws a half-world-pixel-thick half ring of radius r around x, y:
// the lower half, a smile, when smile is true, else the upper half, a pout.
func drawArc(p *pen, x, y, r float64, smile bool, clr color.NRGBA) {
	const (
		steps = 8
		thick = 0.5
	)
	dir := 1.0
	if !smile {
		dir = -1
	}
	xy := make([]float64, 0, 4*(steps+1))
	for i := 0; i <= steps; i++ {
		a := math.Pi * float64(i) / steps
		xy = append(xy, x+r*math.Cos(a), y+dir*r*math.Sin(a))
	}
	for i := steps; i >= 0; i-- {
		a := math.Pi * float64(i) / steps
		xy = append(xy, x+(r-thick)*math.Cos(a), y+dir*(r-thick)*math.Sin(a))
	}
	p.polygon(clr, xy...)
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

// drawSpore draws a puffed spore filling the box r: a big soft cloud.
func drawSpore(p *pen, r geom.Rect) {
	c := r.Min.Add(r.Max).Scale(0.5)
	w := (r.Max.X - r.Min.X) / 2
	soft := fade(stoneLight, 0.85)
	p.circle(c.X-w*0.4, c.Y+w*0.15, w*0.6, soft)
	p.circle(c.X+w*0.4, c.Y+w*0.15, w*0.6, soft)
	p.circle(c.X, c.Y-w*0.2, w*0.7, soft)
	p.circle(c.X-w*0.15, c.Y-w*0.35, w*0.35, fade(white, 0.9))
}

// drawGrub draws the placeholder art of the Grumbling Grub g, with its feet
// at g.Pos: a fat cream grub with glowing spots and a grumpy face while it
// fights, shaking while it winds up its roll, curled into a ball while it
// rolls, with puffed cheeks while it winds up its spit and an open mouth
// while it spits, slumped with a sweat drop and a sleep mark while it sulks,
// and smiling once hungry or a friend, a friend among flowers. elapsed is
// the scene's game time in seconds, which drives the shake.
func drawGrub(p *pen, g *entity.Grub, elapsed float64) {
	x, y := g.Pos.X, g.Pos.Y
	happy := g.Hungry() || g.Friend()
	stage := g.Stage()
	if happy {
		stage = combat.GrubIdle
	}
	p.ellipse(x, y, 14, 3, shadow)

	rx, ry := 15.0, 11.0
	switch stage {
	case combat.GrubRollWindUp:
		x += grubShakeWidth * math.Sin(2*math.Pi*shakeRate*elapsed)
	case combat.GrubRoll:
		rx, ry = 12, 12
	case combat.GrubSulk:
		rx, ry = 16, 8
	}
	cy := y - ry
	p.ellipse(x, cy, rx+1, ry+1, taupe)
	p.ellipse(x, cy, rx, ry, cream)
	// Segment bands across the body, and glowing spots along its back.
	for _, k := range []float64{-0.55, 0.55} {
		p.ellipse(x+k*rx, cy, 0.7, ry*0.85, fade(taupe, 0.7))
	}
	for _, k := range []float64{-0.6, 0, 0.6} {
		p.circle(x+k*rx, cy-ry*0.6, 1.6, sparkle)
	}
	if stage != combat.GrubRoll {
		// Two little feelers on top, drooping while it sulks.
		lean := 2.5
		if stage == combat.GrubSulk {
			lean = 4
		}
		for _, side := range []float64{-1, 1} {
			tx, ty := x+side*(3+lean), cy-ry-3+lean*0.5
			p.polygon(taupe, x+side*2.5, cy-ry+1, x+side*3.5, cy-ry+1, tx+side*0.5, ty, tx-side*0.5, ty)
			p.circle(tx, ty, 1.3, sparkle)
		}
	}

	fy := cy + ry*0.2 // centre of the face
	switch stage {
	case combat.GrubSpitWindUp:
		p.circle(x-5, fy+1.5, 3, petalPink)
		p.circle(x+5, fy+1.5, 3, petalPink)
	case combat.GrubSulk:
		drawSweatDrop(p, x-rx*0.55, cy-ry*0.4)
		drawSleepMark(p, x+rx*0.5, cy-ry-1)
	}
	drawFace(p, x, fy, happy)
	if stage == combat.GrubSpit {
		p.ellipse(x, fy+2.2, 1.3, 1.6, ink)
	}
	if g.Friend() {
		drawPoofFlowers(p, x, cy)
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

// drawBossStars draws the boss's row of total big five-point stars centred
// at the top of the screen, the first left of them full and gold and the
// rest empty, at full screen resolution and at strength alpha (0 to 1).
func drawBossStars(screen *ebiten.Image, ui engine.UI, left, total int, alpha float64) {
	s := float64(ui.View.Scale)
	for i, r := range bossStarRow(float64(ui.View.W), total) {
		cx, cy := ui.View.ViewToScreen(r.Min.Add(r.Max).Scale(0.5))
		outer := (r.Max.X - r.Min.X) / 2 * s
		fillStar(screen, cx, cy, outer, fade(cocoa, alpha))
		if i < left {
			fillStar(screen, cx, cy, outer-1.2*s, fade(flowerHeart, alpha))
			fillStar(screen, cx-0.15*outer, cy-0.2*outer, 0.3*outer, fade(white, 0.6*alpha))
		} else {
			fillStar(screen, cx, cy, outer-1.2*s, fade(stoneLight, 0.45*alpha))
		}
	}
}

// fillStar fills a five-point star centred on x, y on dst, with its points
// outer screen pixels from its centre and pointing up.
func fillStar(dst *ebiten.Image, x, y, outer float64, clr color.Color) {
	inner := outer * 0.45
	var path vector.Path
	for i := range 10 {
		r := outer
		if i%2 == 1 {
			r = inner
		}
		sin, cos := math.Sincos(math.Pi * float64(i) / 5)
		px, py := float32(x+r*sin), float32(y-r*cos)
		if i == 0 {
			path.MoveTo(px, py)
		} else {
			path.LineTo(px, py)
		}
	}
	path.Close()
	op := &vector.DrawPathOptions{AntiAlias: true}
	op.ColorScale.ScaleWithColor(clr)
	vector.FillPath(dst, &path, nil, op)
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

// whiten returns c blended toward white by k, from 0 (c itself) to 1 (white),
// keeping its opacity.
func whiten(c color.NRGBA, k float64) color.NRGBA {
	k = math.Max(0, math.Min(1, k))
	mix := func(v uint8) uint8 { return uint8(math.Round(float64(v) + (255-float64(v))*k)) }
	return color.NRGBA{R: mix(c.R), G: mix(c.G), B: mix(c.B), A: c.A}
}

// fade returns c with its opacity multiplied by a, from 0 to 1.
func fade(c color.NRGBA, a float64) color.NRGBA {
	c.A = uint8(math.Round(float64(c.A) * math.Max(0, math.Min(1, a))))
	return c
}
