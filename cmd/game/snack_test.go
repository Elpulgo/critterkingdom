package main

import (
	"fmt"
	"math/rand/v2"
	"slices"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/minigame"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// mixedCatalog has five snacks among a key item, a key item wrongly marked
// as a snack, and a plain item.
const mixedCatalog = `[
	{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry", "snack": true},
	{"id": "grandmas_hat", "name": {"en": "Grandma's Hat", "sv": "Mormors hatt"}, "icon": "hat", "key": true},
	{"id": "golden_acorn", "name": {"en": "Golden Acorn", "sv": "Guldekollon"}, "icon": "nut", "key": true, "snack": true},
	{"id": "cookie", "name": {"en": "Cookie", "sv": "Kaka"}, "icon": "cookie", "snack": true},
	{"id": "pebble", "name": {"en": "Pebble", "sv": "Sten"}, "icon": "pebble"},
	{"id": "nut", "name": {"en": "Nut", "sv": "Nöt"}, "icon": "nut", "snack": true},
	{"id": "apple", "name": {"en": "Apple", "sv": "Äpple"}, "icon": "apple", "snack": true}
]`

// twoSnackCatalog has only two snacks.
const twoSnackCatalog = `[
	{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry", "snack": true},
	{"id": "cookie", "name": {"en": "Cookie", "sv": "Kaka"}, "icon": "cookie", "snack": true},
	{"id": "grandmas_hat", "name": {"en": "Grandma's Hat", "sv": "Mormors hatt"}, "icon": "hat", "key": true}
]`

// shopCatalog is the game's three snacks and its key item, in that order.
const shopCatalog = `[
	{"id": "berry", "name": {"en": "Berry", "sv": "Bär"}, "icon": "berry", "snack": true},
	{"id": "cookie", "name": {"en": "Cookie", "sv": "Kaka"}, "icon": "cookie", "snack": true},
	{"id": "nut", "name": {"en": "Nut", "sv": "Nöt"}, "icon": "nut", "snack": true},
	{"id": "grandmas_hat", "name": {"en": "Grandma's Hat", "sv": "Mormors hatt"}, "icon": "hat", "key": true}
]`

func parseCatalog(t *testing.T, data string) *inventory.Catalog {
	t.Helper()
	c, err := inventory.ParseCatalog([]byte(data))
	if err != nil {
		t.Fatalf("ParseCatalog: %v", err)
	}
	return c
}

func TestSnackChoices_OfferTheLikedSnackAndTheFirstTwoOtherSnacksInCatalogOrder(t *testing.T) {
	tests := []struct {
		name  string
		likes string
		want  []string
	}{
		{"likes the first snack", "berry", []string{"berry", "cookie", "nut"}},
		{"likes a middle snack", "nut", []string{"berry", "cookie", "nut"}},
		{"likes the last snack", "apple", []string{"berry", "cookie", "apple"}},
	}
	catalog := parseCatalog(t, mixedCatalog)
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			snacks, err := snackChoices(&critter.Species{ID: "frog", Likes: tc.likes}, catalog)
			if err != nil {
				t.Fatalf("snackChoices: %v", err)
			}
			var got []string
			for _, it := range snacks {
				got = append(got, it.ID)
			}
			if !slices.Equal(got, tc.want) {
				t.Errorf("snacks offered = %v; want %v", got, tc.want)
			}
		})
	}
}

func TestSnackChoices_FailWhenTheCatalogCannotGiveThreeSnacks(t *testing.T) {
	tests := []struct {
		name    string
		catalog string
		likes   string
	}{
		{"only two snacks", twoSnackCatalog, "berry"},
		{"the liked item is a key item", mixedCatalog, "grandmas_hat"},
		{"the liked item is not in the catalog", mixedCatalog, "cake"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if snacks, err := snackChoices(&critter.Species{ID: "frog", Likes: tc.likes}, parseCatalog(t, tc.catalog)); err == nil {
				t.Errorf("snackChoices = %v, nil; want an error", snacks)
			}
		})
	}
}

// The grove is 6x4 tiles, 96x64 world pixels. The critter starts at (24,40)
// facing down, and right in front of it, within paw reach wherever it hops,
// the zone "patch" over (16,48)-(32,58) holds one meadow critter and refills
// a freed place only after 600 s.
var groveMap = []byte(`{
	"orientation": "orthogonal", "infinite": false,
	"width": 6, "height": 4, "tilewidth": 128, "tileheight": 128,
	"properties": [{"name": "biome", "type": "string", "value": "grove"}],
	"layers": [
		{"name": "collision", "type": "objectgroup", "objects": []},
		{"name": "objects", "type": "objectgroup", "objects": [
			{"id": 1, "name": "start", "type": "player_spawn", "x": 192, "y": 320, "point": true},
			{"id": 2, "name": "patch", "type": "spawn_zone", "x": 128, "y": 384, "width": 128, "height": 80,
				"properties": [{"name": "habitat", "type": "string", "value": "meadow"},
					{"name": "max", "type": "int", "value": 1},
					{"name": "respawn_s", "type": "float", "value": 600}]}
		]}
	]
}`)

// The screen of the game in these tests: a 320 by 568 phone at unit 1.
const screenW, screenH = 320, 568

// grove is the game wired as main wires it, on the grove with one snail that
// likes cookies, and the Befriended events published on its session's bus.
type grove struct {
	t          *testing.T
	stack      *engine.Stack
	scene      *world.Scene
	session    *session.Session
	befriended []string
}

func newGrove(t *testing.T) *grove {
	t.Helper()
	catalog := parseCatalog(t, shopCatalog)
	play := session.New(nil, catalog)
	snack := &snacker{catalog: catalog, session: play}
	scene, err := world.NewScene(nil, func(name string) (*world.Map, error) {
		if name != "grove" {
			return nil, fmt.Errorf("map %q not found", name)
		}
		return world.LoadMap(groveMap)
	}, "grove", world.WithWildEncounter(snack.encounter))
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	snail := critter.Species{ID: "snail", Habitat: "meadow", Likes: "cookie", Rarity: critter.Common}
	scene.AddWildCritters([]critter.Species{snail}, rand.New(rand.NewPCG(7, 0)))
	g := &grove{t: t, stack: engine.NewStack(scene), scene: scene, session: play}
	snack.stack, snack.scene = g.stack, scene
	play.Bus().Subscribe(func(e quest.Event) {
		if e.Kind == quest.Befriended {
			g.befriended = append(g.befriended, e.ID)
		}
	})
	g.tick(engine.Input{})
	if n := g.wildCritters(); n != 1 {
		t.Fatalf("%d wild critters in the grove; want the patch's 1", n)
	}
	return g
}

// tick runs the game one tick at 60 ticks per second with in.
func (g *grove) tick(in engine.Input) {
	g.t.Helper()
	f := engine.Frame{
		Input: in, View: engine.View{Scale: 1, W: 96, H: 64}, DT: 1.0 / 60,
		ScreenW: screenW, ScreenH: screenH, Unit: 1,
	}
	if err := g.stack.Update(f); err != nil {
		g.t.Fatalf("Update: %v", err)
	}
}

// pawSnail paws the snail in front of the critter and checks Snack Time
// opened.
func (g *grove) pawSnail() {
	g.t.Helper()
	g.tick(engine.Input{Paw: true})
	if !g.stack.Overlaid() {
		g.t.Fatal("no overlay after pawing the snail; want Snack Time open")
	}
}

// offer taps the snack icon i of Snack Time, then waits two seconds, longer
// than any reaction, standing still.
func (g *grove) offer(i int) {
	g.t.Helper()
	icon := minigame.LayoutSnackTime(screenW, screenH, 1).Icons[i]
	g.tick(engine.Input{Tap: true, TapAt: icon.Min.Add(icon.Max).Scale(0.5)})
	for range 120 {
		g.tick(engine.Input{})
	}
}

// wildCritters returns how many wild critters the scene has, as its debug
// lines show.
func (g *grove) wildCritters() int {
	g.t.Helper()
	for _, l := range g.scene.DebugLines() {
		var n int
		if _, err := fmt.Sscanf(l, "wild critters %d", &n); err == nil {
			return n
		}
	}
	g.t.Fatalf("no wild critter count in the debug lines %q", g.scene.DebugLines())
	return 0
}

// The snail's snacks, shown left to right: berry, cookie, nut.
const (
	berryIcon = iota
	cookieIcon
	nutIcon
)

func TestSnackTime_PickingThePawedCrittersSnackBefriendsItAndUnlocksItsSticker_AgainAndAgain(t *testing.T) {
	g := newGrove(t)
	if err := g.session.Inventory().Add("cookie", 1); err != nil {
		t.Fatalf("Add cookie: %v", err)
	}

	g.pawSnail()
	g.offer(cookieIcon)

	if g.stack.Overlaid() {
		t.Fatal("Snack Time still open two seconds after the right snack; want it closed after the hearts")
	}
	if got := g.session.Inventory().Stickers(); !slices.Equal(got, []string{"snail"}) {
		t.Errorf("stickers after befriending = %v; want [snail]", got)
	}
	if !slices.Equal(g.befriended, []string{"snail"}) {
		t.Errorf("Befriended events = %v; want one for snail", g.befriended)
	}
	if n := g.wildCritters(); n != 1 {
		t.Errorf("%d wild critters after befriending; want the snail still on the map", n)
	}
	if n := g.session.Inventory().Count("cookie"); n != 1 {
		t.Errorf("%d cookies after offering one; want the 1 carried, nothing used up", n)
	}

	// An already befriended snail is met again like any other.
	g.pawSnail()
	g.offer(cookieIcon)

	if got := g.session.Inventory().Stickers(); !slices.Equal(got, []string{"snail"}) {
		t.Errorf("stickers after befriending the snail twice = %v; want still one snail sticker", got)
	}
	if !slices.Equal(g.befriended, []string{"snail", "snail"}) {
		t.Errorf("Befriended events after befriending the snail twice = %v; want two for snail", g.befriended)
	}
}

func TestSnackTime_ThreeWrongSnacksSendThePawedCritterAwayAndUnlockNothing(t *testing.T) {
	g := newGrove(t)

	g.pawSnail()
	g.offer(berryIcon)
	g.offer(nutIcon)
	if !g.stack.Overlaid() {
		t.Fatal("Snack Time closed after two wrong snacks; want it open for a third try")
	}
	g.offer(berryIcon)

	if g.stack.Overlaid() {
		t.Fatal("Snack Time still open two seconds after the third wrong snack; want it closed")
	}
	if n := g.wildCritters(); n != 0 {
		t.Errorf("%d wild critters after the snail hopped off; want none", n)
	}
	if got := g.session.Inventory().Stickers(); len(got) != 0 {
		t.Errorf("stickers after the snail hopped off = %v; want none", got)
	}
	if len(g.befriended) != 0 {
		t.Errorf("Befriended events after the snail hopped off = %v; want none", g.befriended)
	}
}
