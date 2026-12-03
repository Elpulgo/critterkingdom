package main

import (
	"errors"
	"fmt"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// arenaMap returns a 6 by 5 tile Tiled map, 96 by 80 world pixels, with no
// walls, whose objects layer holds the critter's spawn at (24,40), a Sulky
// Slime at (24,56) in front of it, and the extra objects. Tiled positions
// are 8 times world pixels.
func arenaMap(extra string) []byte {
	return fmt.Appendf(nil, `{
		"orientation": "orthogonal", "infinite": false,
		"width": 6, "height": 5, "tilewidth": 128, "tileheight": 128,
		"properties": [{"name": "biome", "type": "string", "value": "arena"}],
		"layers": [
			{"name": "collision", "type": "objectgroup", "objects": []},
			{"name": "objects", "type": "objectgroup", "objects": [
				{"id": 1, "name": "start", "type": "player_spawn", "x": 192, "y": 320, "point": true},
				{"id": 2, "type": "enemy", "x": 192, "y": 448, "point": true,
					"properties": [{"name": "enemy", "type": "string", "value": "sulky_slime"}]}%s
			]}
		]
	}`, extra)
}

func TestFight_ASlimeCalmedByASwingInThePlaythroughsSceneCountsTowardsTheActiveQuest(t *testing.T) {
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	tests := []struct {
		name string
		// extra is more objects for the arena's objects layer.
		extra string
		step  string
		// wantStep, wantCount and wantOf are the quest's progress after
		// the swing.
		wantStep, wantCount, wantOf int
	}{
		{
			name:     "the defeat goes up by one",
			step:     `{"type": "defeat", "enemy": "sulky_slime", "count": 3, "icon": "stick"}`,
			wantStep: 0, wantCount: 1, wantOf: 3,
		},
		{
			// The room "cellar" covers the whole arena; the slime is the
			// only enemy in it, so calming it clears the room.
			name:     "the cleared room finishes the clear step",
			extra:    `, {"id": 3, "name": "cellar", "type": "room", "x": 0, "y": 0, "width": 768, "height": 640}`,
			step:     `{"type": "clear", "room": "cellar", "icon": "stick"}`,
			wantStep: 1, wantCount: 0, wantOf: 1,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			play := newFightSession(t, items, tc.step)
			load := func(name string) (*world.Map, error) {
				if name != "arena" {
					return nil, errors.New("not found")
				}
				return world.LoadMap(arenaMap(tc.extra))
			}
			opts := append(fightOptions(play), world.WithEnemies(enemies))
			scene, err := world.NewScene(nil, load, "arena", opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			// A paw press with nothing else in front swings the stick down
			// at the one-HP slime; 20 more ticks let the swing end.
			view := engine.View{Scale: 1, W: 96, H: 64}
			frames := []engine.Frame{{Input: engine.Input{Paw: true}, View: view, DT: 1.0 / 60}}
			for range 20 {
				frames = append(frames, engine.Frame{View: view, DT: 1.0 / 60})
			}
			for _, f := range frames {
				if err := scene.Update(f); err != nil {
					t.Fatalf("Update: %v", err)
				}
			}

			step, count, of, ok := play.Log().Progress("fight")
			if !ok {
				t.Fatal("Progress: the quest is not active")
			}
			if step != tc.wantStep || count != tc.wantCount || of != tc.wantOf {
				t.Errorf("progress after the swing = step %d, %d/%d; want step %d, %d/%d",
					step, count, of, tc.wantStep, tc.wantCount, tc.wantOf)
			}
		})
	}
}

// newFightSession returns a session whose one quest, "fight", is active on
// step, followed by talking to Baker Badger.
func newFightSession(t *testing.T, items *inventory.Catalog, step string) *session.Session {
	t.Helper()
	def, err := quest.Parse(fmt.Appendf(nil, `{
		"id": "fight", "giver": "baker_badger",
		"title": {"en": "Fight", "sv": "Strid"},
		"steps": [%s, {"type": "talk", "npc": "baker_badger", "icon": "speech"}],
		"reward": {"item": "cookie"}
	}`, step))
	if err != nil {
		t.Fatalf("Parse: %v", err)
	}
	play := session.New([]quest.Definition{def}, items)
	if err := play.Log().Start("fight"); err != nil {
		t.Fatalf("Start: %v", err)
	}
	return play
}

// hallMap is a 6 by 10 tile Tiled map, 96 by 160 world pixels, with no
// walls, whose objects layer holds the critter's spawn at (24,28) and a
// Thistle Beast at (24,100), straight down the hall from it: 72 px below the
// swing's origin, past the stick's reach and aim but within a sparkle's
// 96 px range. Tiled positions are 8 times world pixels.
var hallMap = []byte(`{
	"orientation": "orthogonal", "infinite": false,
	"width": 6, "height": 10, "tilewidth": 128, "tileheight": 128,
	"properties": [{"name": "biome", "type": "string", "value": "arena"}],
	"layers": [
		{"name": "collision", "type": "objectgroup", "objects": []},
		{"name": "objects", "type": "objectgroup", "objects": [
			{"id": 1, "name": "start", "type": "player_spawn", "x": 192, "y": 224, "point": true},
			{"id": 2, "type": "enemy", "x": 192, "y": 800, "point": true,
				"properties": [{"name": "enemy", "type": "string", "value": "thistle_beast"}]}
		]}
	]
}`)

func TestFight_OnlyTheSparkleWandInUseShootsASparkleThatHitsAnOutOfReachEnemyForTwo(t *testing.T) {
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	// The two-HP beast is defeated by one sparkle only if it hits for 2,
	// and the Sturdy Stick's 2-damage swing cannot reach it.
	tests := []struct {
		name    string
		weapons []string
		want    []combat.EnemyDefeated
	}{
		{"the Sparkle Wand after the Sturdy Stick", []string{"sturdy_stick", "sparkle_wand"}, []combat.EnemyDefeated{{EnemyID: "thistle_beast"}}},
		{"only the Sturdy Stick", []string{"sturdy_stick"}, nil},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(shippedContent(t))
			for _, w := range tc.weapons {
				play.GrantWeapon(w)
			}
			var defeated []combat.EnemyDefeated
			load := func(name string) (*world.Map, error) {
				if name != "hall" {
					return nil, errors.New("not found")
				}
				return world.LoadMap(hallMap)
			}
			// Peaceful keeps the beast asleep where it stands.
			opts := append(weaponOptions(play), world.WithEnemies(enemies), world.WithPeaceful(),
				world.WithEnemyDefeated(func(ev combat.EnemyDefeated) { defeated = append(defeated, ev) }))
			scene, err := world.NewScene(nil, load, "hall", opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			// One paw press swings down the hall; 1.5 s more is past the
			// longest a sparkle flies.
			view := engine.View{Scale: 1, W: 96, H: 160}
			frames := []engine.Frame{{Input: engine.Input{Paw: true}, View: view, DT: 1.0 / 60}}
			for range 90 {
				frames = append(frames, engine.Frame{View: view, DT: 1.0 / 60})
			}
			for _, f := range frames {
				if err := scene.Update(f); err != nil {
					t.Fatalf("Update: %v", err)
				}
			}

			if !slices.Equal(defeated, tc.want) {
				t.Errorf("defeats after one paw press = %+v; want %+v", defeated, tc.want)
			}
		})
	}
}
