package main

import (
	"math"
	"math/rand/v2"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// Where things are on the embedded gate_test map, in world pixels (16 px
// cells). The critter starts at (152,152) in the bottom hall, which runs
// from y 112 to 176. The Snippers lie at (40,136) and the Splash Boots at
// (264,136). The bramble, object 4, fills cell (4,5), (64,80)-(80,96), in the
// one-cell passage of column 4; the shallow water fills the two-cell passage
// of columns 13 and 14 from y 64 to 112. Each passage leads up to its own
// room, from y 16 to 64.
var (
	snippersAt    = geom.Vec{X: 40, Y: 136}
	bootsAt       = geom.Vec{X: 264, Y: 136}
	belowBramble  = geom.Vec{X: 72, Y: 152}
	brambleRoom   = geom.Vec{X: 72, Y: 40}
	belowWater    = geom.Vec{X: 224, Y: 152}
	waterRoom     = geom.Vec{X: 224, Y: 40}
	gateBramble   = session.ItemKey{Map: "gate_test", ObjectID: 4}
	brambleBottom = 96.0
	waterBottom   = 112.0
)

// gateGame is the game started as main starts it, on gate_test in save slot
// 1 of store, with a real session and autosaver.
type gateGame struct {
	run *autosavingStack
	hud *hudScene
}

// startGateGame starts slot 1 of store. With startMap "gate_test" it starts
// a new game there; with "" it resumes what the slot holds.
func startGateGame(t *testing.T, store save.Store, startMap string) *gateGame {
	t.Helper()
	quests, items := shippedContent(t)
	stack := engine.NewStack(nil)
	run := &autosavingStack{Stack: stack}
	plays := &playthroughs{
		store:    store,
		startMap: startMap,
		quests:   quests,
		items:    items,
		wild:     rand.New(rand.NewPCG(1, 2)),
		talk:     &talker{},
		snack:    &snacker{},
		stack:    stack,
		run:      run,
	}
	base, err := plays.start(1, save.Critter{Name: "Pip", Species: "fox", Colour: "orange"})
	if err != nil {
		t.Fatalf("start(1): %v", err)
	}
	stack.SetBase(base)
	g := &gateGame{run: run, hud: base.(*hudScene)}
	if got := g.hud.world.MapName(); got != "gate_test" {
		t.Fatalf("started on map %q; want gate_test", got)
	}
	return g
}

// tick runs one 1/60 s tick of the game, autosave included, with input in.
func (g *gateGame) tick(t *testing.T, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, View: engine.View{Scale: 4, W: 320, H: 180}, DT: 1.0 / 60, ScreenW: 1280, ScreenH: 720, Unit: 1}
	if err := g.run.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

// walkTo steers the critter towards to, first along x and then along y, as
// a player holding the arrow keys would. Each leg ends when the critter's
// feet are within 1 px of to on that axis, or when they have not moved for
// half a second because something solid is in the way. It returns where the
// feet stopped.
func (g *gateGame) walkTo(t *testing.T, to geom.Vec) geom.Vec {
	t.Helper()
	g.leg(t, func(p geom.Vec) float64 { return to.X - p.X }, func(d float64) geom.Vec { return geom.Vec{X: d} })
	g.leg(t, func(p geom.Vec) float64 { return to.Y - p.Y }, func(d float64) geom.Vec { return geom.Vec{Y: d} })
	return g.hud.world.PlayerPos()
}

// leg walks one leg of walkTo: off says how far the feet are from the goal
// on the leg's axis, and move turns the sign of that into a walk direction.
func (g *gateGame) leg(t *testing.T, off func(geom.Vec) float64, move func(float64) geom.Vec) {
	t.Helper()
	still := 0
	for range 20 * 60 {
		at := g.hud.world.PlayerPos()
		d := off(at)
		if math.Abs(d) <= 1 || still == 30 {
			return
		}
		g.tick(t, engine.Input{Move: move(math.Copysign(1, d))})
		if g.hud.world.PlayerPos() == at {
			still++
		} else {
			still = 0
		}
	}
	t.Fatalf("critter at %v still walking after 20 s", g.hud.world.PlayerPos())
}

// reach walks the critter to to by way of the waypoints via and fails unless
// its feet end up within 2 px of to.
func (g *gateGame) reach(t *testing.T, to geom.Vec, via ...geom.Vec) {
	t.Helper()
	for _, w := range via {
		g.walkTo(t, w)
	}
	if got := g.walkTo(t, to); math.Abs(got.X-to.X) > 2 || math.Abs(got.Y-to.Y) > 2 {
		t.Fatalf("critter stopped at %v walking to %v; want there", got, to)
	}
}

// pickUp walks the critter onto the item itemID lying at at, by way of the
// waypoints via, and fails unless it is then carried.
func (g *gateGame) pickUp(t *testing.T, itemID string, at geom.Vec, via ...geom.Vec) {
	t.Helper()
	g.reach(t, at, via...)
	if !g.hud.play.Inventory().Has(itemID, 1) {
		t.Fatalf("%s not carried after walking onto it at %v", itemID, at)
	}
}

// cutTheBramble walks up the bramble's passage until the bramble stops the
// critter, and paws it.
func (g *gateGame) cutTheBramble(t *testing.T) {
	t.Helper()
	g.reach(t, belowBramble)
	if got := g.walkTo(t, brambleRoom); got.Y <= brambleBottom {
		t.Fatalf("critter at %v walking up at the standing bramble; want stopped below y %v", got, brambleBottom)
	}
	g.tick(t, engine.Input{Paw: true})
	if !g.hud.play.BrambleCut(gateBramble) {
		t.Fatalf("bramble %v not cut in the session after a paw with the Snippers", gateBramble)
	}
}

func TestGateTestMap_BothPassagesAreBlockedWithAnEmptyInventoryAndPassableWithTheSnippersPawedAndTheSplashBoots(t *testing.T) {
	g := startGateGame(t, save.FileStore{Dir: t.TempDir()}, "gate_test")

	g.reach(t, belowBramble)
	if got := g.walkTo(t, brambleRoom); got.Y <= brambleBottom {
		t.Errorf("critter with nothing carried walked up the bramble passage to %v; want stopped below the bramble at y %v", got, brambleBottom)
	}
	g.tick(t, engine.Input{Paw: true})
	if g.hud.play.BrambleCut(gateBramble) {
		t.Errorf("bramble cut by a paw without the Snippers; want it standing")
	}
	if got := g.walkTo(t, brambleRoom); got.Y <= brambleBottom {
		t.Errorf("critter walked up to %v after pawing the bramble without the Snippers; want stopped below y %v", got, brambleBottom)
	}
	g.reach(t, belowWater, belowBramble)
	if got := g.walkTo(t, waterRoom); got.Y <= waterBottom {
		t.Errorf("critter with nothing carried walked into the shallow water to %v; want stopped below it at y %v", got, waterBottom)
	}

	g.pickUp(t, world.SnippersItem, snippersAt)
	g.cutTheBramble(t)
	g.reach(t, brambleRoom)

	g.pickUp(t, world.SplashBootsItem, bootsAt, belowBramble)
	g.reach(t, waterRoom, belowWater)
}

func TestGateTestMap_ABrambleCutBeforeSavingIsStillCutAfterLoadingAndTheWaterStaysOpenWithTheBoots(t *testing.T) {
	store := save.FileStore{Dir: t.TempDir()}
	first := startGateGame(t, store, "gate_test")
	first.pickUp(t, world.SplashBootsItem, bootsAt)
	first.pickUp(t, world.SnippersItem, snippersAt)
	first.cutTheBramble(t)

	loaded := startGateGame(t, store, "")

	if !loaded.hud.play.BrambleCut(gateBramble) {
		t.Errorf("bramble %v not cut in the loaded session; want cut", gateBramble)
	}
	loaded.reach(t, brambleRoom, belowBramble)
	loaded.reach(t, waterRoom, belowBramble, belowWater)
}
