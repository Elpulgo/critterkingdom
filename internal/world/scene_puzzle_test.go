package world

import (
	"fmt"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// spawnAt returns the first player_spawn, named start, with the critter's
// feet at the world pixel x, y.
func spawnAt(x, y float64) string {
	return fmt.Sprintf(`{"id": 1, "name": "start", "type": "player_spawn", "x": %v, "y": %v, "point": true}`,
		x*tiledScale, y*tiledScale)
}

// solve is one call of the onSolved sink of WithPuzzles.
type solve struct {
	Map, ID string
}

// solveRecorder is the session side of WithPuzzles as the game wires it: a
// puzzle is solved once it has been reported solved.
type solveRecorder struct {
	got []solve
}

func (r *solveRecorder) solved(mapName, puzzleID string) bool {
	return slices.Contains(r.got, solve{mapName, puzzleID})
}

func (r *solveRecorder) onSolved(mapName, puzzleID string) {
	r.got = append(r.got, solve{mapName, puzzleID})
}

func TestScene_WalkingIntoABlockForThreeTenthsOfASecondPushesItOneCellUnlessAWallIsBehindIt(t *testing.T) {
	// Two open rows, (1,1) to (4,2), with a dead end going south from
	// (2,2); 96x64 world pixels like the view, so the camera stays at 0,0.
	// Every spawn puts the critter's 12x10 feet box flush against a side of
	// the block 2, so each tick steered into it is a tick stopped by it. 18
	// ticks at 60 a second are 0.3 s.
	room := []string{
		"######",
		"#....#",
		"#....#",
		"##.###",
	}
	east := walkFrame(geom.Vec{X: 1})
	south := walkFrame(geom.Vec{Y: 1})
	steps := func(parts ...[]engine.Frame) []engine.Frame { return slices.Concat(parts...) }
	tests := []struct {
		name   string
		spawn  geom.Vec // the critter's feet
		block  Cell     // where the block 2 starts
		frames []engine.Frame
		want   Cell // where the block 2 ends
		// below puts the block 3 on (2,2), right under the critter, and the
		// critter's box flush against it too.
		below bool
	}{
		{"steered against it for 0.3 s", geom.Vec{X: 42, Y: 30}, Cell{3, 1}, repeat(18, east), Cell{4, 1}, false},
		{"steered against it for less than 0.3 s", geom.Vec{X: 42, Y: 30}, Cell{3, 1}, repeat(17, east), Cell{3, 1}, false},
		{"let go for a tick before 0.3 s", geom.Vec{X: 42, Y: 30}, Cell{3, 1},
			steps(repeat(10, east), repeat(1, standFrame), repeat(10, east)), Cell{3, 1}, false},
		{"turned away for a tick before 0.3 s", geom.Vec{X: 42, Y: 30}, Cell{3, 1},
			steps(repeat(10, east), repeat(1, walkFrame(geom.Vec{Y: -1})), repeat(10, east)), Cell{3, 1}, false},
		// Neither block moves: 10 ticks against each is less than 0.3 s.
		{"turned to the other block it stands against before 0.3 s", geom.Vec{X: 42, Y: 32}, Cell{3, 1},
			steps(repeat(10, east), repeat(10, south)), Cell{3, 1}, true},
		// The pointer lies on the block. The critter first walks 2 px back to
		// the middle of its cell, where the route ends, and then stands
		// there pointed into the block.
		{"a held pointer leading into it", geom.Vec{X: 42, Y: 30}, Cell{3, 1},
			repeat(30, pointFrame(true, geom.Vec{X: 56, Y: 24})), Cell{4, 1}, false},
		// After the first push the critter walks 16 px in 14 ticks to catch
		// up, and is then stopped by the block for another 18.
		{"steered on, one tick short of a second 0.3 s against it", geom.Vec{X: 26, Y: 30}, Cell{2, 1},
			repeat(49, east), Cell{3, 1}, false},
		{"steered on for a second 0.3 s against it", geom.Vec{X: 26, Y: 30}, Cell{2, 1},
			repeat(50, east), Cell{4, 1}, false},
		{"standing against a wall, steered against it for 2 s", geom.Vec{X: 58, Y: 30}, Cell{4, 1},
			repeat(120, east), Cell{4, 1}, false},
		// The box (y 26 to 36) overlaps rows 1 and 2 and its middle is in
		// row 1: the block in row 2 is what stops it.
		{"steered against it with the box's middle in the row above it", geom.Vec{X: 42, Y: 36}, Cell{3, 2},
			repeat(18, east), Cell{4, 2}, false},
		// The box (y 30 to 40) overlaps rows 1 and 2 and its middle is in
		// row 2: the block in row 1 is what stops it.
		{"steered against it with the box's middle in the row below it", geom.Vec{X: 42, Y: 40}, Cell{3, 1},
			repeat(18, east), Cell{4, 1}, false},
		// The box (y 44 to 54) overlaps the row of the block and the dead
		// end below it: the wall on (3,3) stops it too, so a push would not
		// free its way.
		{"steered against it while a wall beside it stops the critter too", geom.Vec{X: 42, Y: 54}, Cell{3, 2},
			repeat(30, east), Cell{3, 2}, false},
		// The box (x 22 to 34) overlaps columns 1 and 2 and its middle is in
		// column 1: the block in column 2 is what stops it going south.
		{"steered down against it with the box's middle in the column beside it", geom.Vec{X: 28, Y: 32}, Cell{2, 2},
			repeat(18, south), Cell{2, 3}, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			objs := []string{spawnAt(tt.spawn.X, tt.spawn.Y), cellObject(2, "push_block", tt.block.Col, tt.block.Row)}
			if tt.below {
				objs = append(objs, cellObject(3, "push_block", 2, 2))
			}
			load := mapLoader(map[string][]byte{"room": pictureMap(room, objs...)})
			s, err := NewScene(nil, load, "room")
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			run(t, s, tt.frames...)

			checkBlock(t, s.board, 2, tt.want)
			if tt.below {
				checkBlock(t, s.board, 3, Cell{2, 2})
			}
			box := s.player.Box()
			cell := geom.Rect{
				Min: geom.Vec{X: float64(tt.want.Col * 16), Y: float64(tt.want.Row * 16)},
				Max: geom.Vec{X: float64(tt.want.Col*16 + 16), Y: float64(tt.want.Row*16 + 16)},
			}
			if box.Max.X > cell.Min.X+1e-9 && box.Min.X < cell.Max.X-1e-9 &&
				box.Max.Y > cell.Min.Y+1e-9 && box.Min.Y < cell.Max.Y-1e-9 {
				t.Errorf("critter's box %v reaches into the block's cell %v; want it never there", box, cell)
			}
		})
	}
}

func TestScene_PawingTheBlockOntoTheSwitchTellsTheSolvedSinkOnceAndOpensTheDoorToWalkThrough(t *testing.T) {
	// The critter's box stands flush against the block 2 on (2,1), with the
	// switch 3 on (3,1) behind it. The door 4 closes (4,2), the east end of
	// the lower row.
	load := mapLoader(map[string][]byte{
		"room": pictureMap([]string{
			"######",
			"#....#",
			"#....#",
			"######",
		},
			spawnAt(26, 30),
			cellObject(2, "push_block", 2, 1),
			cellObject(3, "flower_switch", 3, 1, strProp("puzzle", "gate")),
			cellObject(4, "door", 4, 2, strProp("puzzle", "gate")),
		),
	})
	var rec solveRecorder
	s, err := NewScene(nil, load, "room", WithPuzzles(rec.solved, rec.onSolved))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	// One tick steered east turns the critter towards the block; the block
	// stops it.
	run(t, s, walkFrame(geom.Vec{X: 1}))
	pressPaw(t, s)
	checkBlock(t, s.board, 2, Cell{3, 1})
	if h := s.player.HopHeight(); h != 0 || s.greet != 0 {
		t.Errorf("hop height %v, greeting %v s left after the paw pushed the block; want no hop", h, s.greet)
	}
	want := []solve{{"room", "gate"}}
	if !slices.Equal(rec.got, want) {
		t.Fatalf("solved sink got %v after pawing the block onto the switch; want %v", rec.got, want)
	}

	// The block is still within reach: a second paw pushes it off the
	// switch, which solves nothing new.
	standStill(t, s, 1)
	pressPaw(t, s)
	checkBlock(t, s.board, 2, Cell{4, 1})
	run(t, s, repeat(20, walkFrame(geom.Vec{Y: 1}))...)
	walkEastTo(t, s, 72)

	if !slices.Equal(rec.got, want) {
		t.Errorf("solved sink got %v after pushing the block off again; want only %v", rec.got, want)
	}
	if c := s.standingCell(); c != (Cell{4, 2}) {
		t.Errorf("critter stands in %v; want in the door's cell (4,2)", c)
	}
}

func TestScene_ReenteringTheMapStartsAnUnsolvedRoomOverAndKeepsARememberedRoomSolved(t *testing.T) {
	// The critter starts on (3,1) facing down. Below it the block 3 stands
	// on (3,2) above the switch 4 of puzzle "right"; west of it the block 5
	// on (2,1) is two cells from the switch 6 of puzzle "left". Door 7
	// opens for "left", door 8 for "right". A warp on (5,1) leads to the
	// village, whose warp leads back to start.
	puzzles := pictureMap([]string{
		"......",
		"......",
		"......",
		"......",
		"......",
	},
		spawnAt(56, 30),
		cellObject(3, "push_block", 3, 2, strProp("puzzle", "right")),
		cellObject(4, "flower_switch", 3, 3, strProp("puzzle", "right")),
		cellObject(5, "push_block", 2, 1, strProp("puzzle", "left")),
		cellObject(6, "flower_switch", 0, 1, strProp("puzzle", "left")),
		cellObject(7, "door", 0, 4, strProp("puzzle", "left")),
		cellObject(8, "door", 5, 4, strProp("puzzle", "right")),
		warpObject(9, 5, 1, "village", "start"),
	)
	tests := []struct {
		name    string
		reenter func(t *testing.T, s *Scene)
	}{
		{"by a warp", func(t *testing.T, s *Scene) {
			updateUntilMap(t, s, "village", walkFrame(geom.Vec{X: 1}))
			updateUntilMap(t, s, "puzzles", walkFrame(geom.Vec{X: 1}))
		}},
		{"by waking from a nap", func(t *testing.T, s *Scene) {
			// Losing every petal at once, as an enemy's last hit would.
			s.health.Hit(s.health.Max())
			standStill(t, s, 1)
			if s.health.Petals() != s.health.Max() {
				t.Fatalf("%d petals after the hit; want a nap that woke with full petals", s.health.Petals())
			}
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			load := mapLoader(map[string][]byte{
				"puzzles": puzzles,
				"village": roomMap(6, 4, "village", villageStart+`,`+warpObject(2, 4, 2, "puzzles", "start"), ``),
			})
			var rec solveRecorder
			s, err := NewScene(nil, load, "puzzles", WithPuzzles(rec.solved, rec.onSolved))
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			pressPaw(t, s)                        // block 3 onto its switch
			run(t, s, walkFrame(geom.Vec{X: -1})) // face west
			pressPaw(t, s)                        // block 5 one cell towards its switch
			checkBlock(t, s.board, 5, Cell{1, 1})
			want := []solve{{"puzzles", "right"}}
			if !slices.Equal(rec.got, want) {
				t.Fatalf("solved sink got %v before re-entering; want %v", rec.got, want)
			}

			tt.reenter(t, s)

			checkBlock(t, s.board, 5, Cell{2, 1})
			checkBlock(t, s.board, 3, Cell{3, 3})
			if s.board.DoorOpen(7) || !s.board.DoorOpen(8) {
				t.Errorf("door of the unsolved room open %v, door of the remembered room open %v; want false, true",
					s.board.DoorOpen(7), s.board.DoorOpen(8))
			}
			if !slices.Equal(rec.got, want) {
				t.Errorf("solved sink got %v after re-entering; want only %v", rec.got, want)
			}
		})
	}
}

func TestScene_PawingTheMushroomsInOrderOpensTheDoorAndAWrongOnePutsThemOut(t *testing.T) {
	// The critter's feet are at (40,46), in the cell (2,2). Around it stand
	// the mushroom 2 (order 1) above, 3 (order 2) to the west and 4 (order
	// 3) to the east; the door 5 on (4,3) opens for "shrooms". Facing one
	// way, only the mushroom that way is in reach in front.
	room := pictureMap([]string{
		"######",
		"#....#",
		"#....#",
		"#....#",
		"######",
	},
		spawnAt(40, 46),
		cellObject(2, "mushroom", 2, 1, strProp("puzzle", "shrooms"), numProp("order", 1), strProp("colour", "red")),
		cellObject(3, "mushroom", 1, 2, strProp("puzzle", "shrooms"), numProp("order", 2), strProp("colour", "blue")),
		cellObject(4, "mushroom", 3, 2, strProp("puzzle", "shrooms"), numProp("order", 3), strProp("colour", "yellow")),
		cellObject(5, "door", 4, 3, strProp("puzzle", "shrooms")),
	)
	up, west, east := geom.Vec{Y: -1}, geom.Vec{X: -1}, geom.Vec{X: 1}
	tests := []struct {
		name     string
		facings  []geom.Vec // the critter turns this way for a tick, then paws
		wantLit  []bool     // mushrooms 2, 3 and 4
		wantOpen bool
		want     []solve
	}{
		{"in the painting's order", []geom.Vec{up, west, east}, []bool{true, true, true}, true, []solve{{"room", "shrooms"}}},
		{"the third before the second", []geom.Vec{up, east}, []bool{false, false, false}, false, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var rec solveRecorder
			s, err := NewScene(nil, mapLoader(map[string][]byte{"room": room}), "room", WithPuzzles(rec.solved, rec.onSolved))
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			for _, dir := range tt.facings {
				run(t, s, walkFrame(dir))
				pressPaw(t, s)
				if h := s.player.HopHeight(); h != 0 || s.greet != 0 {
					t.Errorf("hop height %v, greeting %v s left after pawing a mushroom; want no hop", h, s.greet)
				}
			}

			got := []bool{s.board.Lit(2), s.board.Lit(3), s.board.Lit(4)}
			if !slices.Equal(got, tt.wantLit) {
				t.Errorf("mushrooms 2, 3, 4 lit %v; want %v", got, tt.wantLit)
			}
			if s.board.DoorOpen(5) != tt.wantOpen {
				t.Errorf("door open %v; want %v", s.board.DoorOpen(5), tt.wantOpen)
			}
			if !slices.Equal(rec.got, tt.want) {
				t.Errorf("solved sink got %v; want %v", rec.got, tt.want)
			}
		})
	}
}

func TestScene_WalkingOverTheStepTilesInOrderSolvesTheRoomAndStandingOnATileDoesNotPressItTwice(t *testing.T) {
	// One open row, entered at the feet x spawnX; the tiles 2, 3 and 4
	// (orders 1, 2, 3) lie on (2,1), (3,1) and (4,1), and the door 5 below
	// the middle one opens for "steps". 60 ticks of walking is 72 px, more
	// than the 64 px from the middle of one end cell to the other.
	room := func(spawnX float64) []byte {
		return pictureMap([]string{
			"#######",
			"#.....#",
			"###.###",
		},
			spawnAt(spawnX, 30),
			cellObject(2, "step_tile", 2, 1, strProp("puzzle", "steps"), numProp("order", 1)),
			cellObject(3, "step_tile", 3, 1, strProp("puzzle", "steps"), numProp("order", 2)),
			cellObject(4, "step_tile", 4, 1, strProp("puzzle", "steps"), numProp("order", 3)),
			cellObject(5, "door", 3, 2, strProp("puzzle", "steps")),
		)
	}
	east, west := walkFrame(geom.Vec{X: 1}), walkFrame(geom.Vec{X: -1})
	tests := []struct {
		name        string
		spawnX      float64
		frames      []engine.Frame
		wantPressed []bool // tiles 2, 3 and 4
		want        []solve
	}{
		// 45 ticks take the feet from x 24 to 78, onto the last tile: it
		// is pressed on the way on, not on the way off.
		{"walked east onto the last tile, in order", 24, repeat(45, east),
			[]bool{true, true, true}, []solve{{"room", "steps"}}},
		// 30 ticks take the feet from x 24 to 60, on the second tile; a
		// second press of it would release the first two.
		{"walked over east, standing on the second tile for a second on the way", 24,
			slices.Concat(repeat(30, east), repeat(60, standFrame), repeat(30, east)),
			[]bool{true, true, true}, []solve{{"room", "steps"}}},
		// The third, then the second: each wrong, so only the first, last
		// stepped on, stays pressed as a fresh start.
		{"walked over west, in reverse order", 88, repeat(60, west),
			[]bool{true, false, false}, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			load := mapLoader(map[string][]byte{"room": room(tt.spawnX)})
			var rec solveRecorder
			s, err := NewScene(nil, load, "room", WithPuzzles(rec.solved, rec.onSolved))
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			run(t, s, tt.frames...)

			got := []bool{s.board.Pressed(2), s.board.Pressed(3), s.board.Pressed(4)}
			if !slices.Equal(got, tt.wantPressed) {
				t.Errorf("tiles 2, 3, 4 pressed %v; want %v", got, tt.wantPressed)
			}
			if open := s.board.DoorOpen(5); open != (tt.want != nil) {
				t.Errorf("door open %v; want %v", open, tt.want != nil)
			}
			if !slices.Equal(rec.got, tt.want) {
				t.Errorf("solved sink got %v; want %v", rec.got, tt.want)
			}
		})
	}
}
