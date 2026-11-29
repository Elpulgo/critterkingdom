package world

import (
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// cutBramble is one bramble on one map, as the cut sinks of WithGates name it.
type cutBramble struct {
	Map      string
	ObjectID int
}

// gateHolder is the session side of WithGates as the game wires it: carried
// lists the item ids the critter carries, a bramble stays cut once onCut has
// been told of it, and calls lists every onCut call in order.
type gateHolder struct {
	carried []string
	cutSet  map[cutBramble]bool
	calls   []cutBramble
}

func (g *gateHolder) holds(itemID string) bool {
	return slices.Contains(g.carried, itemID)
}

func (g *gateHolder) cut(mapName string, objectID int) bool {
	return g.cutSet[cutBramble{mapName, objectID}]
}

func (g *gateHolder) onCut(mapName string, objectID int) {
	b := cutBramble{mapName, objectID}
	g.calls = append(g.calls, b)
	if g.cutSet == nil {
		g.cutSet = make(map[cutBramble]bool)
	}
	g.cutSet[b] = true
}

func (g *gateHolder) option() Option {
	return WithGates(g.holds, g.cut, g.onCut)
}

// brambleRoom is a corridor open from (1,1) to (7,1) with the bramble 2 on
// (4,1), (64,16)-(80,32). The critter starts with its feet at (56,30), its
// feet box 2 px west of the bramble.
func brambleRoom() MapLoader {
	return mapLoader(map[string][]byte{
		"room": pictureMap([]string{
			"#########",
			"#.......#",
			"#########",
		},
			spawnAt(56, 30),
			cellObject(2, "bramble", 4, 1),
		),
	})
}

// waterRoom is a corridor open from (1,1) to (8,1) with the shallow water 2
// over (4,1) and (5,1), (64,16)-(96,32), and objs besides. The critter starts
// with its feet at (56,30), its feet box 2 px west of the water.
func waterRoom(objs ...string) MapLoader {
	return mapLoader(map[string][]byte{
		"room": pictureMap([]string{
			"##########",
			"#........#",
			"##########",
		},
			append([]string{
				spawnAt(56, 30),
				`{"id": 2, "type": "shallow_water", "x": 512, "y": 128, "width": 256, "height": 128}`,
			}, objs...)...,
		),
	})
}

func TestScene_ABrambleStopsTheCritterUntilAPawWithTheSnippersCutsIt(t *testing.T) {
	tests := []struct {
		name string
		// carried is nil without WithGates.
		carried []string
		wantCut bool
	}{
		{"without WithGates", nil, false},
		{"without the Snippers", []string{SplashBootsItem}, false},
		{"with the Snippers", []string{SnippersItem}, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			g := &gateHolder{carried: tt.carried}
			var opts []Option
			if tt.carried != nil {
				opts = append(opts, g.option())
			}
			s, err := NewScene(nil, brambleRoom(), "room", opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			run(t, s, repeat(30, walkFrame(geom.Vec{X: 1}))...)
			if s.player.Pos.X > 58 {
				t.Fatalf("critter at x %v after walking east at the standing bramble; want stopped at 58", s.player.Pos.X)
			}
			pressPaw(t, s)

			if s.player.Swinging() {
				t.Errorf("stick swung on pawing the bramble; want the paw to act on the bramble")
			}
			if !tt.wantCut {
				if !s.board.BrambleStanding(2) || !s.walls.Solid(4, 1) {
					t.Errorf("bramble standing %v, its cell solid %v after the paw; want standing and solid",
						s.board.BrambleStanding(2), s.walls.Solid(4, 1))
				}
				if len(g.calls) != 0 {
					t.Errorf("onCut calls = %v; want none", g.calls)
				}
				return
			}
			walkEastTo(t, s, 88) // through the bramble's cell
			if want := []cutBramble{{"room", 2}}; !slices.Equal(g.calls, want) {
				t.Errorf("onCut calls = %v; want %v", g.calls, want)
			}
		})
	}
}

func TestScene_ShallowWaterStopsTheCritterUnlessItCarriesTheSplashBoots(t *testing.T) {
	tests := []struct {
		name string
		// carried is nil without WithGates.
		carried    []string
		wantAcross bool
	}{
		{"without WithGates", nil, false},
		{"without the Splash Boots", []string{SnippersItem}, false},
		{"with the Splash Boots", []string{SplashBootsItem}, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			g := &gateHolder{carried: tt.carried}
			var opts []Option
			if tt.carried != nil {
				opts = append(opts, g.option())
			}
			s, err := NewScene(nil, waterRoom(), "room", opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			openAtEntry := !s.walls.Solid(4, 1) && !s.walls.Solid(5, 1)
			run(t, s, repeat(60, walkFrame(geom.Vec{X: 1}))...)

			if openAtEntry != tt.wantAcross {
				t.Errorf("water cells open when the map is entered = %v; want %v", openAtEntry, tt.wantAcross)
			}
			// 60 ticks of walking take an unstopped critter well past the
			// water's east edge at 96.
			if across := s.player.Pos.X > 104; across != tt.wantAcross {
				t.Errorf("critter at x %v after walking east through the water; across %v, want %v",
					s.player.Pos.X, across, tt.wantAcross)
			}
		})
	}
}

func TestScene_PickingUpTheSplashBootsOpensTheWaterOnThatTickWithoutLeavingTheMap(t *testing.T) {
	// The boots lie at (40,30), 16 px west of the start.
	var rec pickupRecorder
	g := &gateHolder{}
	holds := func(itemID string) bool {
		return itemID == SplashBootsItem && len(rec.got) > 0 && rec.got[0].Item.ItemID == SplashBootsItem
	}
	s, err := NewScene(nil, waterRoom(itemObject(3, 40, 30, SplashBootsItem)), "room",
		WithItems(rec.shown, rec.picked), WithGates(holds, g.cut, g.onCut))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	if s.board.Wading() {
		t.Fatalf("water open before the boots are picked up; want closed")
	}

	for i := 0; len(rec.got) == 0; i++ {
		if i == 60 {
			t.Fatalf("boots not picked up after 60 ticks walking west")
		}
		run(t, s, walkFrame(geom.Vec{X: -1}))
	}
	openOnPickup := !s.walls.Solid(4, 1) && !s.walls.Solid(5, 1)
	walkEastTo(t, s, 104)

	if !openOnPickup {
		t.Errorf("water cells still solid on the tick the boots were picked up; want open")
	}
	if s.MapName() != "room" {
		t.Errorf("map %q after wading; want still room", s.MapName())
	}
}

func TestScene_ABrambleReportedCutStartsOpenOnEntryAndAfterANapAndIsNotReportedAgain(t *testing.T) {
	g := &gateHolder{carried: []string{SnippersItem}, cutSet: map[cutBramble]bool{{"room", 2}: true}}
	s, err := NewScene(nil, brambleRoom(), "room", g.option())
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	openOnEntry := !s.board.BrambleStanding(2) && !s.walls.Solid(4, 1)
	walkEastTo(t, s, 88) // through the bramble's cell
	napNow(t, s)

	if !openOnEntry {
		t.Errorf("bramble reported cut was standing when the map was entered; want open")
	}
	if s.board.BrambleStanding(2) || s.walls.Solid(4, 1) {
		t.Errorf("bramble standing %v, its cell solid %v after a nap; want cut and open",
			s.board.BrambleStanding(2), s.walls.Solid(4, 1))
	}
	if len(g.calls) != 0 {
		t.Errorf("onCut calls = %v; want none for a bramble already cut", g.calls)
	}
}
