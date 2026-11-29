package world

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// The den map is 12x4 tiles, 192x64 world pixels. A wall runs down column 5
// (x 80-96) with a one-tile gap at row 2 (y 32-48). The room "den", which
// locks its doors, covers x 80-192, the wall and everything east of it, and
// its one door fills the gap. The critter starts west of the wall at (56,44),
// so walking east takes it through the door into the room; its 12x10 feet box
// is wholly inside the room and clear of the door once its left edge reaches
// x 96, at feet x 102.
const (
	denObjects = `
		{"id": 1, "name": "start", "type": "player_spawn", "x": 448, "y": 352, "point": true},
		{"id": 2, "name": "den", "type": "room", "x": 640, "y": 0, "width": 896, "height": 512,
			"properties": [{"name": "locks_doors", "type": "bool", "value": true}]},
		{"id": 3, "type": "room_door", "x": 640, "y": 256, "width": 128, "height": 128,
			"properties": [{"name": "room", "type": "string", "value": "den"}]}`
	denWalls = `
		{"id": 20, "x": 640, "y": 0, "width": 128, "height": 256},
		{"id": 21, "x": 640, "y": 384, "width": 128, "height": 128}`
	// denClearOfDoor is the left edge of the critter's feet box from which it
	// stands wholly inside the den, clear of its door.
	denClearOfDoor = 96
	// denWestOfDoor is the right edge of the critter's feet box at which it
	// stands wholly west of the den.
	denWestOfDoor = 80
)

// newDenScene starts a scene with opts on the den map with the given enemy
// objects added to its objects layer.
func newDenScene(t *testing.T, opts []Option, enemies ...string) *Scene {
	t.Helper()
	objects := strings.Join(append([]string{denObjects}, enemies...), ",")
	load := mapsLoader(map[string][]byte{"den": roomMap(12, 4, "den", objects, denWalls)})
	s, err := NewScene(nil, load, "den", opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// denDoorLocked reports whether the den's door cell, column 5 row 2, is solid
// in the walls that stop the critter.
func denDoorLocked(s *Scene) bool {
	return s.walls.Solid(5, 2)
}

// walkIntoDen walks the critter east, tick by tick, until its feet box is
// wholly inside the den clear of the door, checking that the door is open on
// every tick before that and locked on that tick.
func walkIntoDen(t *testing.T, s *Scene) {
	t.Helper()
	for range 100 {
		if err := s.Update(walkFrame(geom.Vec{X: 1})); err != nil {
			t.Fatalf("Update: %v", err)
		}
		inside := s.player.Box().Min.X >= denClearOfDoor
		if got := denDoorLocked(s); got != inside {
			t.Fatalf("critter feet box %v: door locked %v; want %v, locked from the first tick the box is inside the den clear of the door", s.player.Box(), got, inside)
		}
		if inside {
			return
		}
	}
	t.Fatalf("critter at %v after 100 ticks; want inside the den", s.player.Pos)
}

// walkCheckingDoorOpen walks the critter dir, tick by tick, until done holds
// for its feet box, failing on any tick the den's door is locked.
func walkCheckingDoorOpen(t *testing.T, s *Scene, dir geom.Vec, done func(box geom.Rect) bool) {
	t.Helper()
	for range 200 {
		if err := s.Update(walkFrame(dir)); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if denDoorLocked(s) {
			t.Fatalf("critter at %v: door locked; want it open", s.player.Pos)
		}
		if done(s.player.Box()) {
			return
		}
	}
	t.Fatalf("critter stuck at %v after 200 ticks", s.player.Pos)
}

// clearDen walks the critter into the den, whose two slimes lock it, and
// defeats both, checking the door stays locked until the tick after the
// second defeat and opens then.
func clearDen(t *testing.T, s *Scene) {
	t.Helper()
	walkIntoDen(t, s)
	if len(s.enemies) != 2 {
		t.Fatalf("%d enemies in the den; want 2", len(s.enemies))
	}
	// Defeated enemies leave s.enemies once they have run off, so hold on to
	// them.
	first, second := s.enemies[0], s.enemies[1]
	update(t, s, standFrame, 10)
	if !denDoorLocked(s) {
		t.Fatal("door open while both slimes are about; want locked")
	}
	if !first.Hit(1) || !first.Defeated() {
		t.Fatal("the first slime was not defeated by a hit of 1")
	}
	update(t, s, standFrame, 10)
	if !denDoorLocked(s) {
		t.Fatal("door open after the first of two slimes is defeated; want locked")
	}
	if !second.Hit(1) || !second.Defeated() {
		t.Fatal("the second slime was not defeated by a hit of 1")
	}
	update(t, s, standFrame, 1)
	if denDoorLocked(s) {
		t.Fatal("door locked on the tick after the last slime is defeated; want open")
	}
}

// denSlimes are two slimes in the far corners of the den, too far from the
// door for either to notice the critter as it walks in.
var denSlimes = []string{enemyObject(4, 176, 16, "sulky_slime"), enemyObject(5, 176, 56, "sulky_slime")}

func TestScene_ARoomsDoorsLockOnEntryAndOpenOnlyOnceItsLastEnemyIsDefeated(t *testing.T) {
	s := newDenScene(t, []Option{WithEnemies([]combat.EnemyDef{slimeDef})}, denSlimes...)
	if denDoorLocked(s) {
		t.Fatal("door locked at the start, before the critter entered; want open")
	}

	clearDen(t, s)
}

func TestScene_AClearedRoomStaysOpenWhenTheCritterWalksOutAndBackIn(t *testing.T) {
	s := newDenScene(t, []Option{WithEnemies([]combat.EnemyDef{slimeDef})}, denSlimes...)
	clearDen(t, s)

	walkCheckingDoorOpen(t, s, geom.Vec{X: -1}, func(box geom.Rect) bool { return box.Max.X <= denWestOfDoor })
	walkCheckingDoorOpen(t, s, geom.Vec{X: 1}, func(box geom.Rect) bool { return box.Min.X >= denClearOfDoor+16 })
}

func TestScene_ALockingRoomWithNoSpawnedEnemyNeverLocks(t *testing.T) {
	explorerOnlySlime := fmt.Sprintf(`{"id": 4, "type": "enemy", "x": %v, "y": %v, "point": true,
		"properties": [
			{"name": "enemy", "type": "string", "value": "sulky_slime"},
			{"name": "explorer_only", "type": "bool", "value": true}]}`, 176*8, 56*8)
	tests := []struct {
		name    string
		opts    []Option
		enemies []string
	}{
		{name: "its only enemy is explorer_only, on Little Explorer", enemies: []string{explorerOnlySlime},
			opts: []Option{WithEnemies([]combat.EnemyDef{slimeDef}), WithPreset(combat.PresetLittleExplorer)}},
		{name: "it has no enemy objects"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var cleared []RoomCleared
			opts := append(tc.opts, WithRoomCleared(func(c RoomCleared) { cleared = append(cleared, c) }))
			s := newDenScene(t, opts, tc.enemies...)
			walkCheckingDoorOpen(t, s, geom.Vec{X: 1}, func(box geom.Rect) bool { return box.Min.X >= denClearOfDoor+16 })
			update(t, s, standFrame, 10)
			if denDoorLocked(s) {
				t.Errorf("critter standing inside at %v: door locked; want open", s.player.Pos)
			}
			if len(cleared) != 0 {
				t.Errorf("reported %v for a room with no spawned enemy; want nothing", cleared)
			}
		})
	}
}

func TestScene_InPeacefulModeALockingRoomWithASleepingEnemyNeverLocks(t *testing.T) {
	s := newDenScene(t, []Option{WithEnemies([]combat.EnemyDef{slimeDef}), WithPeaceful()},
		enemyObject(4, 176, 56, "sulky_slime"))
	if len(s.enemies) != 1 || !s.enemies[0].Asleep() || s.enemies[0].Defeated() {
		t.Fatalf("enemies %v; want one sleeping, undefeated slime", s.enemies)
	}

	walkCheckingDoorOpen(t, s, geom.Vec{X: 1}, func(box geom.Rect) bool { return box.Min.X >= denClearOfDoor+16 })
	update(t, s, standFrame, 10)
	if denDoorLocked(s) {
		t.Errorf("critter standing inside at %v: door locked; want open", s.player.Pos)
	}
}

// meadowObjects are the den map's objects with the room "meadow" in place of
// the den: the same area, but it does not lock its doors and has none.
const meadowObjects = `
		{"id": 1, "name": "start", "type": "player_spawn", "x": 448, "y": 352, "point": true},
		{"id": 2, "name": "meadow", "type": "room", "x": 640, "y": 0, "width": 896, "height": 512}`

// TestScene_ClearingARoomReportsItOnceAndChimesOnlyIfItLocked checks that a
// room reports RoomCleared once, on the tick its last enemy is defeated, and
// that only a room which locked plays room_lock, on the tick it locks, and
// room_unlock, on the tick it is cleared.
func TestScene_ClearingARoomReportsItOnceAndChimesOnlyIfItLocked(t *testing.T) {
	tests := []struct {
		name string
		want string
		// locks reports whether the room locks as the critter walks in, and
		// so chimes.
		locks bool
		// start builds the scene with opts and walks the critter where the
		// case needs it.
		start func(t *testing.T, opts []Option) *Scene
	}{
		{name: "a locking room the critter is locked in", want: "den", locks: true, start: func(t *testing.T, opts []Option) *Scene {
			s := newDenScene(t, opts, denSlimes...)
			walkIntoDen(t, s)
			return s
		}},
		{name: "a room that does not lock its doors", want: "meadow", start: func(t *testing.T, opts []Option) *Scene {
			objects := strings.Join(append([]string{meadowObjects}, denSlimes...), ",")
			load := mapsLoader(map[string][]byte{"meadow": roomMap(12, 4, "den", objects, denWalls)})
			s, err := NewScene(nil, load, "meadow", opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			return s
		}},
		{name: "a locking room with sleeping enemies, in Peaceful mode", want: "den", start: func(t *testing.T, opts []Option) *Scene {
			s := newDenScene(t, append(opts, WithPeaceful()), denSlimes...)
			for _, e := range s.enemies {
				if !e.Asleep() {
					t.Fatalf("enemy at %v awake in Peaceful mode; want asleep", e.Pos)
				}
			}
			return s
		}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var got []RoomCleared
			a := &recordingAudio{}
			s := tc.start(t, []Option{
				WithEnemies([]combat.EnemyDef{slimeDef}),
				WithRoomCleared(func(c RoomCleared) { got = append(got, c) }),
				WithAudio(a),
			})
			if len(s.enemies) != 2 {
				t.Fatalf("%d enemies in the room; want 2", len(s.enemies))
			}
			var lockChime, bothChimes []string
			if tc.locks {
				lockChime = []string{"room_lock"}
				bothChimes = []string{"room_lock", "room_unlock"}
			}
			if !slices.Equal(a.sounds, lockChime) {
				t.Fatalf("after the critter is in place: sounds played = %q; want %q", a.sounds, lockChime)
			}
			first, second := s.enemies[0], s.enemies[1]
			update(t, s, standFrame, 10)
			if !first.Hit(1) || !first.Defeated() {
				t.Fatal("the first slime was not defeated by a hit of 1")
			}
			update(t, s, standFrame, 10)
			if len(got) != 0 {
				t.Fatalf("after the first of two slimes is defeated: reported %v; want nothing", got)
			}
			if !slices.Equal(a.sounds, lockChime) {
				t.Fatalf("after the first of two slimes is defeated: sounds played = %q; want %q", a.sounds, lockChime)
			}
			if !second.Hit(1) || !second.Defeated() {
				t.Fatal("the second slime was not defeated by a hit of 1")
			}
			update(t, s, standFrame, 1)
			want := []RoomCleared{{Room: tc.want}}
			if !slices.Equal(got, want) {
				t.Fatalf("on the tick after the last slime is defeated: reported %v; want %v", got, want)
			}
			if !slices.Equal(a.sounds, bothChimes) {
				t.Fatalf("on the tick after the last slime is defeated: sounds played = %q; want %q", a.sounds, bothChimes)
			}
			update(t, s, standFrame, 120)
			if !slices.Equal(got, want) {
				t.Errorf("120 ticks later: reported %v; want only %v", got, want)
			}
			if !slices.Equal(a.sounds, bothChimes) {
				t.Errorf("120 ticks later: sounds played = %q; want only %q", a.sounds, bothChimes)
			}
		})
	}
}

// napNow takes the critter's petals, once it can be hurt again, and updates s
// for the tick it naps on, checking it wakes on that tick with full petals.
func napNow(t *testing.T, s *Scene) {
	t.Helper()
	for i := 0; s.health.Invulnerable(); i++ {
		if i == 120 {
			t.Fatal("critter still invulnerable after 120 ticks")
		}
		update(t, s, standFrame, 1)
	}
	if !s.health.Hit(s.health.Petals()) || !s.health.Napping() {
		t.Fatalf("taking all %d petals did not start a nap", s.health.Petals())
	}
	s.napAt = s.now()
	for tick := 0; s.health.Napping() && tick < 120; tick++ {
		update(t, s, standFrame, 1)
	}
	if s.health.Napping() || s.health.Petals() != 3 {
		t.Fatalf("after the nap: napping %v with %d petals; want awake with 3", s.health.Napping(), s.health.Petals())
	}
}

// checkEnemiesAtStart fails unless s's enemies are exactly undefeated ones at
// full hit points standing at starts, in order.
func checkEnemiesAtStart(t *testing.T, s *Scene, starts ...geom.Vec) {
	t.Helper()
	if len(s.enemies) != len(starts) {
		t.Fatalf("%d enemies in the scene; want %d, at %v", len(s.enemies), len(starts), starts)
	}
	for i, e := range s.enemies {
		if e.Pos != starts[i] || e.HP() != slimeDef.HP || e.Defeated() {
			t.Errorf("enemy %d: at %v, hp %d, defeated %v; want at %v, hp %d, not defeated",
				i, e.Pos, e.HP(), e.Defeated(), starts[i], slimeDef.HP)
		}
	}
}

// denSlimeStarts are where denSlimes stand.
var denSlimeStarts = []geom.Vec{{X: 176, Y: 16}, {X: 176, Y: 56}}

// denEntrance is where the critter starts on the den map.
var denEntrance = geom.Vec{X: 56, Y: 44}

func TestScene_ANapWakesTheCritterAtTheLastCheckpointItWalkedOnto(t *testing.T) {
	// The glade is 12x4 tiles with no walls. The critter starts at (24,40);
	// walking east it crosses checkpoint a, x 48-64 centred on (56,40), then
	// checkpoint b, x 128-144 centred on (136,40).
	glade := `
		{"id": 1, "name": "start", "type": "player_spawn", "x": 192, "y": 320, "point": true},
		{"id": 2, "name": "a", "type": "checkpoint", "x": 384, "y": 256, "width": 128, "height": 128},
		{"id": 3, "name": "b", "type": "checkpoint", "x": 1024, "y": 256, "width": 128, "height": 128}`
	s, err := NewScene(nil, mapsLoader(map[string][]byte{"glade": roomMap(12, 4, "meadow", glade, ``)}), "glade")
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	walkEastTo(t, s, 60)
	update(t, s, walkFrame(geom.Vec{X: 1}), 20) // past checkpoint a, short of b
	napNow(t, s)
	if want := (geom.Vec{X: 56, Y: 40}); s.player.Pos != want {
		t.Errorf("after touching checkpoint a: woke at %v; want at its centre %v", s.player.Pos, want)
	}

	walkEastTo(t, s, 140)
	napNow(t, s)
	if want := (geom.Vec{X: 136, Y: 40}); s.player.Pos != want {
		t.Errorf("after touching checkpoint b: woke at %v; want at its centre %v, replacing a", s.player.Pos, want)
	}
}

func TestScene_ANapInALockedRoomOpensItSilentlyAndItLocksAgainOnReentry(t *testing.T) {
	var cleared []RoomCleared
	a := &recordingAudio{}
	s := newDenScene(t, []Option{
		WithEnemies([]combat.EnemyDef{slimeDef}),
		WithRoomCleared(func(c RoomCleared) { cleared = append(cleared, c) }),
		WithAudio(a),
	}, denSlimes...)
	walkIntoDen(t, s)
	if !s.enemies[0].Hit(1) || !s.enemies[0].Defeated() {
		t.Fatal("the first slime was not defeated by a hit of 1")
	}
	update(t, s, standFrame, 10)

	napNow(t, s)
	if s.player.Pos != denEntrance {
		t.Errorf("woke at %v; want at the entrance %v", s.player.Pos, denEntrance)
	}
	if denDoorLocked(s) {
		t.Error("door locked after the nap; want open")
	}
	if want := []string{"room_lock"}; !slices.Equal(a.sounds, want) {
		t.Errorf("after the nap: sounds played = %q; want only %q, no room_unlock", a.sounds, want)
	}
	if len(cleared) != 0 {
		t.Errorf("after the nap: reported %v; want nothing", cleared)
	}
	checkEnemiesAtStart(t, s, denSlimeStarts...)

	// The room has its fresh slimes: it locks on entry and clears once both
	// are defeated.
	clearDen(t, s)
	if want := []string{"room_lock", "room_lock", "room_unlock"}; !slices.Equal(a.sounds, want) {
		t.Errorf("after walking back in and clearing the room: sounds played = %q; want %q", a.sounds, want)
	}
	if want := []RoomCleared{{Room: "den"}}; !slices.Equal(cleared, want) {
		t.Errorf("after clearing the room: reported %v; want %v", cleared, want)
	}
}

func TestScene_ARoomClearedBeforeANapStaysOpenAndEmptyWhileAnEnemyOutsideItComesBack(t *testing.T) {
	var cleared []RoomCleared
	a := &recordingAudio{}
	// A third slime stands west of the den at (8,8), 60 px from the
	// critter's start, out of its notice range.
	outsideStart := geom.Vec{X: 8, Y: 8}
	s := newDenScene(t, []Option{
		WithEnemies([]combat.EnemyDef{slimeDef}),
		WithRoomCleared(func(c RoomCleared) { cleared = append(cleared, c) }),
		WithAudio(a),
	}, append(slices.Clone(denSlimes), enemyObject(6, outsideStart.X, outsideStart.Y, "sulky_slime"))...)
	checkEnemiesAtStart(t, s, append(slices.Clone(denSlimeStarts), outsideStart)...)

	walkIntoDen(t, s)
	for i, e := range s.enemies {
		if !e.Hit(1) || !e.Defeated() {
			t.Fatalf("enemy %d was not defeated by a hit of 1", i)
		}
	}
	update(t, s, standFrame, 1)
	if denDoorLocked(s) {
		t.Fatal("door locked on the tick after the den's slimes are defeated; want open")
	}

	napNow(t, s)
	if denDoorLocked(s) {
		t.Error("door locked after the nap; want open")
	}
	checkEnemiesAtStart(t, s, outsideStart)

	walkCheckingDoorOpen(t, s, geom.Vec{X: 1}, func(box geom.Rect) bool { return box.Min.X >= denClearOfDoor+16 })
	update(t, s, standFrame, 10)
	if denDoorLocked(s) {
		t.Errorf("critter standing in the cleared den at %v: door locked; want open", s.player.Pos)
	}
	if want := []string{"room_lock", "room_unlock"}; !slices.Equal(a.sounds, want) {
		t.Errorf("sounds played = %q; want only %q, nothing after the nap", a.sounds, want)
	}
	if want := []RoomCleared{{Room: "den"}}; !slices.Equal(cleared, want) {
		t.Errorf("reported %v; want %v, once", cleared, want)
	}
}

func TestScene_LeavingTheMapForgetsItsCheckpointAndClearedRooms(t *testing.T) {
	// The den map gains checkpoint "sunflower" at x 32-48, y 32-48, which the
	// critter crosses walking west from its start, and a warp over x 0-16, y
	// 32-48 to the glade. The glade's warp at x 80-96 leads back to the den's
	// start; walking east from its spawn from_den at (56,40) enters it.
	den := strings.Join(append([]string{denObjects,
		`{"id": 6, "name": "sunflower", "type": "checkpoint", "x": 256, "y": 256, "width": 128, "height": 128}`,
		warpObject(7, 0, 2, "glade", "from_den"),
	}, denSlimes...), ",")
	glade := `{"id": 1, "name": "from_den", "type": "player_spawn", "x": 448, "y": 320, "point": true},` +
		warpObject(2, 5, 2, "den", "start")
	load := mapsLoader(map[string][]byte{
		"den":   roomMap(12, 4, "den", den, denWalls),
		"glade": roomMap(6, 4, "meadow", glade, ``),
	})
	s, err := NewScene(nil, load, "den", WithEnemies([]combat.EnemyDef{slimeDef}))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	clearDen(t, s)
	updateUntilMap(t, s, "glade", walkFrame(geom.Vec{X: -1}))

	napNow(t, s)
	if want := (geom.Vec{X: 56, Y: 40}); s.player.Pos != want {
		t.Errorf("nap on the glade: woke at %v; want at its entrance %v", s.player.Pos, want)
	}

	updateUntilMap(t, s, "den", walkFrame(geom.Vec{X: 1}))
	checkEnemiesAtStart(t, s, denSlimeStarts...)
	walkIntoDen(t, s)
	napNow(t, s)
	if s.player.Pos != denEntrance {
		t.Errorf("nap on the den map before touching its checkpoint again: woke at %v; want at the entrance %v", s.player.Pos, denEntrance)
	}
}
