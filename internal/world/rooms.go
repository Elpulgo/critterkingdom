package world

import (
	"fmt"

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
