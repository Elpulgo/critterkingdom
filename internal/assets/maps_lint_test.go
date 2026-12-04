package assets_test

import (
	"math"
	"reflect"
	"sort"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// The content lint: rules every embedded map must keep, so a broken or
// unreachable warp fails the tests instead of a game.

// loadEmbeddedMaps loads every map MapNames lists, by name.
func loadEmbeddedMaps(t *testing.T) map[string]*world.Map {
	t.Helper()
	names, err := assets.MapNames()
	if err != nil {
		t.Fatalf("MapNames: %v", err)
	}
	if len(names) == 0 {
		t.Fatal("MapNames returned no maps")
	}
	maps := make(map[string]*world.Map, len(names))
	for _, name := range names {
		m, err := assets.LoadMap(name)
		if err != nil {
			t.Fatalf("LoadMap(%s): %v", name, err)
		}
		maps[name] = m
	}
	return maps
}

// namedSpawn is a player_spawn object of a map.
type namedSpawn struct {
	name string
	pos  geom.Vec
}

// spawnsOf lists the player_spawn objects of m's objects layer.
func spawnsOf(m *world.Map) []namedSpawn {
	var spawns []namedSpawn
	if l := m.ObjectLayer("objects"); l != nil {
		for _, o := range l.Objects {
			if o.Type == "player_spawn" {
				spawns = append(spawns, namedSpawn{o.Name, geom.Vec{X: o.X, Y: o.Y}})
			}
		}
	}
	return spawns
}

func TestEmbeddedMaps_EveryWarpLeadsToAnExistingMapAndSpawn(t *testing.T) {
	for name, m := range loadEmbeddedMaps(t) {
		for _, w := range m.Warps() {
			if _, _, err := world.ResolveWarp(assets.LoadMap, w); err != nil {
				t.Errorf("map %s: warp at %v: %v", name, w.Rect, err)
			}
		}
	}
}

func TestEmbeddedMaps_SpawnsStandOnOpenGroundOutsideEveryWarp(t *testing.T) {
	for name, m := range loadEmbeddedMaps(t) {
		if _, ok := m.DefaultSpawn(); !ok {
			t.Errorf("map %s has no player_spawn to start on", name)
		}
		size := m.Size()
		for _, s := range spawnsOf(m) {
			if s.pos.X <= 0 || s.pos.X >= size.X || s.pos.Y <= 0 || s.pos.Y >= size.Y {
				t.Errorf("map %s: spawn %q at %v is outside the map (0,0)..%v", name, s.name, s.pos, size)
				continue
			}
			col, row := int(s.pos.X/m.TileSize), int(s.pos.Y/m.TileSize)
			if m.Collision.Solid(col, row) {
				t.Errorf("map %s: spawn %q stands on solid cell (%d, %d)", name, s.name, col, row)
			}
			if w, ok := m.WarpAt(s.pos); ok {
				t.Errorf("map %s: spawn %q at %v is inside the warp to %s/%s, so arriving warps straight away", name, s.name, s.pos, w.TargetMap, w.TargetSpawn)
			}
		}
	}
}

func TestEmbeddedMaps_EveryWarpCanBeWalkedToFromEverySpawn(t *testing.T) {
	for name, m := range loadEmbeddedMaps(t) {
		for _, s := range spawnsOf(m) {
			reached := openCellsReachableFrom(m, int(s.pos.X/m.TileSize), int(s.pos.Y/m.TileSize))
			for _, w := range m.Warps() {
				if !anyCellReached(m, reached, w.Rect) {
					t.Errorf("map %s: the warp to %s/%s at %v cannot be walked to from spawn %q", name, w.TargetMap, w.TargetSpawn, w.Rect, s.name)
				}
			}
		}
	}
}

// A gate never closes on the critter's feet box, so a critter arriving on a
// spawn whose feet box reaches into a gate's cells holds that gate open and
// can walk straight through it.
func TestEmbeddedMaps_NoSpawnPutsTheCrittersFeetOnAGate(t *testing.T) {
	for name, m := range loadEmbeddedMaps(t) {
		for _, s := range spawnsOf(m) {
			feet := entity.NewPlayer(s.pos).Box()
			for _, g := range m.Gates() {
				c0, r0 := math.Floor(g.Rect.Min.X/m.TileSize), math.Floor(g.Rect.Min.Y/m.TileSize)
				c1, r1 := math.Ceil(g.Rect.Max.X/m.TileSize), math.Ceil(g.Rect.Max.Y/m.TileSize)
				cells := geom.Rect{
					Min: geom.Vec{X: c0 * m.TileSize, Y: r0 * m.TileSize},
					Max: geom.Vec{X: c1 * m.TileSize, Y: r1 * m.TileSize},
				}
				if overlaps(feet, cells) {
					t.Errorf("map %s: a critter on spawn %q stands with its feet %v on the cells %v of gate object %d, so that gate never closes on it", name, s.name, feet, cells, g.ObjectID)
				}
			}
		}
	}
}

func TestEmbeddedMaps_SpawnZonesLieInsideTheMapClearOfWarpsAndSpawnsOnReachableGround(t *testing.T) {
	for name, m := range loadEmbeddedMaps(t) {
		bounds := geom.Rect{Max: m.Size()}
		spawns := spawnsOf(m)
		for _, z := range m.SpawnZones() {
			if z.Rect.Min.X < bounds.Min.X || z.Rect.Min.Y < bounds.Min.Y || z.Rect.Max.X > bounds.Max.X || z.Rect.Max.Y > bounds.Max.Y {
				t.Errorf("map %s: spawn zone %s at %v reaches outside the map %v", name, z.ID, z.Rect, bounds)
			}
			for _, w := range m.Warps() {
				if overlaps(z.Rect, w.Rect) {
					t.Errorf("map %s: spawn zone %s at %v overlaps the warp to %s/%s at %v", name, z.ID, z.Rect, w.TargetMap, w.TargetSpawn, w.Rect)
				}
			}
			for _, s := range spawns {
				if z.Rect.Contains(s.pos) {
					t.Errorf("map %s: spawn zone %s at %v covers spawn %q at %v", name, z.ID, z.Rect, s.name, s.pos)
				}
				reached := openCellsReachableFrom(m, int(s.pos.X/m.TileSize), int(s.pos.Y/m.TileSize))
				if !anyCellReached(m, reached, z.Rect) {
					t.Errorf("map %s: spawn zone %s at %v has no open cell that can be walked to from spawn %q", name, z.ID, z.Rect, s.name)
				}
			}
		}
	}
}

func TestEmbeddedMaps_EverySpawnZoneHasASpeciesThatComesOutByDay(t *testing.T) {
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	// The world the game hands the spawner when a run starts: every new scene
	// starts by day (time of day is not saved, so every load does too), and
	// quest flags, companions and the daily visitor are not wired in yet.
	day := critter.World{TimeOfDay: critter.Day}
	for name, m := range loadEmbeddedMaps(t) {
		for _, z := range m.SpawnZones() {
			found := false
			for i := range species {
				if species[i].Habitat == z.Habitat && species[i].Active(day) {
					found = true
					break
				}
			}
			if !found {
				t.Errorf("map %s: spawn zone %s has habitat %q, which no species of critters.json lives in by day", name, z.ID, z.Habitat)
			}
		}
	}
}

func TestEmbeddedMaps_EverySpeciesCanBeMetOnAPlayableMapByDayOrByNight(t *testing.T) {
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	if len(species) == 0 {
		t.Fatal("LoadCritters returned no species")
	}
	// The playable world: the maps the critter can walk to from the start,
	// some only once a bridge, gate or light lets it through. A fixed list,
	// so a species only a test map shows is still reported.
	habitats := map[string]bool{}
	for _, name := range []string{"village", "meadow", "woods", "pebble_beach", "glow_cave"} {
		m, err := assets.LoadMap(name)
		if err != nil {
			t.Fatalf("LoadMap(%s): %v", name, err)
		}
		for _, z := range m.SpawnZones() {
			habitats[z.Habitat] = true
		}
	}
	for i := range species {
		sp := &species[i]
		if !habitats[sp.Habitat] {
			t.Errorf("species %s lives in habitat %q, but none of the playable maps village, meadow, woods, pebble_beach and glow_cave has a spawn zone of it, so it can never be met", sp.ID, sp.Habitat)
		}
		// Quest flags, companions and the daily visitor do not reach the
		// spawner yet, so only the time of day can let a species out.
		if !sp.Active(critter.World{TimeOfDay: critter.Day}) && !sp.Active(critter.World{TimeOfDay: critter.Night}) {
			t.Errorf("species %s is about neither by day nor by night, so it can never be met", sp.ID)
		}
	}
}

func TestEmbeddedMaps_VillagersStartOnOpenGroundAndWanderInsideTheMapClearOfWarps(t *testing.T) {
	for name, m := range loadEmbeddedMaps(t) {
		size := m.Size()
		for _, n := range m.NPCs() {
			if n.Pos.X <= 0 || n.Pos.X >= size.X || n.Pos.Y <= 0 || n.Pos.Y >= size.Y {
				t.Errorf("map %s: npc %q (object %d) starts at %v, outside the map (0,0)..%v", name, n.ID, n.ObjectID, n.Pos, size)
			} else if col, row := int(n.Pos.X/m.TileSize), int(n.Pos.Y/m.TileSize); m.Collision.Solid(col, row) {
				t.Errorf("map %s: npc %q (object %d) starts on solid cell (%d, %d)", name, n.ID, n.ObjectID, col, row)
			}
			if w, ok := m.WarpAt(n.Pos); ok {
				t.Errorf("map %s: npc %q (object %d) starts at %v inside the warp to %s/%s", name, n.ID, n.ObjectID, n.Pos, w.TargetMap, w.TargetSpawn)
			}
			if n.Area.Min.X < 0 || n.Area.Min.Y < 0 || n.Area.Max.X > size.X || n.Area.Max.Y > size.Y {
				t.Errorf("map %s: npc %q (object %d) wanders in %v, which reaches outside the map (0,0)..%v", name, n.ID, n.ObjectID, n.Area, size)
			}
			for _, w := range m.Warps() {
				if overlaps(n.Area, w.Rect) {
					t.Errorf("map %s: npc %q (object %d) wanders in %v, which overlaps the warp to %s/%s at %v", name, n.ID, n.ObjectID, n.Area, w.TargetMap, w.TargetSpawn, w.Rect)
				}
			}
		}
	}
}

func TestEmbeddedMaps_MusicIsEmptyOrAShippedLoop(t *testing.T) {
	for name, m := range loadEmbeddedMaps(t) {
		if m.Music == "" {
			continue
		}
		if _, err := assets.LoadMusic(m.Music); err != nil {
			t.Errorf("map %s plays music %q, which is not a shipped loop: %v", name, m.Music, err)
		}
	}
}

func TestEmbeddedMaps_VillageHasGrandmaHedgehogBakerBadgerMayorOwlAndPipMouse(t *testing.T) {
	m, err := assets.LoadMap("village")
	if err != nil {
		t.Fatalf("LoadMap(village): %v", err)
	}
	got := []string{}
	for _, n := range m.NPCs() {
		got = append(got, n.ID)
	}
	sort.Strings(got)
	want := []string{"baker_badger", "grandma_hedgehog", "mayor_owl", "pip_mouse"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("village villagers = %v; want %v", got, want)
	}
}

func TestEmbeddedMaps_VillageJoinsTheHouseAndTheMeadowBothWays(t *testing.T) {
	maps := loadEmbeddedMaps(t)
	got := make(map[string][]string, len(maps))
	for name, m := range maps {
		dests := []string{}
		for _, w := range m.Warps() {
			dests = append(dests, w.TargetMap+"/"+w.TargetSpawn)
		}
		sort.Strings(dests)
		got[name] = dests
	}
	want := map[string][]string{
		"bramble_thicket": {"woods/from_thicket"},
		"bristleconeroom": {},
		"crabroom":        {},
		"dark_test":       {},
		"gate_test":       {},
		"glow_cave":       {"meadow/from_cave"},
		"grubroom":        {},
		"house":           {"village/from_house"},
		"meadow":          {"glow_cave/from_meadow", "village/from_meadow", "woods/from_meadow"},
		"pebble_beach":    {"shell_grotto/from_pebble_beach", "woods/from_beach"},
		"puzzle_test":     {},
		"queenroom":       {},
		"shell_grotto":    {"pebble_beach/from_grotto"},
		"testroom":        {},
		"tree_roots":      {"village/from_roots"},
		"village":         {"house/from_village", "meadow/from_village", "tree_roots/from_village"},
		"woods":           {"bramble_thicket/from_woods", "meadow/from_woods", "pebble_beach/from_woods"},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("warps by map = %v; want %v", got, want)
	}
}

func TestEmbeddedMaps_EnemiesAreKnownStandOnOpenGroundAndNeverInTheVillage(t *testing.T) {
	defs := enemyDefsByID(t)
	for name, m := range loadEmbeddedMaps(t) {
		enemies := m.Enemies()
		if (m.Biome == "village" || m.Biome == "house") && len(enemies) > 0 {
			t.Errorf("map %s has biome %s, part of the village, but %d enemy objects; enemies never appear in the village", name, m.Biome, len(enemies))
		}
		size := m.Size()
		for _, e := range enemies {
			if _, ok := defs[e.EnemyID]; !ok {
				t.Errorf("map %s: enemy object %d names %q, which enemies.json does not define", name, e.ObjectID, e.EnemyID)
			}
			if e.Pos.X <= 0 || e.Pos.X >= size.X || e.Pos.Y <= 0 || e.Pos.Y >= size.Y {
				t.Errorf("map %s: enemy object %d at %v is outside the map (0,0)..%v", name, e.ObjectID, e.Pos, size)
				continue
			}
			col, row := int(e.Pos.X/m.TileSize), int(e.Pos.Y/m.TileSize)
			if m.Collision.Solid(col, row) {
				t.Errorf("map %s: enemy object %d (%s) stands on solid cell (%d, %d)", name, e.ObjectID, e.EnemyID, col, row)
			}
		}
	}
}

func TestEmbeddedMaps_MeadowAndTestRoomHoldEveryEnemyAndStartAScene(t *testing.T) {
	defs, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	cases := []struct {
		name string
		want []string
	}{
		// The meadow's three slimes are the ones "Slimes in the Berry Patch" asks for.
		{"meadow", []string{"grumpy_mushroom", "sulky_slime", "sulky_slime", "sulky_slime", "thistle_beast"}},
		{"testroom", []string{"grumpy_mushroom", "sulky_slime", "thistle_beast"}},
	}
	for _, tc := range cases {
		name := tc.name
		t.Run(name, func(t *testing.T) {
			m, err := assets.LoadMap(name)
			if err != nil {
				t.Fatalf("LoadMap(%s): %v", name, err)
			}
			var ids []string
			for _, e := range m.Enemies() {
				ids = append(ids, e.EnemyID)
			}
			sort.Strings(ids)
			if !reflect.DeepEqual(ids, tc.want) {
				t.Errorf("enemies = %v; want %v", ids, tc.want)
			}
			if _, err := world.NewScene(nil, assets.LoadMap, name, world.WithEnemies(defs)); err != nil {
				t.Errorf("NewScene(%s) with the embedded enemies: %v", name, err)
			}
		})
	}
}

func TestEmbeddedMaps_OnLittleExplorerTheMeadowKeepsItsSlimeAndTheTestRoomItsSlimeAndMushroom(t *testing.T) {
	want := map[string][]string{
		"meadow":   {"sulky_slime", "sulky_slime", "sulky_slime"},
		"testroom": {"grumpy_mushroom", "sulky_slime"},
	}
	for name, wantIDs := range want {
		m, err := assets.LoadMap(name)
		if err != nil {
			t.Fatalf("LoadMap(%s): %v", name, err)
		}
		var ids []string
		for _, e := range m.Enemies() {
			if !e.ExplorerOnly {
				ids = append(ids, e.EnemyID)
			}
		}
		sort.Strings(ids)
		if !reflect.DeepEqual(ids, wantIDs) {
			t.Errorf("map %s: enemies not marked explorer_only = %v; want %v", name, ids, wantIDs)
		}
	}
}

func TestEmbeddedMaps_NoEnemyOnTheMeadowOrInTheTestRoomNoticesACritterOnASpawn(t *testing.T) {
	notice := map[string]float64{
		combat.BehaviourHopToward: combat.HopNoticeRange,
		combat.BehaviourCharge:    combat.ChargeNoticeRange,
		combat.BehaviourPuff:      combat.PuffNoticeRange,
	}
	defs := enemyDefsByID(t)
	for _, name := range []string{"meadow", "testroom"} {
		m, err := assets.LoadMap(name)
		if err != nil {
			t.Fatalf("LoadMap(%s): %v", name, err)
		}
		for _, s := range spawnsOf(m) {
			for _, e := range m.Enemies() {
				r, ok := notice[defs[e.EnemyID].Behaviour]
				if !ok {
					t.Fatalf("map %s: enemy object %d (%s) has no known behaviour", name, e.ObjectID, e.EnemyID)
				}
				if d := e.Pos.Sub(s.pos).Len(); d <= r {
					t.Errorf("map %s: %s at %v is %.1f from spawn %q, within its notice range %v, so it attacks a critter arriving there", name, e.EnemyID, e.Pos, d, s.name, r)
				}
			}
		}
	}
}

func TestEmbeddedMaps_TheBossRoomHoldsOneGrubOnOpenGroundOutOfNoticeOfTheSpawnAndPlaysTheBossLoop(t *testing.T) {
	m, err := assets.LoadMap("grubroom")
	if err != nil {
		t.Fatalf("LoadMap(grubroom): %v", err)
	}
	if n := len(m.Enemies()); n != 0 {
		t.Errorf("grubroom has %d enemy objects; want none, the Grub fights alone", n)
	}
	bosses := m.Bosses()
	if len(bosses) != 1 || bosses[0].BossID != "grumbling_grub" {
		t.Fatalf("grubroom bosses = %+v; want exactly one grumbling_grub", bosses)
	}
	grub := bosses[0]
	if col, row := int(grub.Pos.X/m.TileSize), int(grub.Pos.Y/m.TileSize); m.Collision.Solid(col, row) {
		t.Errorf("the Grub (object %d) stands on solid cell (%d, %d)", grub.ObjectID, col, row)
	}
	spawns := spawnsOf(m)
	if len(spawns) == 0 {
		t.Fatal("grubroom has no player_spawn")
	}
	for _, s := range spawns {
		if d := grub.Pos.Sub(s.pos).Len(); d <= combat.GrubNoticeRange {
			t.Errorf("the Grub at %v is %.1f from spawn %q, within its notice range %v, so it starts its script on a critter that has just arrived", grub.Pos, d, s.name, combat.GrubNoticeRange)
		}
		// A full roll is 120 px (80 px/s for 1.5 s). Toward a critter coming
		// from the spawn, the Grub's 24 by 12 feet box finds open ground all
		// the way, so the Grub rolls across the room instead of stopping at
		// a rock.
		dir := s.pos.Sub(grub.Pos).Normalized()
		for d := 0.0; d <= 120; d++ {
			feet := grub.Pos.Add(dir.Scale(d))
			box := geom.Rect{Min: geom.Vec{X: feet.X - 12, Y: feet.Y - 12}, Max: feet}
			if col, row, ok := solidCellUnder(m, box); ok {
				t.Errorf("rolling from %v toward spawn %q, the Grub runs into solid cell (%d, %d) after %v px; want 120 px of open ground", grub.Pos, s.name, col, row, d)
				break
			}
		}
	}

	// The recording audio stands in for the audio device.
	music := &recordingAudio{}
	if _, err := world.NewScene(nil, assets.LoadMap, "grubroom", world.WithAudio(music)); err != nil {
		t.Fatalf("NewScene(grubroom): %v", err)
	}
	if want := []string{"boss"}; !reflect.DeepEqual(music.tracks, want) {
		t.Errorf("music asked for = %v; want %v, the bouncy boss loop", music.tracks, want)
	}
}

// bossFeetBox is, by boss id, the half-width and height of the collision box
// that boss's own entity type checks its feet against, mirroring the private
// constants each entity.* feetBox uses (entity.Grub: grubFeetHalfWidth,
// grubFeetHeight = 12, 12; entity.Bristlecone: bristleconeFeetHalfWidth,
// bristleconeFeetHeight = 18, 18; entity.CrankyCrab: crabFeetHalfWidth,
// crabFeetHeight = 20, 20; entity.QueenGrumblebee: queenFeetHalfWidth,
// queenFeetHeight = 20, 20). A boss id missing from this table fails the
// lint below loudly, rather than skipping it.
var bossFeetBox = map[string]struct{ halfWidth, height float64 }{
	"grumbling_grub":   {12, 12},
	"bristlecone":      {18, 18},
	"cranky_crab":      {20, 20},
	"queen_grumblebee": {20, 20},
}

// TestEmbeddedMaps_EveryBossStandsWithItsFeetBoxOnOpenGround checks the boss
// marker's whole feet box against the collision grid, not only its point: a
// marker whose point sits on open ground but whose feet box reaches into a
// solid cell still blocks that boss's own movement against walls (see the
// Bramble Thicket's Bristlecone, which never used to roll at all).
func TestEmbeddedMaps_EveryBossStandsWithItsFeetBoxOnOpenGround(t *testing.T) {
	for name, m := range loadEmbeddedMaps(t) {
		for _, b := range m.Bosses() {
			dims, ok := bossFeetBox[b.BossID]
			if !ok {
				t.Errorf("map %s: boss object %d names %q, which has no known feet box size for this lint", name, b.ObjectID, b.BossID)
				continue
			}
			box := geom.Rect{
				Min: geom.Vec{X: b.Pos.X - dims.halfWidth, Y: b.Pos.Y - dims.height},
				Max: geom.Vec{X: b.Pos.X + dims.halfWidth, Y: b.Pos.Y},
			}
			if col, row, ok := solidCellUnder(m, box); ok {
				t.Errorf("map %s: boss object %d (%s) at %v has its feet box on solid cell (%d, %d); want every cell under its feet open", name, b.ObjectID, b.BossID, b.Pos, col, row)
			}
		}
	}
}

func TestEmbeddedMaps_InTheBossRoomTheGrubIsBeatenByOneSwingPerSulkAndBefriendedByAPaw(t *testing.T) {
	var befriended []world.BossBefriended
	f := newBossFighter(t, world.WithBossBefriended(func(b world.BossBefriended) {
		befriended = append(befriended, b)
	}))
	grub := f.grub

	// The critter walks north from the spawn until the Grub notices it.
	for tick := 0; grub.Stage() == combat.GrubIdle; tick++ {
		if tick == 300 {
			t.Fatalf("the Grub at %v did not notice the critter walking north to %v", grub.Pos, f.feet)
		}
		f.step(engine.Input{Move: geom.Vec{Y: -1}})
	}
	// It then fights: out of each roll's line, away from each spit and up
	// to the Grub to hit it once in each sulk.
	for tick := 0; f.hits < 5; tick++ {
		if tick == 6000 {
			t.Fatalf("%d hits landed in 6000 ticks; want 5, one per sulk", f.hits)
		}
		f.fight()
	}
	if !grub.Hungry() || grub.Stars() != 0 {
		t.Fatalf("after five hits: hungry %v with %d stars; want hungry with 0", grub.Hungry(), grub.Stars())
	}
	if _, _, ok := f.s.BossStars(); ok {
		t.Error("BossStars ok for the hungry Grub; want the star row gone")
	}

	// It walks up to the hungry Grub and paws it.
	for tick := 0; grub.Pos.Sub(f.feet).Len() > bossHitReach; tick++ {
		if tick == 600 {
			t.Fatalf("the critter at %v did not reach the hungry Grub at %v", f.feet, grub.Pos)
		}
		f.step(engine.Input{Move: grub.Pos.Sub(f.feet).Normalized()})
	}
	f.step(engine.Input{Paw: true})

	want := []world.BossBefriended{{Boss: "grumbling_grub", Sticker: "grumbling_grub"}}
	if !reflect.DeepEqual(befriended, want) {
		t.Errorf("befriended %v after a paw beside the hungry Grub; want %v", befriended, want)
	}
	if !grub.Friend() {
		t.Error("the fed Grub is not a friend")
	}
}

const (
	// bossHitReach is how close, feet to feet, the fighter walks to the
	// Grub before it swings its stick at it.
	bossHitReach = 16.0
	// blobClearance is how far, from the middle of its hurt-box to a blob's
	// path, the fighter keeps from a blob coming at it.
	blobClearance = 26.0
	// cornerInset is how far from the floor's corners the fighter waits
	// for a spit, so it has room to step aside.
	cornerInset = 30.0
)

// bossFighter plays the critter in a fight with the Grub in grubroom, through
// the scene's frames alone. The scene does not tell where the critter is, so
// the fighter follows its feet from its own steps: grubroom's floor is open
// inside its one-tile wall, so each 1/60 s step moves the feet 1.2 px
// (entity.WalkSpeed, 72 px/s) and the wall stops them at the floor's edge,
// except during a swing, when the critter stands still.
type bossFighter struct {
	t     *testing.T
	s     *world.Scene
	grub  *entity.Grub
	feet  geom.Vec  // the critter's feet, followed from its steps
	floor geom.Rect // where the critter's feet can go
	hits  int       // hits that landed: stars the Grub has lost
	still int       // ticks left of the swing under way, standing still

	stage     combat.GrubStage // the Grub's stage in the last tick
	sulkStars int              // the Grub's stars when its sulk began
	side      geom.Vec         // the way out of the current roll's line
	spin      float64          // the way, 1 or -1, round the Grub during a spit
}

// newBossFighter starts a scene on grubroom with opts and a fighter for it.
func newBossFighter(t *testing.T, opts ...world.Option) *bossFighter {
	t.Helper()
	m, err := assets.LoadMap("grubroom")
	if err != nil {
		t.Fatalf("LoadMap(grubroom): %v", err)
	}
	spawn, ok := m.DefaultSpawn()
	if !ok {
		t.Fatal("grubroom has no player_spawn")
	}
	s, err := world.NewScene(nil, assets.LoadMap, "grubroom", opts...)
	if err != nil {
		t.Fatalf("NewScene(grubroom): %v", err)
	}
	if s.Boss() == nil {
		t.Fatal("grubroom has no boss in the scene")
	}
	// The critter's 12 by 10 feet box stays inside the wall.
	size, wall := m.Size(), m.TileSize
	floor := geom.Rect{
		Min: geom.Vec{X: wall + 6, Y: wall + 10},
		Max: geom.Vec{X: size.X - wall - 6, Y: size.Y - wall},
	}
	return &bossFighter{t: t, s: s, grub: s.Boss(), feet: spawn, floor: floor}
}

// step runs one 1/60 s tick with in and follows the critter's feet. A nap
// rebuilds the Grub, so a different Boss means the critter napped.
func (f *bossFighter) step(in engine.Input) {
	f.t.Helper()
	view := engine.View{Scale: 1, W: 96, H: 64}
	if err := f.s.Update(engine.Frame{Input: in, View: view, DT: 1.0 / 60}); err != nil {
		f.t.Fatalf("Update: %v", err)
	}
	switch {
	case f.still > 0:
		f.still--
	case in.Paw:
		// The paw starts a swing of entity.SwingTime, 15 ticks, this one
		// included.
		f.still = 14
	default:
		f.feet = f.floor.Clamp(f.feet.Add(in.Move.Scale(1.2)))
	}
	if f.s.Boss() != f.grub {
		f.t.Fatalf("the Grub was rebuilt after %d hits; want no nap, the critter keeps out of its way", f.hits)
	}
}

// fight plays one tick of the fight, by the Grub's stage in the last tick:
//   - roll wind-up: walk at right angles to the line from the Grub to the
//     critter, which the roll follows, toward the side with more room;
//   - roll: stand, out of the line;
//   - spit wind-up: walk to the inset corner farthest from the Grub;
//   - spit: while a blob comes at the critter, circle the Grub, always the
//     same way, so it never steps back into an earlier blob's path;
//   - sulk: walk up to the Grub and swing the stick at it with the paw.
func (f *bossFighter) fight() {
	f.t.Helper()
	g := f.grub
	stage := g.Stage()
	entered := stage != f.stage
	if entered && f.stage == combat.GrubSulk && g.Stars() == f.sulkStars {
		f.t.Fatalf("a sulk ended with the Grub still on %d stars; want the swing to land", f.sulkStars)
	}
	if entered && stage == combat.GrubSulk {
		f.sulkStars = g.Stars()
	}
	f.stage = stage
	var move geom.Vec
	switch stage {
	case combat.GrubRollWindUp:
		if entered {
			f.side = f.sideways(f.feet.Sub(g.Pos))
		}
		move = f.side
	case combat.GrubSpitWindUp:
		move = f.towards(f.farCorner())
	case combat.GrubSpit:
		centre := g.Box().Min.Add(g.Box().Max).Scale(0.5)
		out := f.feet.Sub(centre).Normalized()
		round := geom.Vec{X: -out.Y, Y: out.X}
		if entered {
			f.spin = 1
			if side := f.sideways(out); side.X*round.X+side.Y*round.Y < 0 {
				f.spin = -1
			}
		}
		if f.blobComing(centre) {
			move = round.Scale(f.spin)
		}
	case combat.GrubSulk:
		if g.Pos.Sub(f.feet).Len() > bossHitReach {
			move = f.towards(g.Pos)
			break
		}
		// The critter faces the Grub it walked up to, so the swing goes
		// at it.
		f.step(engine.Input{Paw: true})
		f.hits = combat.GrubStars - g.Stars()
		return
	}
	f.step(engine.Input{Move: move})
	f.hits = combat.GrubStars - g.Stars()
}

// blobComing reports whether a blob from the Grub's middle at centre is
// heading for the critter: not yet past it and with its path within
// blobClearance of the middle of the critter's hurt-box.
func (f *bossFighter) blobComing(centre geom.Vec) bool {
	hurt := f.feet.Sub(geom.Vec{Y: 8})
	for _, b := range f.grub.Hazards() {
		blob := b.Min.Add(b.Max).Scale(0.5)
		dir := blob.Sub(centre).Normalized()
		rel := hurt.Sub(blob)
		ahead := rel.X*dir.X + rel.Y*dir.Y
		if ahead > -16 && rel.Sub(dir.Scale(ahead)).Len() < blobClearance {
			return true
		}
	}
	return false
}

// sideways returns the unit vector at right angles to line with more room
// ahead of the critter.
func (f *bossFighter) sideways(line geom.Vec) geom.Vec {
	u := line.Normalized()
	left := geom.Vec{X: -u.Y, Y: u.X}
	if right := left.Scale(-1); f.room(right) > f.room(left) {
		return right
	}
	return left
}

// room returns how far the critter can walk along the unit vector dir before
// the floor's edge.
func (f *bossFighter) room(dir geom.Vec) float64 {
	room := math.Inf(1)
	if dir.X > 0 {
		room = math.Min(room, (f.floor.Max.X-f.feet.X)/dir.X)
	} else if dir.X < 0 {
		room = math.Min(room, (f.floor.Min.X-f.feet.X)/dir.X)
	}
	if dir.Y > 0 {
		room = math.Min(room, (f.floor.Max.Y-f.feet.Y)/dir.Y)
	} else if dir.Y < 0 {
		room = math.Min(room, (f.floor.Min.Y-f.feet.Y)/dir.Y)
	}
	return room
}

// farCorner returns the corner of the floor, cornerInset in from its edges,
// farthest from the Grub.
func (f *bossFighter) farCorner() geom.Vec {
	in := f.floor.Inset(cornerInset)
	var far geom.Vec
	best := -1.0
	for _, c := range []geom.Vec{in.Min, in.Max, {X: in.Min.X, Y: in.Max.Y}, {X: in.Max.X, Y: in.Min.Y}} {
		if d := c.Sub(f.grub.Pos).Len(); d > best {
			far, best = c, d
		}
	}
	return far
}

// towards returns the unit vector from the critter to p, or zero once the
// critter is there.
func (f *bossFighter) towards(p geom.Vec) geom.Vec {
	if p.Sub(f.feet).Len() < 1.5 {
		return geom.Vec{}
	}
	return p.Sub(f.feet).Normalized()
}

// recordingAudio records the music tracks a scene asks for.
type recordingAudio struct {
	tracks []string
}

func (a *recordingAudio) SetMusic(track string) { a.tracks = append(a.tracks, track) }
func (a *recordingAudio) Tick(float64, bool)    {}
func (a *recordingAudio) PlaySound(string)      {}

// solidCellUnder returns a solid cell of m under box, and false when box
// covers only open cells.
func solidCellUnder(m *world.Map, box geom.Rect) (col, row int, ok bool) {
	c0, r0 := int(math.Floor(box.Min.X/m.TileSize)), int(math.Floor(box.Min.Y/m.TileSize))
	c1, r1 := int(math.Ceil(box.Max.X/m.TileSize)), int(math.Ceil(box.Max.Y/m.TileSize))
	for r := r0; r < r1; r++ {
		for c := c0; c < c1; c++ {
			if m.Collision.Solid(c, r) {
				return c, r, true
			}
		}
	}
	return 0, 0, false
}

func TestEmbeddedMaps_EveryItemIsKnownBelongsToAnExistingQuestAndCanBeWalkedTo(t *testing.T) {
	catalog, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}
	quests := make(map[string]bool, len(defs))
	for _, d := range defs {
		quests[d.ID] = true
	}
	for name, m := range loadEmbeddedMaps(t) {
		size := m.Size()
		spawns := spawnsOf(m)
		for _, it := range m.Items() {
			if _, ok := catalog.Item(it.ItemID); !ok {
				t.Errorf("map %s: item object %d names %q, which items.json does not define", name, it.ObjectID, it.ItemID)
			}
			if it.Quest != "" && !quests[it.Quest] {
				t.Errorf("map %s: item object %d (%s) belongs to quest %q, which no quest file defines", name, it.ObjectID, it.ItemID, it.Quest)
			}
			if it.Pos.X <= 0 || it.Pos.X >= size.X || it.Pos.Y <= 0 || it.Pos.Y >= size.Y {
				t.Errorf("map %s: item object %d (%s) at %v is outside the map (0,0)..%v", name, it.ObjectID, it.ItemID, it.Pos, size)
				continue
			}
			col, row := int(it.Pos.X/m.TileSize), int(it.Pos.Y/m.TileSize)
			if m.Collision.Solid(col, row) {
				t.Errorf("map %s: item object %d (%s) lies on solid cell (%d, %d)", name, it.ObjectID, it.ItemID, col, row)
				continue
			}
			if w, ok := m.WarpAt(it.Pos); ok {
				t.Errorf("map %s: item object %d (%s) at %v is inside the warp to %s/%s, so walking to it warps away", name, it.ObjectID, it.ItemID, it.Pos, w.TargetMap, w.TargetSpawn)
			}
			// Every gate is closed, as in a new game, so no item lies where
			// only an open gate leads.
			for _, s := range spawns {
				reached := openCellsReachableWithGatesClosed(m, int(s.pos.X/m.TileSize), int(s.pos.Y/m.TileSize))
				if !reached[[2]int{col, row}] {
					t.Errorf("map %s: item object %d (%s) at %v cannot be walked to from spawn %q with every gate closed", name, it.ObjectID, it.ItemID, it.Pos, s.name)
				}
			}
		}
	}
}

func TestEmbeddedMaps_PotsHideAHeartOrAKnownItemAndPuzzlePiecesStandOnOpenGroundOffEverySpawn(t *testing.T) {
	catalog, err := assets.LoadItems()
	if err != nil {
		t.Fatalf("LoadItems: %v", err)
	}
	for name, m := range loadEmbeddedMaps(t) {
		spawnCells := make(map[world.Cell]string)
		for _, s := range spawnsOf(m) {
			spawnCells[world.Cell{Col: int(s.pos.X / m.TileSize), Row: int(s.pos.Y / m.TileSize)}] = s.name
		}
		for _, p := range m.Puzzles() {
			if p.Kind == world.Pot && p.Holds != "" && p.Holds != "heart" {
				if _, ok := catalog.Item(p.Holds); !ok {
					t.Errorf("map %s: pot object %d holds %q, which is neither heart nor an item items.json defines", name, p.ObjectID, p.Holds)
				}
			}
			for row := p.Min.Row; row <= p.Max.Row; row++ {
				for col := p.Min.Col; col <= p.Max.Col; col++ {
					if m.Collision.Solid(col, row) {
						t.Errorf("map %s: %s object %d stands on cell (%d, %d), which the collision layer makes solid", name, p.Kind, p.ObjectID, col, row)
					}
					if s, ok := spawnCells[world.Cell{Col: col, Row: row}]; ok {
						t.Errorf("map %s: %s object %d stands on cell (%d, %d), where spawn %q puts the critter", name, p.Kind, p.ObjectID, col, row, s)
					}
				}
			}
		}
	}
}

// enemyDefsByID loads the embedded enemies.json, by enemy id.
func enemyDefsByID(t *testing.T) map[string]combat.EnemyDef {
	t.Helper()
	defs, err := assets.LoadEnemies()
	if err != nil {
		t.Fatalf("LoadEnemies: %v", err)
	}
	byID := make(map[string]combat.EnemyDef, len(defs))
	for _, d := range defs {
		byID[d.ID] = d
	}
	return byID
}

// openCellsReachableFrom flood-fills m's non-solid cells from (col, row),
// stepping up, down, left and right, and returns the cells it reaches. A
// solid start cell reaches nothing.
func openCellsReachableFrom(m *world.Map, col, row int) map[[2]int]bool {
	return cellsReachableFrom(m, col, row, nil)
}

// openCellsReachableWithGatesClosed is openCellsReachableFrom with every cell
// a gate of m covers taken as solid too.
func openCellsReachableWithGatesClosed(m *world.Map, col, row int) map[[2]int]bool {
	gated := make(map[[2]int]bool)
	for _, g := range m.Gates() {
		c0, r0 := int(math.Floor(g.Rect.Min.X/m.TileSize)), int(math.Floor(g.Rect.Min.Y/m.TileSize))
		c1, r1 := int(math.Ceil(g.Rect.Max.X/m.TileSize)), int(math.Ceil(g.Rect.Max.Y/m.TileSize))
		for r := r0; r < r1; r++ {
			for c := c0; c < c1; c++ {
				gated[[2]int{c, r}] = true
			}
		}
	}
	return cellsReachableFrom(m, col, row, gated)
}

// cellsReachableFrom flood-fills the cells of m that are neither solid nor in
// blocked from (col, row), stepping up, down, left and right, and returns the
// cells it reaches. A start cell that is solid or blocked reaches nothing.
func cellsReachableFrom(m *world.Map, col, row int, blocked map[[2]int]bool) map[[2]int]bool {
	reached := make(map[[2]int]bool)
	open := func(c, r int) bool {
		return c >= 0 && c < m.Cols && r >= 0 && r < m.Rows && !m.Collision.Solid(c, r) && !blocked[[2]int{c, r}]
	}
	if !open(col, row) {
		return reached
	}
	queue := [][2]int{{col, row}}
	reached[queue[0]] = true
	for len(queue) > 0 {
		cell := queue[0]
		queue = queue[1:]
		for _, step := range [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}} {
			next := [2]int{cell[0] + step[0], cell[1] + step[1]}
			if !reached[next] && open(next[0], next[1]) {
				reached[next] = true
				queue = append(queue, next)
			}
		}
	}
	return reached
}

// anyCellReached reports whether a cell that rect covers is in reached.
func anyCellReached(m *world.Map, reached map[[2]int]bool, rect geom.Rect) bool {
	c0, r0 := int(math.Floor(rect.Min.X/m.TileSize)), int(math.Floor(rect.Min.Y/m.TileSize))
	c1, r1 := int(math.Ceil(rect.Max.X/m.TileSize)), int(math.Ceil(rect.Max.Y/m.TileSize))
	for r := r0; r < r1; r++ {
		for c := c0; c < c1; c++ {
			if reached[[2]int{c, r}] {
				return true
			}
		}
	}
	return false
}

// overlaps reports whether a and b share some area; rectangles that only
// touch along an edge do not overlap.
func overlaps(a, b geom.Rect) bool {
	return a.Min.X < b.Max.X && b.Min.X < a.Max.X && a.Min.Y < b.Max.Y && b.Min.Y < a.Max.Y
}

// A child decorates a wall slot by standing on the cell below it and pawing
// up, so that cell must be open ground the critter can walk to.
func TestEmbeddedMaps_EveryWallSlotHangsAboveGroundTheCritterCanWalkTo(t *testing.T) {
	for name, m := range loadEmbeddedMaps(t) {
		spawn, ok := m.DefaultSpawn()
		if !ok {
			continue // TestEmbeddedMaps_SpawnsStandOnOpenGroundOutsideEveryWarp reports it
		}
		reached := openCellsReachableFrom(m, int(spawn.X/m.TileSize), int(spawn.Y/m.TileSize))
		for _, w := range m.WallSlots() {
			col, row := int(w.Rect.Min.X/m.TileSize), int(w.Rect.Max.Y/m.TileSize)
			if !reached[[2]int{col, row}] {
				t.Errorf("map %s: wall slot object %d at %v hangs above cell (%d, %d), which the critter cannot stand on and walk to from the map's first spawn", name, w.ObjectID, w.Rect, col, row)
			}
		}
	}
}

func TestEmbeddedMaps_TheHouseHasFourWallSlotsForStickers(t *testing.T) {
	m, err := assets.LoadMap("house")
	if err != nil {
		t.Fatalf("LoadMap(house): %v", err)
	}
	if got := len(m.WallSlots()); got != 4 {
		t.Errorf("the house has %d wall slots; want 4", got)
	}
}
