package world

import (
	"fmt"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// propRoomMap returns a cols by rows Tiled map like roomMap, without walls,
// with the given objects and props object layers, both as JSON array bodies
// in Tiled pixels (128 to a tile, 8 to a world pixel).
func propRoomMap(cols, rows int, objects, props string) []byte {
	return fmt.Appendf(nil, `{
		"orientation": "orthogonal", "infinite": false,
		"width": %d, "height": %d, "tilewidth": 128, "tileheight": 128,
		"properties": [{"name": "biome", "type": "string", "value": "meadow"}],
		"layers": [
			{"name": "props", "type": "objectgroup", "objects": [%s]},
			{"name": "collision", "type": "objectgroup", "objects": []},
			{"name": "objects", "type": "objectgroup", "objects": [%s]}
		]
	}`, cols, rows, props, objects)
}

// treeProp returns a tree prop called name covering the world rectangle
// (x,y)-(x+16,y+32), so its feet are at world Y y+32.
func treeProp(id int, name string, x, y int) string {
	return fmt.Sprintf(`{"id": %d, "name": %q, "type": "tree", "x": %d, "y": %d, "width": 128, "height": 256}`,
		id, name, x*tiledScale, y*tiledScale)
}

// ysortView is the 96x64 world-pixel view at the top-left of the map.
var ysortView = geom.Rect{Max: geom.Vec{X: 96, Y: 64}}

// newPropScene starts a scene on a 10x6-tile (160x96 world pixel) meadow
// with the critter's spawn at (24,40) and the given extra objects and props.
func newPropScene(t *testing.T, objects, props string) *Scene {
	t.Helper()
	load := mapLoader(map[string][]byte{
		"meadow": propRoomMap(10, 6, villageStart+objects, props),
	})
	s, err := NewScene(nil, load, "meadow")
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// drawOrderOf names what s draws in view, back to front: a prop by its Tiled
// name, a villager by its id, a puzzle piece by its Tiled type and object id
// and the critter as "critter".
func drawOrderOf(s *Scene, view geom.Rect) []string {
	props := s.m.ObjectLayer("props")
	var got []string
	for _, a := range s.drawOrder(view) {
		switch a.kind {
		case actorProp:
			got = append(got, props.Objects[a.i].Name)
		case actorPiece:
			p := s.m.puzzles[a.i]
			got = append(got, fmt.Sprintf("%s %d", p.Kind, p.ObjectID))
		case actorBlock:
			got = append(got, fmt.Sprintf("%s %d", PushBlock, s.board.blocks[a.i].piece.ObjectID))
		case actorVillager:
			got = append(got, s.npcs[a.i].ID)
		case actorPlayer:
			got = append(got, "critter")
		case actorBoss:
			got = append(got, s.bosses[a.i].id)
		default:
			got = append(got, fmt.Sprintf("kind %d #%d", a.kind, a.i))
		}
	}
	return got
}

func TestScene_TheCritterIsDrawnBehindATreeAboveItsBaseAndInFrontOfItBelow(t *testing.T) {
	// The oak covers world (32,16)-(48,48): its base is at Y 48.
	oak := treeProp(1, "oak", 32, 16)
	cases := []struct {
		name  string
		feetY float64
		want  []string
	}{
		{"feet above the base, behind the trunk", 40, []string{"critter", "oak"}},
		{"feet below the base, in front of the trunk", 56, []string{"oak", "critter"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := newPropScene(t, ``, oak)
			s.player.Pos = geom.Vec{X: 40, Y: tc.feetY}

			if got := drawOrderOf(s, ysortView); !slices.Equal(got, tc.want) {
				t.Errorf("draw order with the critter's feet at Y %v = %q; want %q", tc.feetY, got, tc.want)
			}
		})
	}
}

func TestScene_TheGrubIsDrawnBehindTheCritterAboveItsFeetAndInFrontOfItBelow(t *testing.T) {
	// The critter's feet are at Y 40; the Grub stands 20 px to its right,
	// 8 px higher or lower, inside the view.
	cases := []struct {
		name  string
		grubY float64
		want  []string
	}{
		{"feet above the critter's, behind it", 32, []string{"grumbling_grub", "critter"}},
		{"feet below the critter's, in front of it", 48, []string{"critter", "grumbling_grub"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := newPropScene(t, `,`+bossObject(2, 44, tc.grubY, "grumbling_grub"), ``)
			s.player.Pos = geom.Vec{X: 24, Y: 40}

			if got := drawOrderOf(s, ysortView); !slices.Equal(got, tc.want) {
				t.Errorf("draw order with the Grub's feet at Y %v = %q; want %q", tc.grubY, got, tc.want)
			}
		})
	}
}

func TestScene_OverlappingPropsAndCharactersAreDrawnBackToFrontWithCharactersOverAPropAndTheCritterOverAVillagerAtTheSameY(t *testing.T) {
	// The oak's base is at Y 48. Grandma stands just behind it at world
	// (36,44); the baker stands on its base line at world (44,48), and the
	// critter does too, at (40,48).
	villagers := `,` + pointNPC(2, "grandma_hedgehog", 36*tiledScale, 44*tiledScale) +
		`,` + pointNPC(3, "baker_badger", 44*tiledScale, 48*tiledScale)
	s := newPropScene(t, villagers, treeProp(1, "oak", 32, 16))
	s.player.Pos = geom.Vec{X: 40, Y: 48}

	want := []string{"grandma_hedgehog", "oak", "baker_badger", "critter"}
	if got := drawOrderOf(s, ysortView); !slices.Equal(got, want) {
		t.Errorf("draw order = %q; want %q", got, want)
	}
}

func TestScene_APropOutsideTheViewIsLeftOutOfTheDrawOrder(t *testing.T) {
	// The view ends at X 96 and a prop shape reaches 6 px past its
	// rectangle. The oak at X 32 is in view and the birch at X 100 is just
	// within reach of it; the pine at X 104 is beyond reach. The critter at
	// Y 40 stands behind the oak and the birch, whose bases are at Y 48.
	props := treeProp(1, "oak", 32, 16) + `,` + treeProp(2, "birch", 100, 16) + `,` + treeProp(3, "pine", 104, 16)
	s := newPropScene(t, ``, props)
	s.player.Pos = geom.Vec{X: 24, Y: 40}

	want := []string{"critter", "oak", "birch"}
	if got := drawOrderOf(s, ysortView); !slices.Equal(got, want) {
		t.Errorf("draw order = %q; want %q", got, want)
	}
}

func TestScene_ARugLiesUnderTheCritterAndVillagersStandingOnItAndUnderPropsBehindIt(t *testing.T) {
	// The rug covers world (16,32)-(64,56), so its bottom edge is at Y 56.
	// The critter stands on its upper half at Y 40 and grandma on it at Y 44,
	// and the oak behind it has its base at Y 32.
	rug := `{"id": 4, "name": "rug", "type": "rug", "x": 128, "y": 256, "width": 384, "height": 192}`
	villagers := `,` + pointNPC(2, "grandma_hedgehog", 36*tiledScale, 44*tiledScale)
	s := newPropScene(t, villagers, treeProp(1, "oak", 48, 0)+`,`+rug)
	s.player.Pos = geom.Vec{X: 24, Y: 40}

	want := []string{"rug", "oak", "critter", "grandma_hedgehog"}
	if got := drawOrderOf(s, ysortView); !slices.Equal(got, want) {
		t.Errorf("draw order = %q; want %q", got, want)
	}
}

func TestScene_AFlowerSwitchLiesUnderTheCritterOnItAndABlockIsDrawnOverTheCritterBehindItAndUnderTheCritterInFront(t *testing.T) {
	// The switch 5 lies on cell (1,2), world (16,32)-(32,48); the block 6
	// stands on cell (4,2), world (64,32)-(80,48), so its feet are at Y 48.
	// On the switch's upper half the critter's feet are above the switch's
	// bottom edge, and it is still drawn over the switch.
	pieces := `,` + cellObject(5, "flower_switch", 1, 2, strProp("puzzle", "garden")) +
		`,` + cellObject(6, "push_block", 4, 2)
	cases := []struct {
		name string
		feet geom.Vec
		want []string
	}{
		{"on the switch's upper half", geom.Vec{X: 24, Y: 36}, []string{"flower_switch 5", "critter", "push_block 6"}},
		{"behind the block", geom.Vec{X: 72, Y: 30}, []string{"flower_switch 5", "critter", "push_block 6"}},
		{"in front of the block", geom.Vec{X: 72, Y: 56}, []string{"flower_switch 5", "push_block 6", "critter"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s := newPropScene(t, pieces, ``)
			s.player.Pos = tc.feet

			if got := drawOrderOf(s, ysortView); !slices.Equal(got, tc.want) {
				t.Errorf("draw order with the critter's feet at %v = %q; want %q", tc.feet, got, tc.want)
			}
		})
	}
}
