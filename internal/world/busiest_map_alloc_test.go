package world_test

import (
	"math/rand/v2"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
	"github.com/hajimehoshi/ebiten/v2"
)

// A steady frame on the busiest shipped maps must not allocate: the scene's
// Update runs every tick and the draw order every drawn frame, so anything
// they allocate becomes garbage at 60 frames a second on the tablet.
//
// The tablet shows a 256 by 192 world-pixel view (a 1024 by 768 screen at
// scale 4). Counted over every place the critter can stand on each shipped
// play map after ten seconds of play, the busiest view is the south-west of
// the village, the critter at (144, 376), with 42 actors to order. The busiest
// meadow view, the critter by the north edge at (552, 40), holds 40: 32
// props, 4 wild critters, 2 closed gates, a villager and the critter, and the
// meadow is the only play map whose view holds villagers, wild critters and
// enemies that move every tick, so it is measured too.

// tabletView is the view of a 1024 by 768 tablet screen.
var tabletView = engine.View{Scale: 4, W: 256, H: 192}

// busiestMaps are the shipped play maps measured, with where the critter
// stands.
var busiestMaps = []struct {
	name string
	at   geom.Vec
}{
	{"village", geom.Vec{X: 144, Y: 376}},
	{"meadow", geom.Vec{X: 552, Y: 40}},
}

// playingScene starts the shipped map name with the critter at at, set up as
// the game sets it up, with every shipped enemy, pot drop, character and art
// and the wild critters, and plays warmUp ticks standing still, so the wild
// critters have appeared and every buffer the scene reuses has grown.
func playingScene(t *testing.T, name string, at geom.Vec) *world.Scene {
	t.Helper()
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatal(err)
	}
	pots, err := assets.LoadPotDrops()
	if err != nil {
		t.Fatal(err)
	}
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatal(err)
	}
	art, err := assets.LoadWorldArt()
	if err != nil {
		t.Fatal(err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatal(err)
	}
	ui, err := assets.LoadUIImages(items)
	if err != nil {
		t.Fatal(err)
	}
	uiImages := make(map[string]*ebiten.Image, len(ui))
	for k, img := range ui {
		uiImages[k] = ebiten.NewImageFromImage(img)
	}
	s, err := world.NewScene(nil, assets.LoadMap, name,
		world.WithEnemies(enemies),
		world.WithPots(pots),
		world.WithCharacters(assets.LoadCharacter),
		world.WithCharacterImages(assets.LoadCharacterImages),
		world.WithWorldArt(art),
		world.WithUIImages(uiImages),
		world.WithDrops(rand.New(rand.NewPCG(3, 4)), func(string) {}),
		world.WithStartAt(at),
	)
	if err != nil {
		t.Fatalf("NewScene(%s): %v", name, err)
	}
	if err := s.AddWildCritters(species, rand.New(rand.NewPCG(1, 2))); err != nil {
		t.Fatalf("AddWildCritters: %v", err)
	}
	if s.PlayerPos() != at {
		t.Fatalf("critter starts at %v; want %v", s.PlayerPos(), at)
	}
	for range warmUp {
		tick(t, s, geom.Vec{})
	}
	return s
}

// warmUp is how many ticks a scene plays before it is measured: ten seconds.
const warmUp = 600

// tick plays one tick at 60 ticks a second on the tablet, steered by move.
func tick(t *testing.T, s *world.Scene, move geom.Vec) {
	t.Helper()
	if err := s.Update(engine.Frame{Input: engine.Input{Move: move}, View: tabletView, DT: 1.0 / 60}); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

func TestBusiestMap_StandingStillAllocatesNothingPerTick(t *testing.T) {
	for _, m := range busiestMaps {
		t.Run(m.name, func(t *testing.T) {
			s := playingScene(t, m.name, m.at)
			allocs := testing.AllocsPerRun(300, func() { tick(t, s, geom.Vec{}) })
			if allocs != 0 {
				t.Errorf("standing still on %s: %v allocations per tick; want 0", m.name, allocs)
			}
		})
	}
}

func TestBusiestMap_WalkingAllocatesNothingPerTick(t *testing.T) {
	for _, m := range busiestMaps {
		t.Run(m.name, func(t *testing.T) {
			s := playingScene(t, m.name, m.at)
			// The critter walks a second down and a second back up, so it
			// keeps walking without reaching a warp or the map's edge.
			n := 0
			walk := func() {
				dir := geom.Vec{Y: 1}
				if n%120 >= 60 {
					dir = geom.Vec{Y: -1}
				}
				n++
				tick(t, s, dir)
			}
			for range 120 {
				walk()
			}
			start := s.PlayerPos()
			moved := 0.0
			allocs := testing.AllocsPerRun(299, func() {
				before := s.PlayerPos()
				walk()
				moved += s.PlayerPos().Sub(before).Len()
			})
			if moved == 0 {
				t.Fatalf("the critter did not walk from %v", start)
			}
			if allocs != 0 {
				t.Errorf("walking on %s: %v allocations per tick; want 0", m.name, allocs)
			}
		})
	}
}

func TestBusiestMap_OrderingTheViewForDrawingAllocatesNothing(t *testing.T) {
	for _, m := range busiestMaps {
		t.Run(m.name, func(t *testing.T) {
			s := playingScene(t, m.name, m.at)
			view := s.ViewRect()
			n := s.DrawOrderLen(view) // the first call sizes the scene's buffer
			allocs := testing.AllocsPerRun(100, func() { s.DrawOrderLen(view) })
			if allocs != 0 {
				t.Errorf("ordering the %s view's %d actors: %v allocations per frame; want 0", m.name, n, allocs)
			}
		})
	}
}
