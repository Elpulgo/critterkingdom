package assets_test

import (
	"reflect"
	"sort"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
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

	b := world.NewBoard(m, world.BoardStart{})
	if _, ok := b.Walls().FindPath(from, stones); ok {
		t.Fatal("the checkpoint can be walked to with the puzzle door shut; want the puzzle in the way")
	}
	for _, s := range steps {
		if !b.Step(s.Min) {
			t.Fatalf("Step(%v) = false; want true, stepping on tile %d in order", s.Min, s.ObjectID)
		}
	}
	if !b.Solved(steps[0].Puzzle) {
		t.Fatalf("puzzle %s not solved with all three steps pressed in order", steps[0].Puzzle)
	}
	for name, to := range map[string]world.Cell{"the checkpoint": stones, "the Crab": crab} {
		if _, ok := b.Walls().FindPath(from, to); !ok {
			t.Errorf("%s on %v cannot be walked to from from_pebble_beach with the puzzle solved", name, to)
		}
	}
}

func TestShellGrotto_AStepOutOfOrderReleasesThePressedTilesAndKeepsTheDoorShut(t *testing.T) {
	m := shellGrotto(t)
	var steps []world.PuzzlePiece
	for _, p := range m.Puzzles() {
		if p.Kind == world.StepTile {
			steps = append(steps, p)
		}
	}
	sort.Slice(steps, func(i, j int) bool { return steps[i].Order < steps[j].Order })

	b := world.NewBoard(m, world.BoardStart{})
	if !b.Step(steps[0].Min) {
		t.Fatalf("Step(%v) = false; want true, the first tile in order", steps[0].Min)
	}
	// Pressing the third tile before the second is wrong order: it releases
	// the first tile instead of solving the puzzle.
	if !b.Step(steps[2].Min) {
		t.Fatalf("Step(%v) = false; want true, a tile with one", steps[2].Min)
	}
	if b.Pressed(steps[0].ObjectID) {
		t.Error("the first tile is still pressed after a wrong-order step; want it released")
	}
	if b.Solved(steps[0].Puzzle) {
		t.Error("the puzzle is solved after a wrong-order step; want it unsolved")
	}
}

func TestShellGrotto_TheCheckpointIsInThePassageNextToTheBossRoomWhereTheCrabCannotSeeTheDoorway(t *testing.T) {
	m := shellGrotto(t)
	rooms := m.Rooms()
	bossRoom := rooms[3].Rect
	checkpoint := m.Checkpoints()[0]
	if rectGap(checkpoint, bossRoom) == 0 {
		t.Errorf("the checkpoint at %v touches the boss room at %v; want it outside, before the boss", checkpoint, bossRoom)
	}
	near := rectGap(checkpoint, bossRoom)
	for _, r := range rooms {
		for _, d := range r.Doors {
			if g := rectGap(d, bossRoom); g <= near {
				t.Errorf("a door of %s at %v is %v from the boss room, no farther than the checkpoint's %v; want the checkpoint last before the boss", r.ID, d, g, near)
			}
		}
	}

	// The critter enters the boss room on its open edge cells beside open
	// ground outside it. The Crab must not notice it there, so its script
	// starts only once the critter has walked in.
	crab := m.Bosses()[0].Pos
	inside := func(c world.Cell) bool {
		return bossRoom.Contains(cellCentre(m, c.Col, c.Row))
	}
	open := func(c world.Cell) bool {
		return c.Col >= 0 && c.Col < m.Cols && c.Row >= 0 && c.Row < m.Rows && !m.Collision.Solid(c.Col, c.Row)
	}
	doorway := 0
	for row := 0; row < m.Rows; row++ {
		for col := 0; col < m.Cols; col++ {
			c := world.Cell{Col: col, Row: row}
			if !inside(c) || !open(c) {
				continue
			}
			for _, d := range []world.Cell{{Col: 1}, {Col: -1}, {Row: 1}, {Row: -1}} {
				out := world.Cell{Col: col + d.Col, Row: row + d.Row}
				if inside(out) || !open(out) {
					continue
				}
				doorway++
				cell := geom.Rect{
					Min: geom.Vec{X: float64(col) * m.TileSize, Y: float64(row) * m.TileSize},
					Max: geom.Vec{X: float64(col+1) * m.TileSize, Y: float64(row+1) * m.TileSize},
				}
				if gap := rectGap(geom.Rect{Min: crab, Max: crab}, cell); gap <= combat.CrabNoticeRange {
					t.Errorf("the Crab at %v is %.1f from doorway cell %v, within its notice range %v", crab, gap, c, combat.CrabNoticeRange)
				}
			}
		}
	}
	if doorway == 0 {
		t.Fatal("the boss room has no doorway cell; want a way in")
	}
}

func TestShellGrotto_TheLockingRoomLocksOnEntryAndItsDoorsOpenOnceItsEnemiesAreDefeated(t *testing.T) {
	defs, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	m := shellGrotto(t)
	var locking world.Room
	for _, r := range m.Rooms() {
		if r.LocksDoors {
			locking = r
		}
	}
	if locking.ID == "" {
		t.Fatal("no locking room in the grotto")
	}

	audio := &caveRecorder{}
	var cleared []string
	defeated := 0
	s, err := world.NewScene(nil, assets.LoadMap, "shell_grotto",
		world.WithEnemies(defs),
		world.WithAudio(audio),
		world.WithRoomCleared(func(c world.RoomCleared) { cleared = append(cleared, c.Room) }),
		world.WithEnemyDefeated(func(combat.EnemyDefeated) { defeated++ }),
		// The step-tile puzzle is solved already, so its door is open;
		// solving it is checked separately, on the board above.
		world.WithPuzzles(func(string, string) bool { return true }, nil),
	)
	if err != nil {
		t.Fatalf("NewScene(shell_grotto): %v", err)
	}

	// Walk wholly inside the locking room, clear of its two doors.
	in := geom.Vec{X: (locking.Rect.Min.X + locking.Rect.Max.X) / 2, Y: (locking.Rect.Min.Y + locking.Rect.Max.Y) / 2}
	walkTo(t, s, in, 1200)
	if got := audio.count("room_lock"); got != 1 {
		t.Fatalf("inside %s: %d lock chimes; want 1, its doors locked", locking.ID, got)
	}

	// Peaceful mode puts the room's enemies to sleep where they stand,
	// still in the locked room; the critter then taps each one and swings
	// at it until it is defeated.
	s.SetPeaceful(true)
	before := defeated
	enemies := 0
	for _, e := range m.Enemies() {
		if !locking.Rect.Contains(e.Pos) {
			continue
		}
		enemies++
		tap := e.Pos.Sub(geom.Vec{Y: 4})
		caveTick(t, s, engine.Input{Pointing: true, Point: tap.Sub(s.ViewRect().Min)})
		for tick := 0; defeated == before; tick++ {
			if tick == 600 {
				t.Fatalf("%s at %v not defeated 600 ticks after it was tapped; critter at %v", e.EnemyID, e.Pos, s.PlayerPos())
			}
			caveTick(t, s, engine.Input{})
		}
		before = defeated
		// The swing that defeated it plays out before the next tap.
		for range 30 {
			caveTick(t, s, engine.Input{})
		}
	}
	if enemies != 2 {
		t.Fatalf("%d enemies in the locking room; want 2, the Sulky Slime and the Grumpy Mushroom", enemies)
	}
	caveTick(t, s, engine.Input{})
	s.SetPeaceful(false)
	if got := defeated; got != enemies {
		t.Errorf("after the locking room: %d enemies defeated; want %d", got, enemies)
	}
	if got := audio.count("room_unlock"); got != 1 {
		t.Errorf("locking room cleared: %d unlock chimes; want 1", got)
	}
	if want := []string{locking.ID}; !reflect.DeepEqual(cleared, want) {
		t.Errorf("rooms cleared = %v; want %v", cleared, want)
	}

	// The far door is open again: the critter walks out through it.
	checkpoint := m.Checkpoints()[0]
	target := checkpoint.Min.Add(checkpoint.Max).Scale(0.5)
	walkTo(t, s, target, 1200)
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
