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
	// A corridor of four open cells, (1,1) to (4,1), with a dead end going
	// south from (2,1); 96x64 world pixels like the view, so the camera
	// stays at 0,0. Every spawn puts the critter's box flush against the
	// west side of the block 2, so each tick steered east is a tick stopped
	// by it. 18 ticks at 60 a second are 0.3 s.
	corridor := []string{
		"######",
		"#....#",
		"##.###",
		"##.###",
	}
	east := walkFrame(geom.Vec{X: 1})
	steps := func(parts ...[]engine.Frame) []engine.Frame { return slices.Concat(parts...) }
	tests := []struct {
		name     string
		spawnX   float64
		blockCol int
		// below puts the block 3 on (2,2), right under the critter, and the
		// critter's box flush against it too.
		below   bool
		frames  []engine.Frame
		wantCol int
	}{
		{"steered against it for 0.3 s", 42, 3, false, repeat(18, east), 4},
		{"steered against it for less than 0.3 s", 42, 3, false, repeat(17, east), 3},
		{"let go for a tick before 0.3 s", 42, 3, false,
			steps(repeat(10, east), repeat(1, standFrame), repeat(10, east)), 3},
		{"turned away for a tick before 0.3 s", 42, 3, false,
			steps(repeat(10, east), repeat(1, walkFrame(geom.Vec{Y: -1})), repeat(10, east)), 3},
		// Neither block moves: 10 ticks against each is less than 0.3 s.
		{"turned to the other block it stands against before 0.3 s", 42, 3, true,
			steps(repeat(10, east), repeat(10, walkFrame(geom.Vec{Y: 1}))), 3},
		// The pointer lies on the block. The critter first walks 2 px back to
		// the middle of its cell, where the route ends, and then stands
		// there pointed into the block.
		{"a held pointer leading into it", 42, 3, false, repeat(30, pointFrame(true, geom.Vec{X: 56, Y: 24})), 4},
		// After the first push the critter walks 16 px in 14 ticks to catch
		// up, and is then stopped by the block for another 18.
		{"steered on, one tick short of a second 0.3 s against it", 26, 2, false, repeat(49, east), 3},
		{"steered on for a second 0.3 s against it", 26, 2, false, repeat(50, east), 4},
		{"standing against a wall, steered against it for 2 s", 58, 4, false, repeat(120, east), 4},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			objs := []string{spawnAt(tt.spawnX, 30), cellObject(2, "push_block", tt.blockCol, 1)}
			if tt.below {
				objs = []string{spawnAt(tt.spawnX, 32), objs[1], cellObject(3, "push_block", 2, 2)}
			}
			load := mapLoader(map[string][]byte{"room": pictureMap(corridor, objs...)})
			s, err := NewScene(nil, load, "room")
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			run(t, s, tt.frames...)

			checkBlock(t, s.board, 2, Cell{tt.wantCol, 1})
			if tt.below {
				checkBlock(t, s.board, 3, Cell{2, 2})
			}
			if right, blockLeft := s.player.Box().Max.X, float64(tt.wantCol*16); right > blockLeft+1e-9 {
				t.Errorf("critter's box reaches x %v; want it never into the block's cell, which starts at x %v", right, blockLeft)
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
