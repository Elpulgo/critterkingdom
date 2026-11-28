package world

import (
	"math"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// liftPot turns the critter towards dir for one tick and paws, lifting the
// pot in front of it, and fails unless it then carries one.
func liftPot(t *testing.T, s *Scene, dir geom.Vec) {
	t.Helper()
	run(t, s, walkFrame(dir))
	pressPaw(t, s)
	if !s.Carrying() {
		t.Fatalf("Carrying() = false after pawing the pot in front; want true")
	}
}

// throwCarried paws to throw the carried pot and returns it in flight. It
// fails unless the critter carries nothing from the tick of the throw.
func throwCarried(t *testing.T, s *Scene) *thrownPot {
	t.Helper()
	pressPaw(t, s)
	if s.Carrying() {
		t.Errorf("Carrying() = true on the tick of the throw; want false")
	}
	if s.thrown == nil {
		t.Fatalf("no pot in flight after pawing while carrying one")
	}
	return s.thrown
}

func TestScene_LiftingAPotOpensItsCellToWalkThroughAndTheCarryingCritterPushesNoBlock(t *testing.T) {
	// One open row. The critter's box stands flush against the pot 2 on
	// (2,1); the block 3 stands on (4,1) with open ground behind it. 60
	// ticks walking east take the critter 32 px through the pot's cell up
	// against the block in 27 ticks, then hold it there for 0.55 s, more
	// than the 0.3 s that pushes a block.
	load := mapLoader(map[string][]byte{
		"room": pictureMap([]string{
			"#######",
			"#.....#",
			"#######",
		},
			spawnAt(26, 30),
			cellObject(2, "pot", 2, 1),
			cellObject(3, "push_block", 4, 1),
		),
	})
	s, err := NewScene(nil, load, "room")
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	liftPot(t, s, geom.Vec{X: 1})
	run(t, s, repeat(60, walkFrame(geom.Vec{X: 1}))...)

	if s.board.PotStanding(2) {
		t.Errorf("pot still standing after it was lifted")
	}
	if c := s.standingCell(); c != (Cell{3, 1}) {
		t.Errorf("critter stands in %v; want (3,1), past the lifted pot's cell", c)
	}
	if !s.Carrying() {
		t.Errorf("Carrying() = false after walking; want the pot still carried")
	}
	checkBlock(t, s.board, 3, Cell{4, 1})
}

func TestScene_AThrownPotFliesFortyPixelsTheWayTheCritterFacesOrBreaksAtTheWallItMeets(t *testing.T) {
	// A 160x128 room open from (16,16) to (144,112). Every spawn puts the
	// critter 2 px short of the pot; the tick turning it towards the pot
	// walks it 1.2 px closer, and the pot flies from where its feet then
	// are. In the wall cases the lifted pot's cell is all that lies
	// between the critter and the room's wall.
	room := []string{
		"##########",
		"#........#",
		"#........#",
		"#........#",
		"#........#",
		"#........#",
		"#........#",
		"##########",
	}
	right, left, up, down := geom.Vec{X: 1}, geom.Vec{X: -1}, geom.Vec{Y: -1}, geom.Vec{Y: 1}
	tests := []struct {
		name  string
		spawn geom.Vec
		pot   Cell
		dir   geom.Vec
		want  geom.Vec // where the pot breaks
		// full is whether it flies its whole 40 px: 15 ticks of 1/60 s at
		// 160 px/s, counting the tick of the throw.
		full bool
	}{
		{"right, over open floor", geom.Vec{X: 40, Y: 60}, Cell{3, 3}, right, geom.Vec{X: 81.2, Y: 60}, true},
		{"left, over open floor", geom.Vec{X: 104, Y: 60}, Cell{5, 3}, left, geom.Vec{X: 62.8, Y: 60}, true},
		{"up, over open floor", geom.Vec{X: 72, Y: 92}, Cell{4, 4}, up, geom.Vec{X: 72, Y: 50.8}, true},
		{"down, over open floor", geom.Vec{X: 72, Y: 46}, Cell{4, 3}, down, geom.Vec{X: 72, Y: 87.2}, true},
		{"right, at a wall one tile away", geom.Vec{X: 104, Y: 60}, Cell{7, 3}, right, geom.Vec{X: 144, Y: 60}, false},
		{"left, at a wall one tile away", geom.Vec{X: 40, Y: 60}, Cell{1, 3}, left, geom.Vec{X: 16, Y: 60}, false},
		{"up, at a wall one tile away", geom.Vec{X: 72, Y: 44}, Cell{4, 1}, up, geom.Vec{X: 72, Y: 16}, false},
		{"down, at a wall one tile away", geom.Vec{X: 72, Y: 94}, Cell{4, 6}, down, geom.Vec{X: 72, Y: 112}, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			load := mapLoader(map[string][]byte{
				"room": pictureMap(room, spawnAt(tt.spawn.X, tt.spawn.Y), cellObject(2, "pot", tt.pot.Col, tt.pot.Row)),
			})
			s, err := NewScene(nil, load, "room")
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			liftPot(t, s, tt.dir)
			standStill(t, s, 1)

			p := throwCarried(t, s)
			ticks := 1
			for s.thrown != nil && ticks < 60 {
				standStill(t, s, 1)
				ticks++
			}

			if s.thrown != nil {
				t.Fatalf("pot still in flight after 1 s; want it broken and gone")
			}
			if math.Abs(p.pos.X-tt.want.X) > 1e-6 || math.Abs(p.pos.Y-tt.want.Y) > 1e-6 {
				t.Errorf("pot broke at %v; want at %v", p.pos, tt.want)
			}
			if tt.full && ticks != 15 {
				t.Errorf("pot in flight for %d ticks; want 15 (0.25 s)", ticks)
			}
		})
	}
}

func TestScene_PawWhileCarryingThrowsThePotInsteadOfTalkingToTheVillagerInFront(t *testing.T) {
	// The critter's feet are at (40,30), 2 px west of the pot 2 on (3,1),
	// with the baker standing 14 px below them. Turned east, the baker is
	// beside the critter and the pot in front; turned south again, the
	// baker is in front.
	load := mapLoader(map[string][]byte{
		"room": pictureMap([]string{
			"######",
			"#....#",
			"#....#",
			"######",
		},
			spawnAt(40, 30),
			cellObject(2, "pot", 3, 1),
			pointNPC(3, "baker_badger", 40*tiledScale, 44*tiledScale),
		),
	})
	s, err := NewScene(nil, load, "room")
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	liftPot(t, s, geom.Vec{X: 1})
	run(t, s, walkFrame(geom.Vec{Y: 1}))
	if _, ok := s.pickVillager(); !ok {
		t.Fatalf("the baker is not in front of the critter; the test's layout is wrong")
	}

	started := run(t, s, pawFrame)

	if started != 0 {
		t.Errorf("paw while carrying started %d interactions; want none", started)
	}
	if s.Carrying() || s.thrown == nil {
		t.Errorf("carrying %v, pot in flight %v after the paw; want the pot thrown", s.Carrying(), s.thrown != nil)
	}
}

func TestScene_ANapDropsTheCarriedOrFlyingPotAndThePotStandsAgain(t *testing.T) {
	// The critter's feet are at (40,30), 2 px west of the pot 2 on (3,1).
	// Thrown east, the pot flies for 0.25 s before it breaks at the wall.
	tests := []struct {
		name  string
		throw bool
	}{
		{"while carried", false},
		{"while in flight", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			load := mapLoader(map[string][]byte{
				"room": pictureMap([]string{
					"######",
					"#....#",
					"######",
				},
					spawnAt(40, 30),
					cellObject(2, "pot", 3, 1),
				),
			})
			s, err := NewScene(nil, load, "room")
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			liftPot(t, s, geom.Vec{X: 1})
			if tt.throw {
				standStill(t, s, 1)
				throwCarried(t, s)
			}

			// Losing every petal at once, as an enemy's last hit would.
			s.health.Hit(s.health.Max())
			standStill(t, s, 1)

			if s.health.Petals() != s.health.Max() {
				t.Fatalf("%d petals after the hit; want a nap that woke with full petals", s.health.Petals())
			}
			if s.Carrying() || s.thrown != nil {
				t.Errorf("carrying %v, pot in flight %v after the nap; want neither", s.Carrying(), s.thrown != nil)
			}
			if !s.board.PotStanding(2) {
				t.Errorf("pot not standing after the nap; want it back on its cell")
			}
		})
	}
}

// potRoom is a corridor open from (1,1) to (6,1) with the pot 2 on (3,1)
// holding holds, and a warp on (6,1) to the village, whose warp leads back to
// the start. The critter starts with its feet at (40,30), 2 px west of the
// pot; the middle of the pot's cell, (56,24), is on its way east.
func potRoom(holds string) MapLoader {
	return mapLoader(map[string][]byte{
		"room": pictureMap([]string{
			"########",
			"#......#",
			"########",
		},
			spawnAt(40, 30),
			cellObject(2, "pot", 3, 1, strProp("holds", holds)),
			warpObject(3, 6, 1, "village", "start"),
		),
		"village": roomMap(6, 4, "village", villageStart+`,`+warpObject(2, 4, 2, "room", "start"), ``),
	})
}

// reenterRoom walks the critter east through the room's warp to the village
// and on through the village's warp back to the room's start.
func reenterRoom(t *testing.T, s *Scene) {
	t.Helper()
	updateUntilMap(t, s, "village", walkFrame(geom.Vec{X: 1}))
	updateUntilMap(t, s, "room", walkFrame(geom.Vec{X: 1}))
}

func TestScene_TheKeyUnderALiftedPotIsHandedToThePickedSinkOnceAndIsNotThereOnceNoLongerShown(t *testing.T) {
	var rec pickupRecorder
	s, err := NewScene(nil, potRoom("key"), "room", WithItems(rec.shown, rec.picked))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	liftPot(t, s, geom.Vec{X: 1})
	nothingYet := slices.Clone(rec.got)
	walkEastTo(t, s, 80)
	walkWestTo(t, s, 44)
	afterWalkingOver := slices.Clone(rec.got)
	reenterRoom(t, s)
	liftPot(t, s, geom.Vec{X: 1})
	walkEastTo(t, s, 70)

	want := []pickup{{"room", ItemSpawn{ObjectID: 2, ItemID: "key", Pos: geom.Vec{X: 56, Y: 24}}}}
	if len(nothingYet) != 0 {
		t.Errorf("pickups on lifting the pot = %+v; want none before the critter walks onto the key", nothingYet)
	}
	if !slices.Equal(afterWalkingOver, want) {
		t.Errorf("pickups after walking over the key and back = %+v; want %+v", afterWalkingOver, want)
	}
	if !slices.Equal(rec.got, want) {
		t.Errorf("pickups after lifting the pot again once its key is no longer shown = %+v; want only %+v", rec.got, want)
	}
}

func TestScene_AHeartUnderAPotRestoresOneLostPetalNeverAboveTheMaximumAndIsBackAfterReentering(t *testing.T) {
	// The critter starts with 3 of 3 petals.
	tests := []struct {
		name string
		lost int
		// first is the petals after walking onto the heart, and second after
		// walking onto it again under the same pot on the next visit.
		first, second int
	}{
		{"two petals lost", 2, 2, 3},
		{"full petals", 0, 3, 3},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s, err := NewScene(nil, potRoom("heart"), "room")
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			s.health.Hit(tt.lost)

			liftPot(t, s, geom.Vec{X: 1})
			walkEastTo(t, s, 80)
			walkWestTo(t, s, 44)
			first := s.health.Petals()
			reenterRoom(t, s)
			liftPot(t, s, geom.Vec{X: 1})
			walkEastTo(t, s, 70)

			if first != tt.first {
				t.Errorf("%d petals after walking over the heart and back; want %d", first, tt.first)
			}
			if got := s.health.Petals(); got != tt.second {
				t.Errorf("%d petals after the heart under the pot on the next visit; want %d", got, tt.second)
			}
		})
	}
}

// doorKey names one key door on one map.
type doorKey struct {
	Map      string
	ObjectID int
}

// keyHolder is the session side of WithDoors as the game wires it: unlocking
// a closed door spends one of keys and remembers the door open; an open door
// unlocks again without spending.
type keyHolder struct {
	keys int
	open map[doorKey]bool
}

func (k *keyHolder) opened(mapName string, objectID int) bool {
	return k.open[doorKey{mapName, objectID}]
}

func (k *keyHolder) unlock(mapName string, objectID int) bool {
	d := doorKey{mapName, objectID}
	if k.open[d] {
		return true
	}
	if k.keys == 0 {
		return false
	}
	k.keys--
	if k.open == nil {
		k.open = make(map[doorKey]bool)
	}
	k.open[d] = true
	return true
}

// keyDoorRoom is a corridor open from (1,1) to (7,1) with the key door 2 on
// (4,1), and a warp on (7,1) to the village, whose warp leads back to the
// start. The critter starts with its feet at (56,30), 2 px west of the door.
func keyDoorRoom() MapLoader {
	return mapLoader(map[string][]byte{
		"room": pictureMap([]string{
			"#########",
			"#.......#",
			"#########",
		},
			spawnAt(56, 30),
			cellObject(2, "door", 4, 1, boolProp("key", true)),
			warpObject(3, 7, 1, "village", "start"),
		),
		"village": roomMap(6, 4, "village", villageStart+`,`+warpObject(2, 4, 2, "room", "start"), ``),
	})
}

func TestScene_PawingAKeyDoorWithoutAKeyLeavesItClosed(t *testing.T) {
	tests := []struct {
		name string
		opts []Option
	}{
		{"without WithDoors", nil},
		{"with a key holder that has no key", []Option{WithDoors((&keyHolder{}).opened, (&keyHolder{}).unlock)}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s, err := NewScene(nil, keyDoorRoom(), "room", tt.opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			run(t, s, walkFrame(geom.Vec{X: 1}))
			pressPaw(t, s)

			if s.board.DoorOpen(2) || !s.walls.Solid(4, 1) {
				t.Errorf("door open %v, its cell solid %v after the paw; want closed and solid", s.board.DoorOpen(2), s.walls.Solid(4, 1))
			}
		})
	}
}

func TestScene_PawingAKeyDoorWithAKeyOpensItToWalkThroughAndItStaysOpenAfterReentering(t *testing.T) {
	k := &keyHolder{}
	s, err := NewScene(nil, keyDoorRoom(), "room", WithDoors(k.opened, k.unlock))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	run(t, s, walkFrame(geom.Vec{X: 1}))
	pressPaw(t, s)
	if s.board.DoorOpen(2) {
		t.Fatalf("door open after pawing it without a key; want closed")
	}

	k.keys = 1
	pressPaw(t, s)
	openedWithKey := s.board.DoorOpen(2)
	walkEastTo(t, s, 88) // through the door's cell, (64,16)-(80,32)
	reenterRoom(t, s)

	if !openedWithKey {
		t.Errorf("door closed after pawing it with a key; want open")
	}
	if k.keys != 0 {
		t.Errorf("%d keys left; want the one key spent", k.keys)
	}
	if !s.board.DoorOpen(2) || s.walls.Solid(4, 1) {
		t.Errorf("door open %v, its cell solid %v after re-entering the map; want open and walkable",
			s.board.DoorOpen(2), s.walls.Solid(4, 1))
	}
}
