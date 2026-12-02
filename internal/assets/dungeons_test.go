package assets_test

import (
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// Rules every Glow Seed mini-dungeon shares: four rooms walked in order with
// the boss in the last, a checkpoint in the passage before it, and, where a
// room locks, doors that open once its enemies are defeated.

func TestDungeons_TheCheckpointIsInThePassageNextToTheBossRoomWhereTheBossCannotSeeTheDoorway(t *testing.T) {
	for _, tc := range []struct {
		mapName string
		notice  float64
	}{
		{"bramble_thicket", combat.BristleconeNoticeRange},
		{"shell_grotto", combat.CrabNoticeRange},
		{"tree_roots", combat.QueenNoticeRange},
	} {
		t.Run(tc.mapName, func(t *testing.T) {
			m, err := assets.LoadMap(tc.mapName)
			if err != nil {
				t.Fatalf("LoadMap(%s): %v", tc.mapName, err)
			}
			rooms := m.Rooms()
			bossRoom := rooms[3].Rect
			checkpoint := m.Checkpoints()[0]
			near := rectGap(checkpoint, bossRoom)
			if near == 0 {
				t.Errorf("the checkpoint at %v touches the boss room at %v; want it outside, before the boss", checkpoint, bossRoom)
			}
			for _, r := range rooms {
				for _, d := range r.Doors {
					if g := rectGap(d, bossRoom); g <= near {
						t.Errorf("a door of %s at %v is %v from the boss room, no farther than the checkpoint's %v; want the checkpoint last before the boss", r.ID, d, g, near)
					}
				}
			}

			// The critter enters the boss room on its open edge cells beside
			// open ground outside it. The boss must not notice it there, so its
			// script starts only once the critter has walked in.
			boss := m.Bosses()[0].Pos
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
						if gap := rectGap(geom.Rect{Min: boss, Max: boss}, cell); gap <= tc.notice {
							t.Errorf("the boss at %v is %.1f from doorway cell %v, within its notice range %v", boss, gap, c, tc.notice)
						}
					}
				}
			}
			if doorway == 0 {
				t.Fatal("the boss room has no doorway cell; want a way in")
			}
		})
	}
}

func TestDungeons_TheLockingRoomLocksOnEntryAndItsDoorsOpenOnceItsEnemiesAreDefeated(t *testing.T) {
	defs, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	for _, tc := range []struct {
		mapName string
		// wantEnemies is the exact number of enemies in the locking room, or
		// 0 when any number from one up will do.
		wantEnemies int
	}{
		{"bramble_thicket", 0},
		// The Sulky Slime and the Grumpy Mushroom.
		{"shell_grotto", 2},
	} {
		t.Run(tc.mapName, func(t *testing.T) {
			m, err := assets.LoadMap(tc.mapName)
			if err != nil {
				t.Fatalf("LoadMap(%s): %v", tc.mapName, err)
			}
			var locking world.Room
			for _, r := range m.Rooms() {
				if r.LocksDoors {
					locking = r
				}
			}
			if locking.ID == "" {
				t.Fatal("no locking room")
			}

			audio := &caveRecorder{}
			var cleared []string
			defeated := 0
			s, err := world.NewScene(nil, assets.LoadMap, tc.mapName,
				world.WithEnemies(defs),
				world.WithAudio(audio),
				world.WithRoomCleared(func(c world.RoomCleared) { cleared = append(cleared, c.Room) }),
				world.WithEnemyDefeated(func(combat.EnemyDefeated) { defeated++ }),
				// The dungeon's puzzle is solved already, so its door is open;
				// solving it is checked separately, on the board.
				world.WithPuzzles(func(string, string) bool { return true }, nil),
			)
			if err != nil {
				t.Fatalf("NewScene(%s): %v", tc.mapName, err)
			}

			// Walk wholly inside the locking room, clear of its two doors.
			in := geom.Vec{X: (locking.Rect.Min.X + locking.Rect.Max.X) / 2, Y: (locking.Rect.Min.Y + locking.Rect.Max.Y) / 2}
			walkTo(t, s, in, 1200)
			if got := audio.count("room_lock"); got != 1 {
				t.Fatalf("inside %s: %d lock chimes; want 1, its doors locked", locking.ID, got)
			}

			// Peaceful mode puts the room's enemies to sleep where they stand,
			// still in the locked room; the critter then taps each one and
			// swings at it until it is defeated.
			s.SetPeaceful(true)
			before := defeated
			enemies := 0
			for _, e := range m.Enemies() {
				if !locking.Rect.Contains(e.Pos) {
					continue
				}
				enemies++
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
			if enemies == 0 {
				t.Fatal("the locking room has no enemy to defeat")
			}
			if tc.wantEnemies != 0 && enemies != tc.wantEnemies {
				t.Fatalf("%d enemies in the locking room; want %d", enemies, tc.wantEnemies)
			}
			caveTick(t, s, engine.Input{})
			s.SetPeaceful(false)
			if got := defeated; got != enemies {
				t.Errorf("after the locking room: %d enemies defeated; want %d", got, enemies)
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
		})
	}
}
