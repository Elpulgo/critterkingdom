package assets_test

import (
	"math"
	"reflect"
	"sort"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The Glow Cave, the first mini-dungeon: a dark map of five rooms walked in
// order, the entrance, a slime room that locks, a push-block puzzle, a
// thistle room that locks and the Grub's room, with a sunflower in the
// passage before the Grub.

// glowCave loads the embedded glow_cave map.
func glowCave(t *testing.T) *world.Map {
	t.Helper()
	m, err := assets.LoadMap("glow_cave")
	if err != nil {
		t.Fatalf("LoadMap(glow_cave): %v", err)
	}
	return m
}

// cellAt returns the cell of m under the world point p.
func cellAt(m *world.Map, p geom.Vec) world.Cell {
	return world.Cell{Col: int(math.Floor(p.X / m.TileSize)), Row: int(math.Floor(p.Y / m.TileSize))}
}

// rectGap returns the shortest distance between the rectangles a and b, 0
// when they touch or overlap.
func rectGap(a, b geom.Rect) float64 {
	dx := math.Max(0, math.Max(a.Min.X-b.Max.X, b.Min.X-a.Max.X))
	dy := math.Max(0, math.Max(a.Min.Y-b.Max.Y, b.Min.Y-a.Max.Y))
	return math.Hypot(dx, dy)
}

func TestGlowCave_IsADarkCaveOfFiveRoomsTwoThatLockWithAPuzzleACheckpointAndTheGrubInTheLast(t *testing.T) {
	m := glowCave(t)
	if !m.Dark || m.Biome != "cave" || m.Music != "cave" {
		t.Errorf("dark %v, biome %q, music %q; want a dark cave playing the cave loop", m.Dark, m.Biome, m.Music)
	}
	if _, ok := m.Spawn("from_meadow"); !ok {
		t.Error("no player_spawn from_meadow for the way in from the meadow")
	}

	rooms := m.Rooms()
	if len(rooms) != 5 {
		t.Fatalf("%d rooms; want 5", len(rooms))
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
	if len(locking) != 2 {
		t.Errorf("rooms that lock = %v; want exactly two", locking)
	}
	if n := len(m.Checkpoints()); n != 1 {
		t.Errorf("%d checkpoints; want one sunflower", n)
	}

	bosses := m.Bosses()
	if len(bosses) != 1 || bosses[0].BossID != "grumbling_grub" {
		t.Fatalf("bosses = %+v; want exactly one grumbling_grub", bosses)
	}
	if last := rooms[4]; !last.Rect.Contains(bosses[0].Pos) {
		t.Errorf("the Grub at %v is outside the fifth room %s at %v", bosses[0].Pos, last.ID, last.Rect)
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

func TestGlowCave_EachLockingRoomKeepsAnEnemyOnLittleExplorerAndTheEntranceHasNone(t *testing.T) {
	m := glowCave(t)
	rooms := m.Rooms()
	entrance := rooms[0]
	if spawn, _ := m.Spawn("from_meadow"); !entrance.Rect.Contains(spawn) {
		t.Fatalf("spawn from_meadow at %v is outside the first room %s at %v; want the first room to be the entrance", spawn, entrance.ID, entrance.Rect)
	}

	kinds := make(map[string]bool)
	kept := make(map[string]int)
	for _, e := range m.Enemies() {
		kinds[e.EnemyID] = true
		if entrance.Rect.Contains(e.Pos) {
			t.Errorf("%s (object %d) stands in the entrance room; want the entrance calm", e.EnemyID, e.ObjectID)
		}
		for _, r := range rooms {
			if r.Rect.Contains(e.Pos) && !e.ExplorerOnly {
				kept[r.ID]++
			}
		}
	}
	for _, r := range rooms {
		if r.LocksDoors && kept[r.ID] == 0 {
			t.Errorf("locking room %s has no enemy without explorer_only, so on Little Explorer it never locks or clears", r.ID)
		}
	}
	for _, id := range []string{"sulky_slime", "thistle_beast", "grumpy_mushroom"} {
		if !kinds[id] {
			t.Errorf("no %s in the cave; want all three enemy kinds", id)
		}
	}
}

func TestGlowCave_TheWayToTheSunflowerAndTheGrubOpensOnlyOnceTheBlockIsPushedOntoTheSwitch(t *testing.T) {
	m := glowCave(t)
	spawn, _ := m.Spawn("from_meadow")
	from := cellAt(m, spawn)
	checkpoint := m.Checkpoints()[0]
	sunflower := cellAt(m, checkpoint.Min.Add(checkpoint.Max).Scale(0.5))
	grub := cellAt(m, m.Bosses()[0].Pos)

	var block world.PuzzlePiece
	for _, p := range m.Puzzles() {
		if p.Kind == world.PushBlock {
			block = p
		}
	}
	b := world.NewBoard(m, world.BoardStart{})
	if _, ok := b.Walls().FindPath(from, sunflower); ok {
		t.Fatal("the sunflower can be walked to with the puzzle door shut; want the puzzle in the way")
	}
	// The critter walks to the cell west of the block and pushes it east
	// twice, onto the switch.
	west := world.Cell{Col: block.Min.Col - 1, Row: block.Min.Row}
	if _, ok := b.Walls().FindPath(from, west); !ok {
		t.Fatalf("cell %v, west of the block, cannot be walked to from from_meadow", west)
	}
	east := world.Cell{Col: block.Min.Col + 1, Row: block.Min.Row}
	if !b.Push(block.Min, entity.FacingRight) || !b.Push(east, entity.FacingRight) {
		t.Fatalf("the block on %v cannot be pushed east twice", block.Min)
	}
	if !b.Solved(block.Puzzle) {
		t.Fatalf("puzzle %s not solved with the block pushed two cells east", block.Puzzle)
	}
	for name, to := range map[string]world.Cell{"the sunflower": sunflower, "the Grub": grub} {
		if _, ok := b.Walls().FindPath(from, to); !ok {
			t.Errorf("%s on %v cannot be walked to from from_meadow with the puzzle solved", name, to)
		}
	}
}

func TestGlowCave_TheSunflowerIsInThePassageNextToTheBossRoomWhereTheGrubCannotSeeTheDoorway(t *testing.T) {
	m := glowCave(t)
	rooms := m.Rooms()
	bossRoom := rooms[4].Rect
	checkpoint := m.Checkpoints()[0]
	if rectGap(checkpoint, bossRoom) == 0 {
		t.Errorf("the sunflower at %v touches the boss room at %v; want it outside, before the boss", checkpoint, bossRoom)
	}
	near := rectGap(checkpoint, bossRoom)
	for _, r := range rooms {
		for _, d := range r.Doors {
			if g := rectGap(d, bossRoom); g <= near {
				t.Errorf("a door of %s at %v is %v from the boss room, no farther than the sunflower's %v; want the sunflower last before the boss", r.ID, d, g, near)
			}
		}
	}

	// The critter enters the boss room on its open edge cells beside open
	// ground outside it. The Grub must not notice it there, so its script
	// starts only once the critter has walked in.
	grub := m.Bosses()[0].Pos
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
				if gap := rectGap(geom.Rect{Min: grub, Max: grub}, cell); gap <= combat.GrubNoticeRange {
					t.Errorf("the Grub at %v is %.1f from doorway cell %v, within its notice range %v", grub, gap, c, combat.GrubNoticeRange)
				}
			}
		}
	}
	if doorway == 0 {
		t.Fatal("the boss room has no doorway cell; want a way in")
	}
}

// caveView is wide and tall enough for the whole cave, so the camera stays
// at the map's top-left corner.
var caveView = engine.View{Scale: 1, W: 832, H: 400}

// caveRecorder records the sound effects a scene plays.
type caveRecorder struct {
	sounds []string
}

func (r *caveRecorder) SetMusic(string)       {}
func (r *caveRecorder) Tick(float64, bool)    {}
func (r *caveRecorder) PlaySound(name string) { r.sounds = append(r.sounds, name) }

// count returns how many times the sound effect name was played.
func (r *caveRecorder) count(name string) (n int) {
	for _, s := range r.sounds {
		if s == name {
			n++
		}
	}
	return n
}

// caveTick runs one 1/60 s tick of s with in.
func caveTick(t *testing.T, s *world.Scene, in engine.Input) {
	t.Helper()
	if err := s.Update(engine.Frame{Input: in, View: caveView, DT: 1.0 / 60}); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

// walkTo walks the critter to the world point to by holding the pointer on
// it, as a child's finger does, so the scene plans the route round the
// walls. It fails when the critter is not there after maxTicks.
func walkTo(t *testing.T, s *world.Scene, to geom.Vec, maxTicks int) {
	t.Helper()
	for range maxTicks {
		if s.PlayerPos().Sub(to).Len() < 1 {
			caveTick(t, s, engine.Input{})
			return
		}
		caveTick(t, s, engine.Input{Pointing: true, Point: to.Sub(s.ViewRect().Min)})
	}
	t.Fatalf("critter at %v after %d ticks walking to %v", s.PlayerPos(), maxTicks, to)
}

// cellCentre returns the world point in the middle of cell (col, row) of m.
func cellCentre(m *world.Map, col, row int) geom.Vec {
	return geom.Vec{X: (float64(col) + 0.5) * m.TileSize, Y: (float64(row) + 0.5) * m.TileSize}
}

func TestGlowCave_EachLockingRoomLocksOnEntryAndItsDoorsOpenOnceItsEnemiesAreDefeated(t *testing.T) {
	defs, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	m := glowCave(t)
	rooms := make(map[string]world.Room)
	for _, r := range m.Rooms() {
		rooms[r.ID] = r
	}
	// Where the critter walks to inside each locking room, just in from the
	// door it comes in by: wholly inside, clear of the doors and out of
	// every enemy's notice. After the thistle room it walks on to the
	// sunflower, through the room's far door.
	steps := []struct {
		room string
		in   geom.Vec
	}{
		{room: "slime_room", in: cellCentre(m, 8, 8)},
		{room: "thistle_room", in: cellCentre(m, 24, 15)},
	}
	checkpoint := m.Checkpoints()[0]
	sunflower := checkpoint.Min.Add(checkpoint.Max).Scale(0.5)

	tests := []struct {
		name   string
		preset combat.Preset
		// perRoom is how many enemies each locking room spawns.
		perRoom int
	}{
		{name: "Explorer", preset: combat.PresetExplorer, perRoom: 2},
		{name: "Little Explorer", preset: combat.PresetLittleExplorer, perRoom: 1},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			audio := &caveRecorder{}
			var cleared []string
			defeated := 0
			s, err := world.NewScene(nil, assets.LoadMap, "glow_cave",
				world.WithEnemies(defs),
				world.WithPreset(tc.preset),
				world.WithAudio(audio),
				world.WithRoomCleared(func(c world.RoomCleared) { cleared = append(cleared, c.Room) }),
				world.WithEnemyDefeated(func(combat.EnemyDefeated) { defeated++ }),
				// The block puzzle is solved already, so its door is open;
				// solving it is checked on the board above.
				world.WithPuzzles(func(string, string) bool { return true }, nil),
			)
			if err != nil {
				t.Fatalf("NewScene(glow_cave): %v", err)
			}

			for i, step := range steps {
				walkTo(t, s, step.in, 1200)
				if got := audio.count("room_lock"); got != i+1 {
					t.Fatalf("inside %s: %d lock chimes; want %d, its doors locked", step.room, got, i+1)
				}
				// Peaceful mode puts the room's enemies to sleep where they
				// stand, still in the locked room; the critter then taps
				// each one and swings at it until it is defeated.
				s.SetPeaceful(true)
				before := defeated
				for _, e := range m.Enemies() {
					if !rooms[step.room].Rect.Contains(e.Pos) || (e.ExplorerOnly && tc.preset == combat.PresetLittleExplorer) {
						continue
					}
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
				caveTick(t, s, engine.Input{})
				s.SetPeaceful(false)
				if got := defeated; got != (i+1)*tc.perRoom {
					t.Errorf("after %s: %d enemies defeated; want %d, %d a room", step.room, got, (i+1)*tc.perRoom, tc.perRoom)
				}
				if got := audio.count("room_unlock"); got != i+1 {
					t.Errorf("%s cleared: %d unlock chimes; want %d", step.room, got, i+1)
				}
			}
			if want := []string{"slime_room", "thistle_room"}; !reflect.DeepEqual(cleared, want) {
				t.Errorf("rooms cleared = %v; want %v", cleared, want)
			}
			// Both rooms' far doors are open again: the critter walks out
			// through them to the sunflower.
			walkTo(t, s, sunflower, 600)
		})
	}
}

func TestGlowCave_NappingAfterTouchingTheSunflowerWakesAtItAndNotWhereTheCritterCameIn(t *testing.T) {
	defs, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	m := glowCave(t)
	checkpoint := m.Checkpoints()[0]
	sunflower := checkpoint.Min.Add(checkpoint.Max).Scale(0.5)
	// The critter comes in in the passage between the sunflower and the
	// boss room, so without the sunflower it would wake there.
	start := cellCentre(m, 35, 17)
	s, err := world.NewScene(nil, assets.LoadMap, "glow_cave", world.WithEnemies(defs), world.WithStartAt(start))
	if err != nil {
		t.Fatalf("NewScene(glow_cave): %v", err)
	}
	if s.PlayerPos() != start || checkpoint.Contains(start) {
		t.Fatalf("critter starts at %v; want %v, off the sunflower at %v", s.PlayerPos(), start, checkpoint)
	}

	walkTo(t, s, sunflower, 300)
	// It walks up to the Grub and stands still until the Grub has taken its
	// last petal and its nap is over.
	grub := m.Bosses()[0].Pos
	walkTo(t, s, grub.Sub(geom.Vec{X: 48}), 600)
	for tick := 0; ; tick++ {
		if tick == 6000 {
			t.Fatalf("no nap after 6000 ticks standing by the Grub; critter at %v", s.PlayerPos())
		}
		before := s.PlayerPos()
		caveTick(t, s, engine.Input{})
		if s.PlayerPos().Sub(before).Len() > 32 {
			break
		}
	}
	if got := s.PlayerPos(); got != sunflower {
		t.Errorf("woke at %v; want at the sunflower %v", got, sunflower)
	}
}
