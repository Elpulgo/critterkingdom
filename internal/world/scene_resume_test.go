package world

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

func TestScene_AResumedSceneStartsAtTheSavedPositionWithoutAnnouncingTheArea(t *testing.T) {
	var entered []string
	s, err := NewScene(nil, sceneLoader("house", "from_village"), "village",
		WithStartAt(geom.Vec{X: 40, Y: 40}),
		WithAreaEntered(func(mapName string) { entered = append(entered, mapName) }))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	if name, pos := s.Position(); name != "village" || pos != (geom.Vec{X: 40, Y: 40}) {
		t.Errorf("Position() = %q, %v; want village, 40,40", name, pos)
	}
	if len(entered) != 0 {
		t.Errorf("areas entered after resuming = %q; want none", entered)
	}

	// The village's warp lies east of 40,40 and leads to the house's
	// from_village spawn at 24,28.
	updateUntilMap(t, s, "house", walkFrame(geom.Vec{X: 1}))

	if name, pos := s.Position(); name != "house" || pos != (geom.Vec{X: 24, Y: 28}) {
		t.Errorf("Position() after the warp = %q, %v; want house, 24,28", name, pos)
	}
	if want := []string{"house"}; !slices.Equal(entered, want) {
		t.Errorf("areas entered after the warp = %q; want %q", entered, want)
	}

	// Walking east in the 80-wide house stops at its edge, 74,28.
	run(t, s, repeat(60, walkFrame(geom.Vec{X: 1}))...)
	if name, pos := s.Position(); name != "house" || pos != (geom.Vec{X: 74, Y: 28}) {
		t.Errorf("Position() after walking east in the house = %q, %v; want house, 74,28", name, pos)
	}
}

func TestScene_ASavedPositionWhereTheCritterDoesNotFitFallsBackToTheDefaultSpawn(t *testing.T) {
	// The house is 80x64 world pixels with a solid tile at (64,32)-(80,48)
	// and its first spawn, by_the_bed, at 56,24. The critter's feet box is
	// 12 wide and 10 tall with its bottom centre at the feet.
	tests := []struct {
		name  string
		saved geom.Vec
		want  geom.Vec
	}{
		{"an open spot", geom.Vec{X: 24, Y: 40}, geom.Vec{X: 24, Y: 40}},
		{"touching the wall's corner without overlapping it", geom.Vec{X: 58, Y: 32}, geom.Vec{X: 58, Y: 32}},
		{"inside the wall", geom.Vec{X: 72, Y: 40}, geom.Vec{X: 56, Y: 24}},
		{"the feet box poking into the wall", geom.Vec{X: 60, Y: 36}, geom.Vec{X: 56, Y: 24}},
		{"off the map to the east", geom.Vec{X: 200, Y: 40}, geom.Vec{X: 56, Y: 24}},
		{"the feet box sticking out of the top", geom.Vec{X: 24, Y: 5}, geom.Vec{X: 56, Y: 24}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var entered []string
			s, err := NewScene(nil, sceneLoader("house", "from_village"), "house",
				WithStartAt(tc.saved),
				WithAreaEntered(func(mapName string) { entered = append(entered, mapName) }))
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			if name, pos := s.Position(); name != "house" || pos != tc.want {
				t.Errorf("resumed at %v: Position() = %q, %v; want house, %v", tc.saved, name, pos, tc.want)
			}
			if len(entered) != 0 {
				t.Errorf("areas entered after resuming = %q; want none", entered)
			}
		})
	}
}

func TestScene_ASavedPositionOnAPushBlocksStartCellFallsBackToTheDefaultSpawn(t *testing.T) {
	// A resumed board starts over, so the block 2 stands on (2,1) again,
	// x 32..48 and y 16..32, even if it had been pushed away when the
	// position was saved. Feet at 40,30 put the feet box wholly in that
	// cell; the spawn is at 72,46.
	room := pictureMap([]string{
		"......",
		"......",
		"......",
	},
		spawnAt(72, 46),
		cellObject(2, "push_block", 2, 1),
	)
	s, err := NewScene(nil, mapLoader(map[string][]byte{"room": room}), "room", WithStartAt(geom.Vec{X: 40, Y: 30}))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	if name, pos := s.Position(); name != "room" || pos != (geom.Vec{X: 72, Y: 46}) {
		t.Errorf("Position() = %q, %v; want room, 72,46, the spawn, not inside the block", name, pos)
	}
}
