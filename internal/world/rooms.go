package world

import (
	"fmt"

	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

const (
	// roomType is the Tiled object type of an area whose enemies can be
	// cleared and whose doors can lock.
	roomType = "room"
	// roomDoorType is the Tiled object type of a door of a room.
	roomDoorType = "room_door"
	// checkpointType is the Tiled object type of a sunflower the critter
	// wakes at after a nap.
	checkpointType = "checkpoint"

	// locksDoorsProperty is the bool property of a room that makes its doors
	// lock while its enemies are about.
	locksDoorsProperty = "locks_doors"
	// doorRoomProperty is the string property of a room_door naming its room.
	doorRoomProperty = "room"

	// roomLockSound is the sound effect played when a room's doors lock.
	roomLockSound = "room_lock"
	// roomUnlockSound is the sound effect played when a locked room is
	// cleared and its doors open.
	roomUnlockSound = "room_unlock"
)

// Room is an area of a map whose enemies the critter can clear. A room with
// LocksDoors shuts its Doors while any of its enemies is undefeated.
type Room struct {
	// ID names the room: the object's name, unique within the map.
	ID string
	// Rect is the room's area, in world pixels.
	Rect geom.Rect
	// LocksDoors reports whether the room's doors lock, from the bool
	// property locks_doors; false when absent.
	LocksDoors bool
	// Doors are the areas of the room's room_door objects, in world pixels,
	// in layer order.
	Doors []geom.Rect
}

// RoomCleared reports that every enemy the scene spawned in a room has been
// defeated. It is sent once per room per map visit.
type RoomCleared struct {
	// Room is the cleared room's ID.
	Room string
}

// Rooms returns every room object of the objects layer, in layer order, each
// with the doors that name it. The slice and each room's Doors are copies;
// changing them does not change the map.
func (m *Map) Rooms() []Room {
	rooms := make([]Room, len(m.rooms))
	for i, r := range m.rooms {
		r.Doors = append([]geom.Rect(nil), r.Doors...)
		rooms[i] = r
	}
	return rooms
}

// Checkpoints returns the area of every checkpoint object of the objects
// layer, in world pixels, in layer order. The slice is a copy; changing it
// does not change the map.
func (m *Map) Checkpoints() []geom.Rect {
	return append([]geom.Rect(nil), m.checkpoints...)
}

// roomDoor is a room_door object waiting to be linked to its room, which may
// come later in the layer.
type roomDoor struct {
	objectID int
	room     string
	rect     geom.Rect
}

// readRoom turns the room object o into a Room. It returns an error naming the
// object id when o has no name, a name another room already uses (seen maps
// room ids to the object that took them), or no area.
func readRoom(o Object, seen map[string]int) (Room, error) {
	if o.Name == "" {
		return Room{}, fmt.Errorf("%s object %d: room has no name", objectsLayer, o.ID)
	}
	if first, dup := seen[o.Name]; dup {
		return Room{}, fmt.Errorf("%s object %d: room name %q is already used by object %d", objectsLayer, o.ID, o.Name, first)
	}
	if o.W <= 0 || o.H <= 0 {
		return Room{}, fmt.Errorf("%s object %d: room has size %vx%v; want a rectangle with positive width and height", objectsLayer, o.ID, o.W, o.H)
	}
	seen[o.Name] = o.ID
	return Room{
		ID:         o.Name,
		Rect:       o.Rect(),
		LocksDoors: o.Properties.Bool(locksDoorsProperty),
	}, nil
}

// readRoomDoor turns the room_door object o into a roomDoor. It returns an
// error naming the object id when o has no area or no string property room.
func readRoomDoor(o Object) (roomDoor, error) {
	if o.W <= 0 || o.H <= 0 {
		return roomDoor{}, fmt.Errorf("%s object %d: room_door has size %vx%v; want a rectangle with positive width and height", objectsLayer, o.ID, o.W, o.H)
	}
	room := o.Properties.String(doorRoomProperty)
	if room == "" {
		return roomDoor{}, fmt.Errorf("%s object %d: room_door has no string property %s", objectsLayer, o.ID, doorRoomProperty)
	}
	return roomDoor{objectID: o.ID, room: room, rect: o.Rect()}, nil
}

// readCheckpoint returns the area of the checkpoint object o. It returns an
// error naming the object id when o has no area.
func readCheckpoint(o Object) (geom.Rect, error) {
	if o.W <= 0 || o.H <= 0 {
		return geom.Rect{}, fmt.Errorf("%s object %d: checkpoint has size %vx%v; want a rectangle with positive width and height", objectsLayer, o.ID, o.W, o.H)
	}
	return o.Rect(), nil
}

// linkDoors adds each door, in layer order, to the room of m it names. It
// returns an error naming the door's object id when no room of m has that
// name, or when that room does not lock its doors.
func (m *Map) linkDoors(doors []roomDoor) error {
	for _, d := range doors {
		i := m.roomIndex(d.room)
		if i < 0 {
			return fmt.Errorf("%s object %d: room_door names room %q, which the map does not have", objectsLayer, d.objectID, d.room)
		}
		if !m.rooms[i].LocksDoors {
			return fmt.Errorf("%s object %d: room_door names room %q, which has no %s", objectsLayer, d.objectID, d.room, locksDoorsProperty)
		}
		m.rooms[i].Doors = append(m.rooms[i].Doors, d.rect)
	}
	return nil
}

// roomIndex returns the index in m.rooms of the room called id, or -1.
func (m *Map) roomIndex(id string) int {
	for i, r := range m.rooms {
		if r.ID == id {
			return i
		}
	}
	return -1
}

// roomState is a room of the scene's map on the current visit: the enemies
// the scene spawned inside it, whether its doors are locked and whether every
// one of those enemies has been defeated.
type roomState struct {
	room    Room
	enemies []*entity.Enemy
	locked  bool
	cleared bool
}

// resetRooms opens the locked doors of the current map, if any, so a map the
// loader hands out again is not left with blocked cells, and makes the rooms
// of m, with enemies as the enemies just spawned on it, the scene's rooms:
// every one open and not cleared. It also makes m's checkpoints the scene's,
// none of them touched yet, so a nap wakes at the entrance again.
func (s *Scene) resetRooms(m *Map, enemies []*entity.Enemy) {
	for i := range s.rooms {
		if r := &s.rooms[i]; r.locked {
			r.locked = false
			s.setDoorsBlocked(r.room, false)
		}
	}
	s.rooms = newRoomStates(m.Rooms(), enemies)
	s.checkpoint = checkpointState{areas: m.Checkpoints()}
}

// newRoomStates returns the state of each of rooms on a fresh visit, open and
// not cleared, in the order of rooms. An enemy belongs to the first room whose
// area holds its position, which must still be its start; one outside every
// room belongs to none.
func newRoomStates(rooms []Room, enemies []*entity.Enemy) []roomState {
	states := make([]roomState, len(rooms))
	for i, r := range rooms {
		states[i].room = r
	}
	for _, e := range enemies {
		if i := roomOf(states, e.Pos); i >= 0 {
			states[i].enemies = append(states[i].enemies, e)
		}
	}
	return states
}

// roomOf returns the index in states of the first room whose area holds pos,
// or -1 when none does.
func roomOf(states []roomState, pos geom.Vec) int {
	for i := range states {
		if holds(states[i].room.Rect, pos) {
			return i
		}
	}
	return -1
}

// napRooms readies the scene's rooms for the critter waking from a nap, with
// enemies as every enemy of the map just built again at its start. A cleared
// room stays cleared and its enemies stay away: they are left out of the
// returned enemies. Every other room opens its doors, if they were locked,
// without a chime and without telling the RoomCleared sink, and takes its
// fresh enemies, so it locks again when the critter walks back in.
func (s *Scene) napRooms(enemies []*entity.Enemy) []*entity.Enemy {
	fresh := make([][]*entity.Enemy, len(s.rooms))
	kept := enemies[:0]
	for _, e := range enemies {
		i := roomOf(s.rooms, e.Pos)
		if i >= 0 {
			if s.rooms[i].cleared {
				continue
			}
			fresh[i] = append(fresh[i], e)
		}
		kept = append(kept, e)
	}
	clear(enemies[len(kept):])
	for i := range s.rooms {
		r := &s.rooms[i]
		if r.cleared {
			continue
		}
		if r.locked {
			r.locked = false
			s.setDoorsBlocked(r.room, false)
		}
		r.enemies = fresh[i]
	}
	return kept
}

// checkpointState is the checkpoints of the scene's map on the current visit
// and where the critter wakes from a nap once it has touched one.
type checkpointState struct {
	// areas are the map's checkpoint rectangles, in layer order.
	areas []geom.Rect
	// wake is the centre of the checkpoint touched last; set reports
	// whether the critter has touched one on this visit.
	wake geom.Vec
	set  bool
}

// touchCheckpoint makes the checkpoint the critter's feet are in, if any, the
// one it wakes at after a nap, replacing the one touched before. When the
// feet are in more than one, the first in layer order wins.
func (s *Scene) touchCheckpoint() {
	for _, a := range s.checkpoint.areas {
		if holds(a, s.player.Pos) {
			s.checkpoint.wake = a.Min.Add(a.Max).Scale(0.5)
			s.checkpoint.set = true
			return
		}
	}
}

// wakePoint returns where the critter wakes from a nap: the centre of the
// checkpoint it touched last on this map visit, or the spot it entered the
// map at when it has touched none.
func (s *Scene) wakePoint() geom.Vec {
	if s.checkpoint.set {
		return s.checkpoint.wake
	}
	return s.entrance
}

// inLockedRoom reports whether the critter's feet are inside a room of the
// current map whose doors are locked now.
func (s *Scene) inLockedRoom() bool {
	for _, r := range s.rooms {
		if r.locked && holds(r.room.Rect, s.player.Pos) {
			return true
		}
	}
	return false
}

// holds reports whether pos lies inside r: the min edges are inside, the max
// edges are not, as for a warp.
func holds(r geom.Rect, pos geom.Vec) bool {
	return pos.X >= r.Min.X && pos.X < r.Max.X && pos.Y >= r.Min.Y && pos.Y < r.Max.Y
}

// updateRooms clears each room whose enemies have all been defeated, opening
// its doors with the unlock chime if they were locked, telling the
// RoomCleared sink and cheering the companion, and locks the doors of each
// room the critter has walked into (see shouldLock) by blocking them in the
// map's collision grid, with the lock chime. A cleared room stays cleared
// for the rest of the visit.
func (s *Scene) updateRooms() {
	box := s.player.Box()
	for i := range s.rooms {
		r := &s.rooms[i]
		if r.cleared {
			continue
		}
		if len(r.enemies) > 0 && allDefeated(r.enemies) {
			r.cleared = true
			if r.locked {
				r.locked = false
				s.setDoorsBlocked(r.room, false)
				s.playSound(roomUnlockSound)
			}
			if s.onRoomCleared != nil {
				s.onRoomCleared(RoomCleared{Room: r.room.ID})
			}
			s.cheerCompanion()
			continue
		}
		if !r.locked && s.shouldLock(r, box) {
			r.locked = true
			s.setDoorsBlocked(r.room, true)
			s.playSound(roomLockSound)
		}
	}
}

// playSound plays the named sound effect through the scene's audio, if it
// has any.
func (s *Scene) playSound(name string) {
	if s.audio != nil {
		s.audio.PlaySound(name)
	}
}

// shouldLock reports whether the room r locks with the critter's feet box at
// box: outside Peaceful mode, when r locks its doors, has an undefeated
// enemy, and box lies wholly inside r's area clear of every door, so the
// critter is never shut in a doorway or outside the room.
func (s *Scene) shouldLock(r *roomState, box geom.Rect) bool {
	if s.peaceful || !r.room.LocksDoors || allDefeated(r.enemies) {
		return false
	}
	area := r.room.Rect
	if box.Min.X < area.Min.X || box.Min.Y < area.Min.Y || box.Max.X > area.Max.X || box.Max.Y > area.Max.Y {
		return false
	}
	for _, d := range r.room.Doors {
		if rectsOverlap(box, d) {
			return false
		}
	}
	return true
}

// setDoorsBlocked blocks or opens every door of room in the walls of the
// scene's puzzle board, which stop the critter, enemies and villagers.
func (s *Scene) setDoorsBlocked(room Room, on bool) {
	for _, d := range room.Doors {
		s.setWallBlocked(d, on)
	}
}

// setWallBlocked blocks or opens the cells r overlaps in the scene's walls.
// Opening leaves blocked what still stands: every door of a locked room and
// every closed gate is blocked again, so a door and a gate that share a cell
// never open each other.
func (s *Scene) setWallBlocked(r geom.Rect, on bool) {
	s.walls.SetBlocked(r, on)
	if on {
		return
	}
	for _, rs := range s.rooms {
		if rs.locked {
			for _, d := range rs.room.Doors {
				s.walls.SetBlocked(d, true)
			}
		}
	}
	for _, g := range s.gates {
		if g.closed {
			s.walls.SetBlocked(g.gate.Rect, true)
		}
	}
}

// allDefeated reports whether every one of enemies is defeated; true when
// there are none.
func allDefeated(enemies []*entity.Enemy) bool {
	for _, e := range enemies {
		if !e.Defeated() {
			return false
		}
	}
	return true
}
