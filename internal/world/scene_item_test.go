package world

import (
	"fmt"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// itemObject returns a point item object of the catalog item itemID lying at
// the world pixel x, y.
func itemObject(id int, x, y float64, itemID string) string {
	return fmt.Sprintf(`{"id": %d, "type": "item", "x": %v, "y": %v, "point": true,
		"properties": [{"name": "item_id", "type": "string", "value": %q}]}`,
		id, x*tiledScale, y*tiledScale, itemID)
}

// pickup is one call of the picked sink of WithItems.
type pickup struct {
	Map  string
	Item ItemSpawn
}

// pickupRecorder is the session side of WithItems as the game wires it: an
// item is shown until it has been picked up, and then never again.
type pickupRecorder struct {
	got []pickup
}

func (r *pickupRecorder) shown(mapName string, it ItemSpawn) bool {
	return !slices.Contains(r.got, pickup{mapName, it})
}

func (r *pickupRecorder) picked(mapName string, it ItemSpawn) {
	r.got = append(r.got, pickup{mapName, it})
}

// walkWestTo updates s with the critter walking west until it is at x or
// further.
func walkWestTo(t *testing.T, s *Scene, x float64) {
	t.Helper()
	for range 300 {
		if s.player.Pos.X <= x {
			return
		}
		if err := s.Update(walkFrame(geom.Vec{X: -1})); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	t.Fatalf("critter at %v after 300 ticks walking west; want at x %v or further", s.player.Pos, x)
}

func TestScene_WalkingOntoAnItemPicksItUpOnceAndNotAgainOnceItIsNoLongerShown(t *testing.T) {
	// The meadow is the 6x4-tile village with a berry at (40,40), 16 px east
	// of the start spawn, a warp to the house over (80,32)-(96,48) and a
	// from_house spawn at (64,40). The house's from_meadow spawn is at
	// (40,40) and its warp back over (0,32)-(16,48). Walking east picks the
	// berry up and goes on into the house; walking west from there comes
	// back to (64,40) and crosses the berry's spot again.
	berry := itemObject(5, 40, 40, "berry")
	load := mapLoader(map[string][]byte{
		"meadow": roomMap(6, 4, "meadow", villageStart+`,`+berry+`,`+warpObject(3, 5, 2, "house", "from_meadow")+
			`,{"id": 2, "name": "from_house", "type": "player_spawn", "x": 512, "y": 320, "point": true}`, ``),
		"house": roomMap(6, 4, "house",
			`{"id": 1, "name": "from_meadow", "type": "player_spawn", "x": 320, "y": 320, "point": true},`+
				warpObject(2, 0, 2, "meadow", "from_house"), ``),
	})
	var rec pickupRecorder
	s, err := NewScene(nil, load, "meadow", WithItems(rec.shown, rec.picked))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	// At 1.2 px a tick the feet are at x 31.2, 8.8 px from the berry, after
	// 6 ticks and at x 32.4, 7.6 px from it, after the 7th.
	walkEastTo(t, s, 31)
	beforeReaching := slices.Clone(rec.got)
	run(t, s, walkFrame(geom.Vec{X: 1}))
	afterReaching := slices.Clone(rec.got)
	updateUntilMap(t, s, "house", walkFrame(geom.Vec{X: 1}))
	updateUntilMap(t, s, "meadow", walkFrame(geom.Vec{X: -1}))
	walkWestTo(t, s, 30)

	want := []pickup{{"meadow", ItemSpawn{ObjectID: 5, ItemID: "berry", Pos: geom.Vec{X: 40, Y: 40}}}}
	if len(beforeReaching) != 0 {
		t.Errorf("pickups with the feet at %v, 8.8 px from the berry = %+v; want none yet", 31.2, beforeReaching)
	}
	if !slices.Equal(afterReaching, want) {
		t.Errorf("pickups on the tick the feet came within 8 px of the berry = %+v; want %+v", afterReaching, want)
	}
	if !slices.Equal(rec.got, want) {
		t.Errorf("pickups after walking over the berry's spot again on a later visit = %+v; want only %+v", rec.got, want)
	}
}

func TestScene_PawPicksUpTheItemInFrontInsteadOfHoppingUnlessAVillagerIsNearer(t *testing.T) {
	// The critter starts at (24,40) facing down. The cookie lies 20 px in
	// front of it at (24,60).
	cookie := itemObject(5, 24, 60, "cookie")
	tests := []struct {
		name     string
		villager string
		// wantNPC is the villager the paw talks to, "" for a pickup.
		wantNPC string
	}{
		{"only the item in front", ``, ""},
		// At (24,56): 16 px in front, nearer than the cookie.
		{"villager nearer than the item", `,` + pointNPC(2, "baker_badger", 24*tiledScale, 56*tiledScale), "baker_badger"},
		// At (36,56): 20 px away, as far as the cookie, inside the cone.
		{"villager as near as the item", `,` + pointNPC(2, "baker_badger", 36*tiledScale, 56*tiledScale), "baker_badger"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			load := mapLoader(map[string][]byte{
				"village": roomMap(6, 5, "village", villageStart+`,`+cookie+tt.villager, ``),
			})
			var rec pickupRecorder
			s, err := NewScene(nil, load, "village", WithItems(rec.shown, rec.picked))
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			started := run(t, s, pawFrame)
			started += run(t, s, repeat(30, standFrame)...)

			if h := s.player.HopHeight(); h != 0 || s.greet != 0 {
				t.Errorf("hop height %v, greeting %v s left; want no hop when the paw has something to act on", h, s.greet)
			}
			if tt.wantNPC == "" {
				want := []pickup{{"village", ItemSpawn{ObjectID: 5, ItemID: "cookie", Pos: geom.Vec{X: 24, Y: 60}}}}
				if !slices.Equal(rec.got, want) || started != 0 {
					t.Errorf("pickups %+v, interactions %d; want only the pickup %+v", rec.got, started, want)
				}
				return
			}
			if s.lastNPC != tt.wantNPC || started != 1 || len(rec.got) != 0 {
				t.Errorf("talked to %q in %d interactions, pickups %+v; want one interaction with %q and no pickup",
					s.lastNPC, started, rec.got, tt.wantNPC)
			}
		})
	}
}

func TestScene_AnItemThatIsNotShownIsNotPickedUpByWalkingOverItOrByPaw(t *testing.T) {
	// The critter starts at (24,40) facing down. Walking east crosses the
	// berry at (40,40); the cookie lies 20 px in front of it at (24,60).
	objects := villageStart + `,` + itemObject(5, 40, 40, "berry") + `,` + itemObject(6, 24, 60, "cookie")
	load := mapLoader(map[string][]byte{"village": roomMap(6, 5, "village", objects, ``)})
	var got []pickup
	picked := func(mapName string, it ItemSpawn) { got = append(got, pickup{mapName, it}) }
	tests := []struct {
		name string
		opts []Option
	}{
		{"shown says no", []Option{WithItems(func(string, ItemSpawn) bool { return false }, picked)}},
		{"no WithItems", nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got = nil
			pawing, err := NewScene(nil, load, "village", tt.opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			walking, err := NewScene(nil, load, "village", tt.opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			run(t, pawing, pawFrame)
			walkEastTo(t, walking, 56)

			if h := pawing.player.HopHeight(); h <= 0 {
				t.Errorf("hop height %v after paw; want the critter to hop with only a hidden item in front", h)
			}
			if len(got) != 0 {
				t.Errorf("pickups = %+v; want none of a hidden item", got)
			}
		})
	}
}

func TestScene_TheAreaSinkHearsTheStartMapAndEachWarpsTargetMap(t *testing.T) {
	var got []string
	s, err := NewScene(nil, sceneLoader("house", "from_village"), "village",
		WithAreaEntered(func(mapName string) { got = append(got, mapName) }))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	atStart := slices.Clone(got)

	updateUntilMap(t, s, "house", walkFrame(geom.Vec{X: 1}))
	run(t, s, repeat(30, standFrame)...)

	if want := []string{"village"}; !slices.Equal(atStart, want) {
		t.Errorf("areas entered after NewScene = %q; want %q", atStart, want)
	}
	if want := []string{"village", "house"}; !slices.Equal(got, want) {
		t.Errorf("areas entered after the warp = %q; want %q", got, want)
	}
}
