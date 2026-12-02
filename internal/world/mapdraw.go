package world

import (
	"time"

	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// drawTileLayer draws the visible cells [c0, c1) by [r0, r1) of layer, picking
// animated frames for elapsed.
func drawTileLayer(p *pen, art map[string]*ebiten.Image, m *Map, layer *TileLayer, c0, r0, c1, r1 int, elapsed time.Duration) {
	if layer == nil {
		return
	}
	ts := m.TileSize
	for row := r0; row < r1; row++ {
		for col := c0; col < c1; col++ {
			gid := layer.At(col, row)
			if gid == 0 {
				continue
			}
			frameGID := m.FrameGID(gid, elapsed)
			tile, ok := m.Tile(frameGID)
			var kind string
			if ok {
				kind = tile.Type
			}
			drawScenery(p, art, m.Biome, kind, float64(col)*ts, float64(row)*ts, ts, ts, col, row)
		}
	}
}

// drawProp draws the prop object obj, picking its animated frame for elapsed
// and, for a quest_prop, its sprite from questDone.
func drawProp(p *pen, art map[string]*ebiten.Image, m *Map, obj Object, elapsed time.Duration, questDone func(string) bool) {
	r := obj.Rect()
	kind := propKind(m, obj, elapsed, questDone)
	w, h := r.Max.X-r.Min.X, r.Max.Y-r.Min.Y
	col := int(r.Min.X / m.TileSize)
	row := int(r.Min.Y / m.TileSize)
	drawScenery(p, art, m.Biome, kind, r.Min.X, r.Min.Y, w, h, col, row)
}

// questPropType is the Tiled object type of a prop whose picture changes
// once a quest is done, such as the Big Tree waking once the Sleepy Tree
// quest ends.
const questPropType = "quest_prop"

// questPropProperties are the quest_prop object's string properties: the
// quest it watches and the sprite shown before and after it is done.
const (
	questPropQuest        = "quest"
	questPropSpriteBefore = "sprite_before"
	questPropSpriteAfter  = "sprite_after"
)

// PropKind returns the picture a prop object of the props layer is drawn
// with at elapsed, such as "big_tree_awake": for a quest_prop, its
// sprite_after property once questDone says its quest is done, else its
// sprite_before property, and for any other prop its propKind (see
// propKind). It is exported so a test can check which sprite a quest_prop
// shows without rendering a frame.
func PropKind(m *Map, obj Object, elapsed time.Duration, questDone func(questID string) bool) string {
	return propKind(m, obj, elapsed, questDone)
}

// propKind returns the type of the prop object obj at elapsed: for a
// quest_prop, its sprite_after property once questDone says its quest is
// done, else its sprite_before property; for a tile object whose tile's
// animated frame has a type, that type; and otherwise the object's own type.
// A nil questDone always leaves a quest_prop on sprite_before.
func propKind(m *Map, obj Object, elapsed time.Duration, questDone func(string) bool) string {
	if obj.Type == questPropType {
		if questDone != nil && questDone(obj.Properties.String(questPropQuest)) {
			return obj.Properties.String(questPropSpriteAfter)
		}
		return obj.Properties.String(questPropSpriteBefore)
	}
	if obj.GID == 0 {
		return obj.Type
	}
	if tile, ok := m.Tile(m.FrameGID(obj.GID, elapsed)); ok && tile.Type != "" {
		return tile.Type
	}
	return obj.Type
}

// drawRoomDoors draws every door near view of each of rooms, shut and
// locked while its room is locked and standing open otherwise.
func drawRoomDoors(p *pen, art map[string]*ebiten.Image, rooms []roomState, view geom.Rect) {
	near := view.Inset(-reach)
	for _, r := range rooms {
		kind := "room_door_open"
		if r.locked {
			kind = "room_door_locked"
		}
		for _, d := range r.room.Doors {
			if rectsOverlap(d, near) {
				drawScenery(p, art, "", kind, d.Min.X, d.Min.Y, d.Max.X-d.Min.X, d.Max.Y-d.Min.Y, 0, 0)
			}
		}
	}
}

// sunflowerBox returns the rectangle the sunflower of the checkpoint area
// fills on a map with tiles ts world pixels wide: one tile wide and two
// tiles tall, standing on the middle of the area's bottom edge, which is its
// feet in the draw order.
func sunflowerBox(area geom.Rect, ts float64) geom.Rect {
	foot := geom.Vec{X: (area.Min.X + area.Max.X) / 2, Y: area.Max.Y}
	return geom.Rect{
		Min: geom.Vec{X: foot.X - ts/2, Y: foot.Y - 2*ts},
		Max: geom.Vec{X: foot.X + ts/2, Y: foot.Y},
	}
}

// drawSunflowerAt draws the sunflower of the checkpoint area on a map with
// tiles ts world pixels wide (see sunflowerBox).
func drawSunflowerAt(p *pen, art map[string]*ebiten.Image, area geom.Rect, ts float64) {
	b := sunflowerBox(area, ts)
	drawScenery(p, art, "", "sunflower_checkpoint", b.Min.X, b.Min.Y, b.Max.X-b.Min.X, b.Max.Y-b.Min.Y, 0, 0)
}

// flatProp reports whether a prop of the given type lies flat on the floor,
// like a rug, so everything standing on it is drawn over it.
func flatProp(kind string) bool {
	return kind == "rug"
}

// rectsOverlap reports whether a and b share an area larger than zero.
func rectsOverlap(a, b geom.Rect) bool {
	return a.Min.X < b.Max.X && a.Max.X > b.Min.X && a.Min.Y < b.Max.Y && a.Max.Y > b.Min.Y
}
