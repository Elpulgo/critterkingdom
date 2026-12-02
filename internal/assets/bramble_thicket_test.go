package assets_test

import (
	"reflect"
	"sort"
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The Bramble Thicket, the second mini-dungeon: a shady but not dark map of
// four rooms walked in order, the entrance, a room that locks with Rolling
// Pinecones, a push-block puzzle room and the Bristlecone's room, with a
// mossy stump checkpoint in the passage before the boss.

// brambleThicket loads the embedded bramble_thicket map.
func brambleThicket(t *testing.T) *world.Map {
	t.Helper()
	m, err := assets.LoadMap("bramble_thicket")
	if err != nil {
		t.Fatalf("LoadMap(bramble_thicket): %v", err)
	}
	return m
}

func TestBrambleThicket_IsAShadyNotDarkMapOfFourRoomsOneThatLocksWithAPuzzleAndTheBristleconeInTheLast(t *testing.T) {
	m := brambleThicket(t)
	if m.Dark || m.Biome != "thicket" {
		t.Errorf("dark %v, biome %q; want a shady, not dark, thicket", m.Dark, m.Biome)
	}
	if _, ok := m.Spawn("from_woods"); !ok {
		t.Error("no player_spawn from_woods for the way in from the woods")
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
	if len(bosses) != 1 || bosses[0].BossID != "bristlecone" {
		t.Fatalf("bosses = %+v; want exactly one bristlecone", bosses)
	}
	if last := rooms[3]; !last.Rect.Contains(bosses[0].Pos) {
		t.Errorf("the Bristlecone at %v is outside the fourth room %s at %v", bosses[0].Pos, last.ID, last.Rect)
	}

	// One push-block puzzle: a block, a flower switch and a door, all with
	// the same puzzle id.
	kinds := make(map[string][]world.PieceKind)
	for _, p := range m.Puzzles() {
		if p.Puzzle != "" {
			kinds[p.Puzzle] = append(kinds[p.Puzzle], p.Kind)
		}
	}
	want := []world.PieceKind{world.PushBlock, world.FlowerSwitch, world.Door}
	found := false
	for _, k := range kinds {
		sort.Slice(k, func(i, j int) bool { return k[i] < k[j] })
		if reflect.DeepEqual(k, want) {
			found = true
		}
	}
	if !found {
		t.Errorf("puzzles = %v; want one with a push_block, a flower_switch and a door", kinds)
	}
}

func TestBrambleThicket_TheWayToTheCheckpointAndTheBristleconeOpensOnlyOnceTheBlockIsPushedOntoTheSwitch(t *testing.T) {
	m := brambleThicket(t)
	spawn, _ := m.Spawn("from_woods")
	from := cellAt(m, spawn)
	checkpoint := m.Checkpoints()[0]
	stump := cellAt(m, checkpoint.Min.Add(checkpoint.Max).Scale(0.5))
	bristlecone := cellAt(m, m.Bosses()[0].Pos)

	var block world.PuzzlePiece
	for _, p := range m.Puzzles() {
		if p.Kind == world.PushBlock {
			block = p
		}
	}
	b := world.NewBoard(m, world.BoardStart{})
	if _, ok := b.Walls().FindPath(from, stump); ok {
		t.Fatal("the checkpoint can be walked to with the puzzle door shut; want the puzzle in the way")
	}
	// The critter walks to the cell west of the block and pushes it east
	// twice, onto the switch.
	west := world.Cell{Col: block.Min.Col - 1, Row: block.Min.Row}
	if _, ok := b.Walls().FindPath(from, west); !ok {
		t.Fatalf("cell %v, west of the block, cannot be walked to from from_woods", west)
	}
	east := world.Cell{Col: block.Min.Col + 1, Row: block.Min.Row}
	if !b.Push(block.Min, entity.FacingRight) || !b.Push(east, entity.FacingRight) {
		t.Fatalf("the block on %v cannot be pushed east twice", block.Min)
	}
	if !b.Solved(block.Puzzle) {
		t.Fatalf("puzzle %s not solved with the block pushed two cells east", block.Puzzle)
	}
	for name, to := range map[string]world.Cell{"the checkpoint": stump, "the Bristlecone": bristlecone} {
		if _, ok := b.Walls().FindPath(from, to); !ok {
			t.Errorf("%s on %v cannot be walked to from from_woods with the puzzle solved", name, to)
		}
	}
}

// TestBrambleThicket_EverySolidCellCarriesVisibleDecorOrAboveSoNoWallIsBareGrass
// is scoped to the Thicket: a mechanical check that every collision cell is
// backed by a tree or bush so the rooms and their walls read visually, the
// same must-fix the Woods map had.
func TestBrambleThicket_EverySolidCellCarriesVisibleDecorOrAboveSoNoWallIsBareGrass(t *testing.T) {
	m := brambleThicket(t)
	decor := m.TileLayer("decor")
	above := m.TileLayer("above")
	if decor == nil || above == nil {
		t.Fatal("bramble_thicket has no decor or above tile layer")
	}
	bare := 0
	for row := 0; row < m.Rows; row++ {
		for col := 0; col < m.Cols; col++ {
			if !m.Collision.Solid(col, row) {
				continue
			}
			if decor.At(col, row) == 0 && above.At(col, row) == 0 {
				bare++
			}
		}
	}
	if bare != 0 {
		t.Errorf("%d solid cells have no decor or above tile; want every wall to carry a visible tree or bush, not bare grass", bare)
	}
}

// TestBrambleThicket_TheBristleconesRollMovesItAMeaningfulDistanceBeforeItSheds
// runs a Bristlecone through its own phase script against the real map's
// walls, so a roll clamped to almost nothing on its first tick is caught here
// rather than only by playing the game.
func TestBrambleThicket_TheBristleconesRollMovesItAMeaningfulDistanceBeforeItSheds(t *testing.T) {
	m := brambleThicket(t)
	marker := m.Bosses()[0].Pos
	for _, tc := range []struct {
		name          string
		start, target geom.Vec
	}{
		// A marker whose feet box overlaps a solid cell would clamp every
		// roll to zero. The critter stands just inside notice range to the
		// west, the side of the room's one doorway.
		{"the first roll from the map's marker", marker, marker.Add(geom.Vec{X: -50})},
		// Regression: parked flush against the west wall after an earlier
		// head-on roll, a roll aimed only 20 to 40 degrees into that wall,
		// toward a critter retreating to the doorway, must slide along it
		// rather than bump and shed on the spot.
		{"a roll angled into a wall it sits flush against", geom.Vec{X: 562, Y: 181}, geom.Vec{X: 528, Y: 128}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			now := time.Duration(0)
			clock := func() time.Duration { return now }
			b := entity.NewBristlecone(tc.start, clock, combat.PresetExplorer)
			b.SetWalls(m.Collision)
			area := geom.Rect{Max: m.Size()}

			const tick = 16 * time.Millisecond
			shed := false
			for i := 0; i < 500 && !shed; i++ {
				now += tick
				b.Update(tc.target, area)
				shed = b.Stage() == combat.BristleconeShed
			}
			if !shed {
				t.Fatalf("the Bristlecone at %v never reached BristleconeShed within %v; want it to roll toward %v and then shed", tc.start, now, tc.target)
			}
			if d := b.Pos.Sub(tc.start).Len(); d < 40 {
				t.Errorf("a roll from %v toward %v moved it %.1f px before it shed its pinecones; want at least 40 px, not an immediate bump", tc.start, tc.target, d)
			}
		})
	}
}
