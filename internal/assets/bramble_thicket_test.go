package assets_test

import (
	"reflect"
	"sort"
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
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

func TestBrambleThicket_TheCheckpointIsInThePassageNextToTheBossRoomWhereTheBristleconeCannotSeeTheDoorway(t *testing.T) {
	m := brambleThicket(t)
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
	// ground outside it. The Bristlecone must not notice it there, so its
	// script starts only once the critter has walked in.
	bristlecone := m.Bosses()[0].Pos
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
				if gap := rectGap(geom.Rect{Min: bristlecone, Max: bristlecone}, cell); gap <= combat.BristleconeNoticeRange {
					t.Errorf("the Bristlecone at %v is %.1f from doorway cell %v, within its notice range %v", bristlecone, gap, c, combat.BristleconeNoticeRange)
				}
			}
		}
	}
	if doorway == 0 {
		t.Fatal("the boss room has no doorway cell; want a way in")
	}
}

func TestBrambleThicket_TheLockingRoomLocksOnEntryAndItsDoorsOpenOnceItsPineconesAreDefeated(t *testing.T) {
	defs, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	m := brambleThicket(t)
	var locking world.Room
	for _, r := range m.Rooms() {
		if r.LocksDoors {
			locking = r
		}
	}
	if locking.ID == "" {
		t.Fatal("no locking room in the thicket")
	}

	audio := &caveRecorder{}
	var cleared []string
	defeated := 0
	s, err := world.NewScene(nil, assets.LoadMap, "bramble_thicket",
		world.WithEnemies(defs),
		world.WithAudio(audio),
		world.WithRoomCleared(func(c world.RoomCleared) { cleared = append(cleared, c.Room) }),
		world.WithEnemyDefeated(func(combat.EnemyDefeated) { defeated++ }),
		// The block puzzle is solved already, so its door is open; solving
		// it is checked separately, on the board above.
		world.WithPuzzles(func(string, string) bool { return true }, nil),
	)
	if err != nil {
		t.Fatalf("NewScene(bramble_thicket): %v", err)
	}

	// Walk wholly inside the locking room, clear of its two doors.
	in := geom.Vec{X: (locking.Rect.Min.X + locking.Rect.Max.X) / 2, Y: (locking.Rect.Min.Y + locking.Rect.Max.Y) / 2}
	walkTo(t, s, in, 1200)
	if got := audio.count("room_lock"); got != 1 {
		t.Fatalf("inside %s: %d lock chimes; want 1, its doors locked", locking.ID, got)
	}

	// Peaceful mode puts the room's pinecones to sleep where they stand,
	// still in the locked room; the critter then taps each one and swings
	// at it until it is defeated.
	s.SetPeaceful(true)
	before := defeated
	pinecones := 0
	for _, e := range m.Enemies() {
		if !locking.Rect.Contains(e.Pos) {
			continue
		}
		pinecones++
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
	if pinecones == 0 {
		t.Fatal("the locking room has no enemy; want Rolling Pinecones to defeat")
	}
	caveTick(t, s, engine.Input{})
	s.SetPeaceful(false)
	if got := defeated; got != pinecones {
		t.Errorf("after the locking room: %d enemies defeated; want %d", got, pinecones)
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

// TestBrambleThicket_TheBristleconesFirstRollMovesItAMeaningfulDistanceBeforeItSheds
// runs the real map's Bristlecone through its own phase script and walls, so
// a marker placed with its feet box already overlapping a solid cell (the
// roll is clamped to zero on the very first tick, every time) is caught here
// rather than only by playing the game.
func TestBrambleThicket_TheBristleconesFirstRollMovesItAMeaningfulDistanceBeforeItSheds(t *testing.T) {
	m := brambleThicket(t)
	boss := m.Bosses()[0]

	now := time.Duration(0)
	clock := func() time.Duration { return now }
	b := entity.NewBristlecone(boss.Pos, clock, combat.PresetExplorer)
	b.SetWalls(m.Collision)
	start := b.Pos

	// A critter just inside the Bristlecone's notice range, to its west: the
	// side its room's one doorway is on.
	target := start.Add(geom.Vec{X: -50})
	area := geom.Rect{Max: m.Size()}

	const tick = 16 * time.Millisecond
	shed := false
	for i := 0; i < 500 && !shed; i++ {
		now += tick
		b.Update(target, area)
		shed = b.Stage() == combat.BristleconeShed
	}
	if !shed {
		t.Fatalf("the Bristlecone at %v never reached BristleconeShed within %v; want it to roll toward %v and then shed", start, now, target)
	}
	if d := b.Pos.Sub(start).Len(); d < 40 {
		t.Errorf("the Bristlecone's first roll moved it %.1f px from %v before it shed its pinecones; want at least 40 px toward the critter, not an immediate bump", d, start)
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

// TestBrambleThicket_ARollAngledIntoAWallItSitsFlushAgainstStillSlidesTowardTheDoorway
// is the regression for a Bristlecone already parked flush against the real
// map's west wall after an earlier head-on roll: a later roll aimed only 20
// to 40 degrees into that wall, toward a critter retreating to the room's
// doorway, must still slide a meaningful distance rather than bump and shed
// on the spot.
func TestBrambleThicket_ARollAngledIntoAWallItSitsFlushAgainstStillSlidesTowardTheDoorway(t *testing.T) {
	m := brambleThicket(t)

	now := time.Duration(0)
	clock := func() time.Duration { return now }
	start := geom.Vec{X: 562, Y: 181}
	b := entity.NewBristlecone(start, clock, combat.PresetExplorer)
	b.SetWalls(m.Collision)

	target := geom.Vec{X: 528, Y: 128}
	area := geom.Rect{Max: m.Size()}

	const tick = 16 * time.Millisecond
	shed := false
	for i := 0; i < 500 && !shed; i++ {
		now += tick
		b.Update(target, area)
		shed = b.Stage() == combat.BristleconeShed
	}
	if !shed {
		t.Fatalf("the Bristlecone at %v never reached BristleconeShed within %v; want it to roll toward %v and then shed", start, now, target)
	}
	if d := b.Pos.Sub(start).Len(); d < 40 {
		t.Errorf("a roll from %v toward %v, 20 to 40 degrees into the wall it already sits flush against, moved only %.1f px before it shed its pinecones; want at least 40 px, sliding toward the doorway rather than bumping at once", start, target, d)
	}
}
