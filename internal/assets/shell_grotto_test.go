package assets_test

import (
	"reflect"
	"sort"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The Shell Grotto, the third mini-dungeon: a dark map of four rooms walked
// in order, the entrance, a room that locks with a Sulky Slime and a Grumpy
// Mushroom, a step-tile puzzle over a shallow-water room and the Cranky
// Crab's room, with a checkpoint in the passage before the boss.

// shellGrotto loads the embedded shell_grotto map.
func shellGrotto(t *testing.T) *world.Map {
	t.Helper()
	m, err := assets.LoadMap("shell_grotto")
	if err != nil {
		t.Fatalf("LoadMap(shell_grotto): %v", err)
	}
	return m
}

func TestShellGrotto_IsADarkMapOfFourRoomsOneThatLocksWithAPuzzleAndTheCrabInTheLast(t *testing.T) {
	m := shellGrotto(t)
	if !m.Dark || m.Biome != "grotto" || m.Music != "cave" {
		t.Errorf("dark %v, biome %q, music %q; want a dark grotto playing the cave loop", m.Dark, m.Biome, m.Music)
	}
	if _, ok := m.Spawn("from_pebble_beach"); !ok {
		t.Error("no player_spawn from_pebble_beach for the way in from Pebble Beach")
	}

	rooms := m.Rooms()
	if len(rooms) != 4 {
		t.Fatalf("%d rooms; want 4", len(rooms))
	}
	var locking []string
	for _, r := range rooms {
		if r.LocksDoors {
			locking = append(locking, r.ID)
			if len(r.Doors) == 0 {
				t.Errorf("room %s locks but has no room_door", r.ID)
			}
		}
	}
	if len(locking) != 1 {
		t.Errorf("rooms that lock = %v; want exactly one", locking)
	}
	if n := len(m.Checkpoints()); n != 1 {
		t.Errorf("%d checkpoints; want one", n)
	}

	bosses := m.Bosses()
	if len(bosses) != 1 || bosses[0].BossID != "cranky_crab" {
		t.Fatalf("bosses = %+v; want exactly one cranky_crab", bosses)
	}
	if last := rooms[3]; !last.Rect.Contains(bosses[0].Pos) {
		t.Errorf("the Crab at %v is outside the fourth room %s at %v", bosses[0].Pos, last.ID, last.Rect)
	}

	// One step-tile puzzle: three tiles and a door, all with the same
	// puzzle id.
	kinds := make(map[string][]world.PieceKind)
	for _, p := range m.Puzzles() {
		if p.Puzzle != "" {
			kinds[p.Puzzle] = append(kinds[p.Puzzle], p.Kind)
		}
	}
	want := []world.PieceKind{world.StepTile, world.StepTile, world.StepTile, world.Door}
	found := false
	for _, k := range kinds {
		sort.Slice(k, func(i, j int) bool { return k[i] < k[j] })
		if reflect.DeepEqual(k, want) {
			found = true
		}
	}
	if !found {
		t.Errorf("puzzles = %v; want one with three step_tile and a door", kinds)
	}
}

func TestShellGrotto_TheLockingRoomHoldsASulkySlimeAndAGrumpyMushroomAndTheEntranceHasNoEnemy(t *testing.T) {
	m := shellGrotto(t)
	rooms := m.Rooms()
	entrance := rooms[0]
	if spawn, _ := m.Spawn("from_pebble_beach"); !entrance.Rect.Contains(spawn) {
		t.Fatalf("spawn from_pebble_beach at %v is outside the first room %s at %v; want the first room to be the entrance", spawn, entrance.ID, entrance.Rect)
	}

	var locking world.Room
	for _, r := range rooms {
		if r.LocksDoors {
			locking = r
		}
	}
	if locking.ID == "" {
		t.Fatal("no locking room in the grotto")
	}

	kinds := make(map[string]bool)
	for _, e := range m.Enemies() {
		kinds[e.EnemyID] = true
		if entrance.Rect.Contains(e.Pos) {
			t.Errorf("%s (object %d) stands in the entrance room; want the entrance calm", e.EnemyID, e.ObjectID)
		}
		if !locking.Rect.Contains(e.Pos) {
			t.Errorf("%s (object %d) at %v stands outside the locking room %v; want every enemy kept there", e.EnemyID, e.ObjectID, e.Pos, locking.Rect)
		}
	}
	for _, id := range []string{"sulky_slime", "grumpy_mushroom"} {
		if !kinds[id] {
			t.Errorf("no %s in the grotto; want both reused enemy kinds", id)
		}
	}
}

// TestShellGrotto_GroundTileTypesMatchWhatTheCellShouldRender guards against
// the ground layer carrying the wrong tile type: a solid cell must render as
// the grotto's rock wall, not a house roof, and an open cell outside the
// step room must not render as open water, so the step room reads as its own
// distinct shallow-water room.
func TestShellGrotto_GroundTileTypesMatchWhatTheCellShouldRender(t *testing.T) {
	m := shellGrotto(t)
	ground := m.TileLayer("ground")
	if ground == nil {
		t.Fatal("shell_grotto has no ground tile layer")
	}
	var stepRoom geom.Rect
	for _, r := range m.Rooms() {
		if r.ID == "step_room" {
			stepRoom = r.Rect
		}
	}
	if stepRoom == (geom.Rect{}) {
		t.Fatal("no step_room in the grotto")
	}

	isWater := func(tileType string) bool {
		return tileType == "water_1" || tileType == "water_2" || tileType == "water_3"
	}

	for _, tc := range []struct {
		name  string
		match func(col, row int) bool
		check func(t *testing.T, col, row int, tileType string)
	}{
		{
			name:  "solid cells render as the rock wall, not a roof",
			match: func(col, row int) bool { return m.Collision.Solid(col, row) },
			check: func(t *testing.T, col, row int, tileType string) {
				if tileType != "wall" {
					t.Errorf("solid cell (%d,%d) is ground type %q; want \"wall\"", col, row, tileType)
				}
			},
		},
		{
			name: "open cells outside the step room are not water",
			match: func(col, row int) bool {
				return !m.Collision.Solid(col, row) && !stepRoom.Contains(cellCentre(m, col, row))
			},
			check: func(t *testing.T, col, row int, tileType string) {
				if isWater(tileType) {
					t.Errorf("open cell (%d,%d) outside step_room is ground type %q; want dry floor", col, row, tileType)
				}
			},
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			checked := 0
			for row := 0; row < m.Rows; row++ {
				for col := 0; col < m.Cols; col++ {
					if !tc.match(col, row) {
						continue
					}
					tile, ok := m.Tile(ground.At(col, row))
					if !ok {
						t.Fatalf("cell (%d,%d): no ground tile", col, row)
					}
					checked++
					tc.check(t, col, row, tile.Type)
				}
			}
			if checked == 0 {
				t.Fatal("no matching cells found; test cannot fail")
			}
		})
	}
}

func TestShellGrotto_TheWayToTheCheckpointAndTheCrabOpensOnlyOnceTheStepsArePressedInOrder(t *testing.T) {
	m := shellGrotto(t)
	spawn, _ := m.Spawn("from_pebble_beach")
	from := cellAt(m, spawn)
	checkpoint := m.Checkpoints()[0]
	stones := cellAt(m, checkpoint.Min.Add(checkpoint.Max).Scale(0.5))
	crab := cellAt(m, m.Bosses()[0].Pos)

	var steps []world.PuzzlePiece
	for _, p := range m.Puzzles() {
		if p.Kind == world.StepTile {
			steps = append(steps, p)
		}
	}
	if len(steps) != 3 {
		t.Fatalf("%d step tiles; want 3", len(steps))
	}
	sort.Slice(steps, func(i, j int) bool { return steps[i].Order < steps[j].Order })

	for _, tc := range []struct {
		name string
		// presses are indexes into the step tiles sorted by their order.
		presses []int
		opens   bool
	}{
		{"no step pressed", nil, false},
		{"all three in order", []int{0, 1, 2}, true},
		// The third before the second releases the first, so the second
		// is then out of order too.
		{"the third before the second", []int{0, 2, 1}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			b := world.NewBoard(m, world.BoardStart{})
			for _, i := range tc.presses {
				if !b.Step(steps[i].Min) {
					t.Fatalf("Step(%v) = false; want true, a cell with step tile %d", steps[i].Min, steps[i].ObjectID)
				}
			}
			if got := b.Solved(steps[0].Puzzle); got != tc.opens {
				t.Fatalf("puzzle %s solved = %v; want %v", steps[0].Puzzle, got, tc.opens)
			}
			for name, to := range map[string]world.Cell{"the checkpoint": stones, "the Crab": crab} {
				if _, ok := b.Walls().FindPath(from, to); ok != tc.opens {
					t.Errorf("%s on %v reachable from from_pebble_beach = %v; want %v", name, to, ok, tc.opens)
				}
			}
		})
	}
}
