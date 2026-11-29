package guide_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/guide"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// Centres of the shipped maps' warps and items, in world pixels: the Tiled
// rectangle or point divided by 8.
var (
	houseDoor     = geom.Vec{X: 88, Y: 152}  // house to_village, 80,144 16x16
	villageMeadow = geom.Vec{X: 616, Y: 256} // village to_meadow, 608,240 16x32
	meadowVillage = geom.Vec{X: 24, Y: 256}  // meadow to_village, 16,240 16x32
	meadowHat     = geom.Vec{X: 152, Y: 200} // meadow item 158
	badgerSpawn   = geom.Vec{X: 360, Y: 232} // village npc 153, 336,208 48x48
)

// realAtlas indexes every shipped map.
func realAtlas(t *testing.T) *guide.Atlas {
	t.Helper()
	names, err := assets.MapNames()
	if err != nil {
		t.Fatalf("MapNames: %v", err)
	}
	a, err := guide.NewAtlas(assets.LoadMap, names)
	if err != nil {
		t.Fatalf("NewAtlas: %v", err)
	}
	return a
}

// realSession is a playthrough over the shipped quests and items with the
// quests started.
func realSession(t *testing.T, started ...string) *session.Session {
	t.Helper()
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	s := session.New(defs, items)
	for _, id := range started {
		if err := s.Log().Start(id); err != nil {
			t.Fatalf("Start(%s): %v", id, err)
		}
	}
	return s
}

// stepOf returns step i of the shipped quest id.
func stepOf(t *testing.T, s *session.Session, id string, i int) quest.Step {
	t.Helper()
	def, ok := s.Log().Definition(id)
	if !ok || i >= len(def.Steps) {
		t.Fatalf("quest %s has no step %d", id, i)
	}
	return def.Steps[i]
}

// shownBy asks s, as the game does, whether a map item lies there now.
func shownBy(s *session.Session) func(string, world.ItemSpawn) bool {
	return func(mapName string, it world.ItemSpawn) bool {
		return s.ItemShown(session.ItemKey{Map: mapName, ObjectID: it.ObjectID}, it.Quest)
	}
}

func TestTarget_LeadsToTheQuestStepOnThisMapOrTheWarpTowardsIt(t *testing.T) {
	atlas := realAtlas(t)
	tests := []struct {
		name   string
		quest  string
		step   int
		map_   string
		player geom.Vec
		picked []int // meadow berry object ids already picked up
		want   geom.Vec
	}{
		{"going to the meadow from the house takes the house door", "missing_hat", 0, "house", geom.Vec{X: 88, Y: 120}, nil, houseDoor},
		{"going to the meadow from the village takes the meadow warp", "missing_hat", 0, "village", geom.Vec{X: 328, Y: 312}, nil, villageMeadow},
		{"the hat lies on the meadow", "missing_hat", 1, "meadow", geom.Vec{X: 56, Y: 256}, nil, meadowHat},
		{"the hat is reached from the village by the meadow warp", "missing_hat", 1, "village", geom.Vec{X: 328, Y: 312}, nil, villageMeadow},
		// From (370,340), berry 163 at (368,344) is the nearest.
		{"the nearest berry is picked", "berry_pie", 0, "meadow", geom.Vec{X: 370, Y: 340}, nil, geom.Vec{X: 368, Y: 344}},
		// From (330,298), berry 159 at (328,296) is nearest; once picked,
		// berry 160 at (360,288) is about 31.6 away, berry 162 at (344,328)
		// about 33.1.
		{"a picked berry is skipped for the next nearest", "berry_pie", 0, "meadow", geom.Vec{X: 330, Y: 298}, []int{159}, geom.Vec{X: 360, Y: 288}},
		{"the badger is reached from the meadow by the village warp", "berry_pie", 1, "meadow", geom.Vec{X: 56, Y: 256}, nil, meadowVillage},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := realSession(t, tc.quest)
			for _, id := range tc.picked {
				if err := s.Collect(session.ItemKey{Map: "meadow", ObjectID: id}, "berry"); err != nil {
					t.Fatalf("Collect(berry %d): %v", id, err)
				}
			}
			here := guide.Here{Map: tc.map_, Player: tc.player, ItemShown: shownBy(s)}

			got, ok := atlas.Target(stepOf(t, s, tc.quest, tc.step), here)
			if !ok || got != tc.want {
				t.Errorf("Target = %v, %v; want %v, true", got, ok, tc.want)
			}
		})
	}
}

func TestTarget_TalkingToAVillagerOnThisMapLeadsToWhereItWandersNow(t *testing.T) {
	atlas := realAtlas(t)
	s := realSession(t, "berry_pie")
	scene, err := world.NewScene(nil, assets.LoadMap, "village")
	if err != nil {
		t.Fatalf("NewScene(village): %v", err)
	}
	talk := stepOf(t, s, "berry_pie", 1)
	here := func() guide.Here {
		return guide.Here{Map: scene.MapName(), Player: scene.PlayerPos(), NPCPos: scene.NPCPos, ItemShown: shownBy(s)}
	}

	if got, ok := atlas.Target(talk, here()); !ok || got != badgerSpawn {
		t.Fatalf("Target before the badger moved = %v, %v; want its spawn %v, true", got, ok, badgerSpawn)
	}
	// Ten seconds of standing still, at 60 ticks per second, give the badger
	// time to wander off its spawn.
	frame := engine.Frame{View: engine.View{Scale: 1, W: 320, H: 180}, DT: 1.0 / 60}
	for range 600 {
		if err := scene.Update(frame); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}
	live, _ := scene.NPCPos("baker_badger")
	if live == badgerSpawn {
		t.Fatalf("the badger never left its spawn %v; the test needs it to wander", badgerSpawn)
	}

	if got, ok := atlas.Target(talk, here()); !ok || got != live {
		t.Errorf("Target after the badger wandered = %v, %v; want its live position %v, true", got, ok, live)
	}
}

func TestTarget_StepsWithoutAKnownOrReachableTargetGiveNone(t *testing.T) {
	atlas := realAtlas(t)
	s := realSession(t, "missing_hat") // berry_pie not started: its berries are hidden
	tests := []struct {
		name string
		step quest.Step
		map_ string
	}{
		{"goto on the map already reached", quest.Step{Type: quest.GoTo, Target: "meadow"}, "meadow"},
		{"goto a map no warp leads to", quest.Step{Type: quest.GoTo, Target: "testroom"}, "village"},
		{"goto from a map no warp leads out of", quest.Step{Type: quest.GoTo, Target: "village"}, "testroom"},
		{"talk to a villager on no map", quest.Step{Type: quest.Talk, NPC: "nobody"}, "village"},
		{"collect an item shown nowhere", quest.Step{Type: quest.Collect, Item: "berry", Count: 5}, "meadow"},
		{"befriend", quest.Step{Type: quest.Befriend, Critter: "bunny"}, "meadow"},
		{"find", quest.Step{Type: quest.Find, Target: "acorn"}, "meadow"},
		{"puzzle", quest.Step{Type: quest.Puzzle, Room: "cave"}, "meadow"},
		{"defeat", quest.Step{Type: quest.Defeat, Enemy: "slime", Count: 1}, "meadow"},
		{"clear", quest.Step{Type: quest.Clear, Room: "cave"}, "meadow"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			here := guide.Here{Map: tc.map_, Player: geom.Vec{X: 56, Y: 256}, ItemShown: shownBy(s)}
			if got, ok := atlas.Target(tc.step, here); ok {
				t.Errorf("Target = %v, true; want no target", got)
			}
		})
	}
}
