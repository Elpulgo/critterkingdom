package assets_test

import (
	"reflect"
	"sort"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The Roots, the fourth mini-dungeon: a not-dark map of four rooms walked in
// order, the entrance, a push-block puzzle room, a key-under-pot room and
// Queen Grumblebee's room, with a root knot checkpoint in the passage before
// the boss.

// treeRoots loads the embedded tree_roots map.
func treeRoots(t *testing.T) *world.Map {
	t.Helper()
	m, err := assets.LoadMap("tree_roots")
	if err != nil {
		t.Fatalf("LoadMap(tree_roots): %v", err)
	}
	return m
}

func TestTreeRoots_IsANotDarkMapOfFourRoomsWithTheQueenInTheLast(t *testing.T) {
	m := treeRoots(t)
	if m.Dark || m.Biome != "roots" || m.Music != "cave" {
		t.Errorf("dark %v, biome %q, music %q; want a not-dark roots map playing the cave loop", m.Dark, m.Biome, m.Music)
	}
	if _, ok := m.Spawn("from_village"); !ok {
		t.Error("no player_spawn from_village for the way in from the village")
	}

	rooms := m.Rooms()
	if len(rooms) != 4 {
		t.Fatalf("%d rooms; want 4", len(rooms))
	}
	for _, r := range rooms {
		if r.LocksDoors {
			t.Errorf("room %s locks doors; want no enemy-locked room in the Roots, only the push-block and key-under-pot puzzles", r.ID)
		}
	}
	if n := len(m.Checkpoints()); n != 1 {
		t.Errorf("%d checkpoints; want one", n)
	}

	bosses := m.Bosses()
	if len(bosses) != 1 || bosses[0].BossID != "queen_grumblebee" {
		t.Fatalf("bosses = %+v; want exactly one queen_grumblebee", bosses)
	}
	if last := rooms[3]; !last.Rect.Contains(bosses[0].Pos) {
		t.Errorf("the Queen at %v is outside the fourth room %s at %v", bosses[0].Pos, last.ID, last.Rect)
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

	// One key-under-pot: a pot holding a key and a key door, neither tied to
	// a puzzle id.
	var pots, keyDoors int
	for _, p := range m.Puzzles() {
		switch {
		case p.Kind == world.Pot && p.Holds == "key":
			pots++
		case p.Kind == world.Door && p.Key:
			keyDoors++
		}
	}
	if pots != 1 {
		t.Errorf("%d pots holding a key; want 1", pots)
	}
	if keyDoors != 1 {
		t.Errorf("%d key doors; want 1", keyDoors)
	}
}

// TestTreeRoots_NoEnemyNoticesTheCritterArrivingFromTheVillage checks that
// every Rolling Pinecone and Buzzy Bee in the Roots starts out of its own
// notice range of the from_village spawn, so none of them attacks a critter
// that has just walked in.
func TestTreeRoots_NoEnemyNoticesTheCritterArrivingFromTheVillage(t *testing.T) {
	m := treeRoots(t)
	spawn, ok := m.Spawn("from_village")
	if !ok {
		t.Fatal("no player_spawn from_village")
	}
	notice := map[string]float64{
		"rolling_pinecone": combat.RollNoticeRange,
		"buzzy_bee":        combat.FlyWaveNoticeRange,
	}
	enemies := m.Enemies()
	if len(enemies) == 0 {
		t.Fatal("the Roots has no enemies; want Rolling Pinecones and Buzzy Bees")
	}
	for _, e := range enemies {
		r, ok := notice[e.EnemyID]
		if !ok {
			t.Fatalf("enemy object %d (%s) has no known notice range for this test", e.ObjectID, e.EnemyID)
		}
		if d := e.Pos.Sub(spawn).Len(); d <= r {
			t.Errorf("%s (object %d) at %v is %.1f from the from_village spawn, within its notice range %v", e.EnemyID, e.ObjectID, e.Pos, d, r)
		}
	}
}

func TestTreeRoots_TheWayPastThePushBlockOpensOnlyOnceTheBlockIsOnTheSwitch(t *testing.T) {
	m := treeRoots(t)
	spawn, _ := m.Spawn("from_village")
	from := cellAt(m, spawn)

	var block world.PuzzlePiece
	for _, p := range m.Puzzles() {
		if p.Kind == world.PushBlock {
			block = p
		}
	}
	var pot world.PuzzlePiece
	for _, p := range m.Puzzles() {
		if p.Kind == world.Pot {
			pot = p
		}
	}
	// besidePot is the cell beside the standing pot: the pot's own cell is
	// solid while it stands, so the critter walks beside it, not onto it.
	besidePot := world.Cell{Col: pot.Min.Col - 1, Row: pot.Min.Row}

	b := world.NewBoard(m, world.BoardStart{})
	if _, ok := b.Walls().FindPath(from, besidePot); ok {
		t.Fatal("the key-pot room can be walked to with the push-block door shut; want the puzzle in the way")
	}

	// The critter walks to the cell west of the block and pushes it east
	// twice, onto the switch.
	west := world.Cell{Col: block.Min.Col - 1, Row: block.Min.Row}
	if _, ok := b.Walls().FindPath(from, west); !ok {
		t.Fatalf("cell %v, west of the block, cannot be walked to from from_village", west)
	}
	east := world.Cell{Col: block.Min.Col + 1, Row: block.Min.Row}
	if !b.Push(block.Min, entity.FacingRight) || !b.Push(east, entity.FacingRight) {
		t.Fatalf("the block on %v cannot be pushed east twice", block.Min)
	}
	if !b.Solved(block.Puzzle) {
		t.Fatalf("puzzle %s not solved with the block pushed two cells east", block.Puzzle)
	}
	if _, ok := b.Walls().FindPath(from, besidePot); !ok {
		t.Error("the key-pot room cannot be walked to from from_village with the push-block puzzle solved")
	}
}

func TestTreeRoots_TheWayToTheCheckpointAndTheQueenOpensOnlyOnceTheKeyFromThePotUnlocksTheDoor(t *testing.T) {
	m := treeRoots(t)
	spawn, _ := m.Spawn("from_village")
	from := cellAt(m, spawn)
	checkpoint := m.Checkpoints()[0]
	rootKnot := cellAt(m, checkpoint.Min.Add(checkpoint.Max).Scale(0.5))
	queen := cellAt(m, m.Bosses()[0].Pos)

	var pot, keyDoor world.PuzzlePiece
	for _, p := range m.Puzzles() {
		switch {
		case p.Kind == world.Pot:
			pot = p
		case p.Kind == world.Door && p.Key:
			keyDoor = p
		}
	}

	// Solve the push-block puzzle first so the key-pot room is reachable.
	b := world.NewBoard(m, world.BoardStart{})
	var block world.PuzzlePiece
	for _, p := range m.Puzzles() {
		if p.Kind == world.PushBlock {
			block = p
		}
	}
	east := world.Cell{Col: block.Min.Col + 1, Row: block.Min.Row}
	if !b.Push(block.Min, entity.FacingRight) || !b.Push(east, entity.FacingRight) {
		t.Fatalf("the block on %v cannot be pushed east twice", block.Min)
	}

	if _, ok := b.Walls().FindPath(from, rootKnot); ok {
		t.Fatal("the checkpoint can be walked to with the key door shut; want the key door in the way")
	}

	holds, ok := b.Lift(pot.ObjectID)
	if !ok {
		t.Fatalf("pot %d cannot be lifted", pot.ObjectID)
	}
	if holds != "key" {
		t.Fatalf("the pot held %q; want a key", holds)
	}
	if !b.Unlock(keyDoor.ObjectID) {
		t.Fatalf("door %d is not a key door", keyDoor.ObjectID)
	}
	for name, to := range map[string]world.Cell{"the checkpoint": rootKnot, "the Queen": queen} {
		if _, ok := b.Walls().FindPath(from, to); !ok {
			t.Errorf("%s on %v cannot be walked to from from_village with the key door unlocked", name, to)
		}
	}
}

func TestTreeRoots_TheCheckpointIsInThePassageNextToTheBossRoomWhereTheQueenCannotSeeTheDoorway(t *testing.T) {
	m := treeRoots(t)
	rooms := m.Rooms()
	bossRoom := rooms[3].Rect
	checkpoint := m.Checkpoints()[0]
	if rectGap(checkpoint, bossRoom) == 0 {
		t.Errorf("the checkpoint at %v touches the boss room at %v; want it outside, before the boss", checkpoint, bossRoom)
	}

	// The critter enters the boss room on its open edge cells beside open
	// ground outside it. The Queen must not notice it there, so her script
	// starts only once the critter has walked in.
	queen := m.Bosses()[0].Pos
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
				if gap := rectGap(geom.Rect{Min: queen, Max: queen}, cell); gap <= combat.QueenNoticeRange {
					t.Errorf("the Queen at %v is %.1f from doorway cell %v, within her notice range %v", queen, gap, c, combat.QueenNoticeRange)
				}
			}
		}
	}
	if doorway == 0 {
		t.Fatal("the boss room has no doorway cell; want a way in")
	}
}
