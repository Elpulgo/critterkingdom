package world

import (
	"image/color"
	"math"

	"github.com/hajimehoshi/ebiten/v2"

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
	missingTile = color.NRGBA{0xff, 0x00, 0xff, 0xff}
	sparkle     = color.NRGBA{0xfe, 0xe7, 0x61, 0xff}
	// nightTint is the art bible's night tint, deep water blue at 40%
	// opacity, laid over the world at night.
	nightTint = color.NRGBA{0x12, 0x4e, 0x89, 0x66}
)

// Colours of the debug overlay's marks, boxed into a color.Color once here so
// drawing the marks every frame does not box them again.
var (
	debugColor color.Color = color.NRGBA{0xfe, 0xe7, 0x61, 0xff}
	zoneDebug  color.Color = color.NRGBA{0xff, 0x00, 0x44, 0xff}
)

// slotOutline is the colour of an empty wall slot's dashed outline: white,
// faint enough to read as a hint on any wall, boxed once so drawing the
// dashes every frame does not box it again.
var slotOutline color.Color = color.NRGBA{0xff, 0xff, 0xff, 0x59}

const (
	// slotInset is how far inside its tile an empty wall slot's outline
	// lies, slotLine how thick the outline is, and slotDash and slotGap the
	// length of each dash and of the space between two, all in world pixels.
	slotInset = 1.5
	slotLine  = 0.5
	slotDash  = 2.0
	slotGap   = 1.0
	// stickerInset is how far inside its slot a sticker on the wall lies, in
	// world pixels.
	stickerInset = 1.0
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
	// enemyReach is how far an enemy's drawing, with its shake, can extend
	// beyond its sprite box, in world pixels.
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
	// bristleconeShakeWidth is how far the Bristlecone shakes from side to
	// side while it winds up its roll, in world pixels; it shakes at
	// shakeRate.
	bristleconeShakeWidth = 1.5
	// crabShakeWidth is how far the Crab shakes from side to side while it
	// winds up its scuttle, in world pixels; it shakes at shakeRate.
	crabShakeWidth = 1.5
	// queenShakeWidth is how far the Queen shakes from side to side while she
	// winds up a flight pass, in world pixels; she shakes at shakeRate.
	queenShakeWidth = 1.5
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

// drawPinecone draws a pinecone the Bristlecone has shed, filling the box r:
// a small bark-brown teardrop with a darker scale pattern.
func drawPinecone(p *pen, r geom.Rect) {
	c := r.Min.Add(r.Max).Scale(0.5)
	w := (r.Max.X - r.Min.X) / 2
	p.ellipse(c.X, c.Y, w, w*1.1, barkBrown)
	for i := -1; i <= 1; i++ {
		p.ellipse(c.X, c.Y-w*0.4*float64(i), w*0.7, w*0.2, cocoa)
	}
}

// drawBubble draws a bubble the Crab has spat, filling the box r: a pale
// watery disc with a bright rim and a small highlight.
func drawBubble(p *pen, r geom.Rect) {
	c := r.Min.Add(r.Max).Scale(0.5)
	w := (r.Max.X - r.Min.X) / 2
	p.circle(c.X, c.Y, w, fade(waterDeep, 0.35))
	p.circle(c.X, c.Y, w*0.75, fade(white, 0.5))
	p.circle(c.X-w*0.3, c.Y-w*0.3, w*0.2, white)
}

// drawHoneyBlob draws a honey-blob the Queen Grumblebee spat, filling the box
// r: a warm amber drop with a soft halo and a bright highlight.
func drawHoneyBlob(p *pen, r geom.Rect) {
	c := r.Min.Add(r.Max).Scale(0.5)
	w := (r.Max.X - r.Min.X) / 2
	p.circle(c.X, c.Y, w*1.3, fade(flowerHeart, 0.25))
	p.circle(c.X, c.Y, w, fade(flowerHeart, 0.85))
	p.circle(c.X, c.Y, w*0.6, fade(cream, 0.7))
	p.circle(c.X-w*0.3, c.Y-w*0.3, w*0.2, white)
}

// bossStarRow lays out the boss's row of total stars at the top of a view
// viewW view pixels wide: equal starSize squares starGap apart, starTop
// below the top edge, centred across the view. The boxes are in view pixels,
// left to right.
func bossStarRow(viewW float64, total int) []geom.Rect {
	return appendBossStarRow(nil, viewW, total)
}

// appendBossStarRow appends the boxes bossStarRow returns to dst and returns
// the extended slice, so a caller laying the row out every frame can reuse
// one buffer.
func appendBossStarRow(dst []geom.Rect, viewW float64, total int) []geom.Rect {
	width := float64(total)*starSize + float64(total-1)*starGap
	left := (viewW - width) / 2
	for i := range max(total, 0) {
		x := left + float64(i)*(starSize+starGap)
		dst = append(dst, geom.Rect{
			Min: geom.Vec{X: x, Y: starTop},
			Max: geom.Vec{X: x + starSize, Y: starTop + starSize},
		})
	}
	return dst
}

// petalRow lays out the HUD's row of maxPetals petals at the top-left of the
// view: equal petalSize squares petalGap apart, petalMargin from the top and
// left edges. The boxes are in view pixels, left to right.
func petalRow(maxPetals int) []geom.Rect {
	return appendPetalRow(nil, maxPetals)
}

// appendPetalRow appends the boxes petalRow returns to dst and returns the
// extended slice, so a caller laying the row out every frame can reuse one
// buffer.
func appendPetalRow(dst []geom.Rect, maxPetals int) []geom.Rect {
	for i := range max(maxPetals, 0) {
		x := petalMargin + float64(i)*(petalSize+petalGap)
		dst = append(dst, geom.Rect{
			Min: geom.Vec{X: x, Y: petalMargin},
			Max: geom.Vec{X: x + petalSize, Y: petalMargin + petalSize},
		})
	}
	return dst
}

// fade returns c with its opacity multiplied by a, from 0 to 1.
func fade(c color.NRGBA, a float64) color.NRGBA {
	c.A = uint8(math.Round(float64(c.A) * math.Max(0, math.Min(1, a))))
	return c
}

// Placeholder art for the puzzle pieces. Each piece is drawn in the cell at
// x, y, t world pixels wide and tall, and none reaches more than reach world
// pixels outside its cells.

// Colours only the puzzle art uses, from the same palette as the rest.
var (
	poppyRed   = color.NRGBA{0xe4, 0x3b, 0x44, 0xff}
	grass      = color.NRGBA{0x63, 0xc7, 0x4d, 0xff}
	grassDark  = color.NRGBA{0x3e, 0x89, 0x48, 0xff}
	orchid     = color.NRGBA{0xb5, 0x50, 0x88, 0xff}
	stoneLight = color.NRGBA{0xc0, 0xcb, 0xdc, 0xff}
	cream      = color.NRGBA{0xea, 0xd4, 0xaa, 0xff}
	taupe      = color.NRGBA{0xc2, 0x85, 0x69, 0xff}
	dirtPath   = color.NRGBA{0xd7, 0x76, 0x43, 0xff}
)

// drawFlower draws a small four-petal flower centred on x, y.
func drawFlower(p *pen, x, y float64, petal color.NRGBA) {
	p.circle(x-0.9, y, 0.7, petal)
	p.circle(x+0.9, y, 0.7, petal)
	p.circle(x, y-0.9, 0.7, petal)
	p.circle(x, y+0.9, 0.7, petal)
	p.circle(x, y, 0.6, flowerHeart)
}

// mushroomPaint holds the colour of each mushroom colour name a map may use.
var mushroomPaint = map[string]color.NRGBA{
	"red":    poppyRed,
	"blue":   waterDeep,
	"yellow": sparkle,
	"green":  grass,
	"purple": orchid,
}

// puzzleColour returns the colour of the mushroom colour name, or the
// missing-tile magenta for a name without one, so a gap stands out.
func puzzleColour(name string) color.NRGBA {
	if c, ok := mushroomPaint[name]; ok {
		return c
	}
	return missingTile
}

const (
	// carryLift is how far above the critter's feet the bottom of the pot it
	// carries is, in world pixels: just over the tips of its ears.
	carryLift = critterHeight + 1
	// potHeight is how tall a pot is drawn, in world pixels.
	potHeight = 9
	// potReach is how far a flying pot's drawing can extend from the point
	// it flies at, in world pixels.
	potReach = carryLift + potHeight + 1
)

// drawPushBlock draws a push block: a stone block rising 3 world pixels out
// of its cell, with a light top and a flower carved in its front, so it
// reads as the thing that goes on a flower switch.
func drawPushBlock(p *pen, x, y, t float64) {
	p.ellipse(x+t/2, y+t-1, t/2, 2, shadow)
	p.rect(x+1, y-3, t-2, t-2, stoneGrey)
	p.rect(x+1, y-3, t-2, 5, stoneLight)
	p.rect(x+1, y+2, t-2, 0.6, fade(cocoa, 0.3))
	drawFlower(p, x+t/2, y+t/2+1.5, stoneLight)
}

// drawFlowerSwitch draws a flower switch lying flat on the ground: a round
// stone pad with a closed pink bud on it, or, when on, a flower in full
// bloom with petals reaching to the pad's rim.
func drawFlowerSwitch(p *pen, x, y, t float64, on bool) {
	cx, cy := x+t/2, y+t/2
	p.ellipse(cx, cy, t/2-0.5, t/2-1.5, stoneGrey)
	p.ellipse(cx, cy, t/2-1.5, t/2-2.5, stoneLight)
	if !on {
		p.rect(cx-0.3, cy-0.5, 0.6, 3, grassDark)
		p.ellipse(cx, cy-1, 1.6, 2.2, petalPink)
		return
	}
	for i := range 6 {
		a := 2 * math.Pi * float64(i) / 6
		p.circle(cx+4*math.Cos(a), cy+3.4*math.Sin(a), 2.2, petalPink)
	}
	p.circle(cx, cy, 2, flowerHeart)
}

// drawGlowMushroom draws a puzzle mushroom standing in its cell: a cream
// stem under a round cap of colour clr with white spots. While it is unlit
// the cap is a dull grey-tinted clr; lit, it is its full colour inside a soft
// halo, steady rather than flashing.
func drawGlowMushroom(p *pen, x, y, t float64, clr color.NRGBA, lit bool) {
	cx, base := x+t/2, y+t-2
	capClr := mix(clr, stoneGrey, 0.6)
	if lit {
		p.ellipse(cx, base-8, 8, 7, fade(clr, 0.3))
		capClr = clr
	}
	p.ellipse(cx, base, 4.5, 1.5, shadow)
	p.rect(cx-2, base-6, 4, 6, cream)
	p.ellipse(cx, base-8, 6, 4, capClr)
	p.circle(cx-2.5, base-9, 0.9, white)
	p.circle(cx+2, base-10, 0.8, white)
	p.circle(cx+3, base-7.5, 0.6, white)
}

// drawPainting draws a painting on an easel standing in its cell: a framed
// canvas, rising 4 world pixels out of the cell, with one mushroom cap per
// colour of colours, left to right.
func drawPainting(p *pen, x, y, t float64, colours []color.NRGBA) {
	cx := x + t/2
	p.ellipse(cx, y+t-1, t/2-1, 1.5, shadow)
	p.polygon(barkBrown, cx-4, y+t-1, cx-3, y+t-1, cx-1, y+4, cx-2, y+4)
	p.polygon(barkBrown, cx+3, y+t-1, cx+4, y+t-1, cx+2, y+4, cx+1, y+4)
	top, w, h := y-4, t-1, 10.0
	p.rect(x+0.5, top, w, h, barkBrown)
	p.rect(x+1.5, top+1, w-2, h-2, cream)
	if len(colours) == 0 {
		return
	}
	step := (w - 2) / float64(len(colours))
	for i, clr := range colours {
		mx := x + 1.5 + step*(float64(i)+0.5)
		p.rect(mx-0.4, top+4.5, 0.8, 2.5, taupe)
		p.ellipse(mx, top+4.5, math.Min(2, step/2-0.2), 1.6, clr)
	}
}

// drawStepTile draws a step tile lying flat in its cell: a stone square with
// order dots on it, in rows of up to three. Pressed, the square sinks into a
// darker frame and glows a soft yellow.
func drawStepTile(p *pen, x, y, t float64, order int, pressed bool) {
	p.rect(x+1, y+1, t-2, t-2, stoneGrey)
	top := stoneLight
	inset := 2.0
	if pressed {
		top = mix(stoneLight, sparkle, 0.5)
		inset = 2.5
	}
	p.rect(x+inset, y+inset, t-2*inset, t-2*inset, top)
	const perRow = 3
	rows := (order + perRow - 1) / perRow
	for i := range order {
		row, col := i/perRow, i%perRow
		inRow := min(perRow, order-row*perRow)
		dx := (float64(col) - float64(inRow-1)/2) * 3.2
		dy := (float64(row) - float64(rows-1)/2) * 3.2
		p.circle(x+t/2+dx, y+t/2+dy, 1, cocoa)
	}
}

// drawPot draws a round clay pot with its bottom at the world point x,
// bottom, potHeight world pixels tall, without a shadow.
func drawPot(p *pen, x, bottom float64) {
	p.ellipse(x, bottom-3.5, 5, 3.5, dirtPath)
	p.rect(x-2.5, bottom-8, 5, 2, dirtPath)
	p.ellipse(x, bottom-8, 3.5, 1, barkBrown)
	p.ellipse(x-2, bottom-4.5, 1.2, 1.6, fade(white, 0.35))
}

// drawPotShadow draws the shadow of a pot whose foot is at x, y.
func drawPotShadow(p *pen, x, y float64) {
	p.ellipse(x, y, 5, 1.5, shadow)
}

// drawHeartItem draws a red heart lying on the map at the world point x, y, as
// an item is drawn.
func drawHeartItem(p *pen, x, y float64) {
	p.ellipse(x, y+1, 4, 1.5, shadow)
	p.circle(x-1.6, y-4.5, 2, poppyRed)
	p.circle(x+1.6, y-4.5, 2, poppyRed)
	p.polygon(poppyRed, x-3.5, y-4, x+3.5, y-4, x, y)
	p.circle(x-2, y-5, 0.6, fade(white, 0.8))
}

// drawGate draws a door filling the w by h rectangle at x, y. Closed, it is
// a wooden gate of upright planks rising 3 world pixels out of its cells,
// with a brass plate holding a keyhole when key is true, or a flower
// otherwise. Open, only a faint threshold is left lying flat on the ground.
func drawGate(p *pen, x, y, w, h float64, key, open bool) {
	if open {
		p.rect(x, y, w, 1, fade(cocoa, 0.25))
		p.rect(x, y+h-1, w, 1, fade(cocoa, 0.25))
		return
	}
	p.rect(x, y+h-1.5, w, 1.5, shadow)
	p.rect(x, y-3, w, h+2, barkBrown)
	seam := fade(cocoa, 0.5)
	for px := x + 4; px < x+w-1; px += 4 {
		p.rect(px-0.25, y-3, 0.5, h+2, seam)
	}
	p.rect(x, y, w, 1.2, cocoa)
	p.rect(x, y+h-4, w, 1.2, cocoa)
	cx, cy := x+w/2, y+h/2-1.5
	if !key {
		drawFlower(p, cx, cy, petalPink)
		return
	}
	p.rect(cx-2.5, cy-3, 5, 6, flowerHeart)
	p.circle(cx, cy-0.8, 1.1, ink)
	p.polygon(ink, cx-0.7, cy-0.5, cx+0.7, cy-0.5, cx+1, cy+2, cx-1, cy+2)
}

// drawShallowWater draws shallow water lying flat over the w by h rectangle
// at x, y: a light, see-through blue with one pale ripple per cell row. It
// is a placeholder until the outdoor tileset has a shallow-water tile.
func drawShallowWater(p *pen, x, y, w, h float64) {
	p.rect(x, y, w, h, fade(mix(waterDeep, white, 0.45), 0.7))
	ripple := fade(white, 0.45)
	for ry := y + 5; ry < y+h-2; ry += 16 {
		p.rect(x+3, ry, w-6, 0.6, ripple)
	}
}

// mix returns the opaque colour f of the way from a to b.
func mix(a, b color.NRGBA, f float64) color.NRGBA {
	lerp := func(x, y uint8) uint8 {
		return uint8(math.Round(float64(x) + (float64(y)-float64(x))*f))
	}
	return color.NRGBA{lerp(a.R, b.R), lerp(a.G, b.G), lerp(a.B, b.B), 0xff}
}

// drawEmptyWallSlot draws the wall slot covering r with no sticker in it: a
// faint dashed square slotInset inside r.
func drawEmptyWallSlot(p *pen, r geom.Rect) {
	x0, y0 := r.Min.X+slotInset, r.Min.Y+slotInset
	x1, y1 := r.Max.X-slotInset, r.Max.Y-slotInset
	for x := x0; x < x1; x += slotDash + slotGap {
		w := math.Min(slotDash, x1-x)
		p.rect(x, y0, w, slotLine, slotOutline)
		p.rect(x, y1-slotLine, w, slotLine, slotOutline)
	}
	for y := y0; y < y1; y += slotDash + slotGap {
		h := math.Min(slotDash, y1-y)
		p.rect(x0, y, slotLine, h, slotOutline)
		p.rect(x1-slotLine, y, slotLine, h, slotOutline)
	}
}

// drawStickerOnWall draws the sticker img in the wall slot covering r: as
// large as fits stickerInset inside r, keeping its shape, and centred.
func drawStickerOnWall(p *pen, img *ebiten.Image, r geom.Rect) {
	b := img.Bounds()
	if b.Dx() <= 0 || b.Dy() <= 0 {
		return
	}
	boxW, boxH := r.Max.X-r.Min.X-2*stickerInset, r.Max.Y-r.Min.Y-2*stickerInset
	scale := math.Min(boxW/float64(b.Dx()), boxH/float64(b.Dy()))
	w, h := float64(b.Dx())*scale, float64(b.Dy())*scale
	drawWorldImage(p, img, (r.Min.X+r.Max.X-w)/2, (r.Min.Y+r.Max.Y-h)/2, w, h)
}
