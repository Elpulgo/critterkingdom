// Package guide turns the current step of a quest into a place to walk to on
// the map the critter is on: the villager to talk to, the nearest item to
// pick up, or the warp that leads towards the map where either of them, or
// the area to go to, is. It reads map data only and draws nothing, so every
// rule is tested without a window.
package guide

import (
	"fmt"

	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// Here is where the player stands, and what the guide asks the running game
// about the map they are on.
type Here struct {
	// Map is the name of the map the critter is on, such as "village".
	Map string
	// Player is where the critter's feet are on Map, in world pixels; the
	// nearest item is measured from here.
	Player geom.Vec
	// NPCPos returns where the villager id is now on Map, and false when it
	// is not there. With NPCPos nil, or when it says false, a villager whose
	// npc object is on Map is taken to stand at its spawn.
	NPCPos func(id string) (geom.Vec, bool)
	// ItemShown reports whether the item it on the map mapName lies there to
	// be picked up now, as world.WithItems asks it. With ItemShown nil no item
	// is shown, so a collect step has no target.
	ItemShown func(mapName string, it world.ItemSpawn) bool
}

// place is what the atlas keeps of one map.
type place struct {
	npcs  []world.NPCSpawn
	items []world.ItemSpawn
	warps []world.Warp
}

// hop is the first step of the shortest warp path from one map to another:
// the index of the warp to take on the map the path starts from, and how
// many warps the whole path takes. dist is -1 when no warp path leads there.
type hop struct {
	warp int
	dist int
}

// Atlas knows the villagers, items and warps of every map, and the shortest
// warp path between any two of them.
type Atlas struct {
	names  []string       // map names, in the order given to NewAtlas
	index  map[string]int // map name to its index in names and places
	places []place
	// routes[from][to] is the first hop from map from towards map to.
	routes [][]hop
}

// NewAtlas loads every map of mapNames with load and indexes its villagers,
// items and warps. A name given twice is read once. Warps to a map not in
// mapNames lead nowhere. It returns an error naming the map when one cannot
// be loaded.
func NewAtlas(load world.MapLoader, mapNames []string) (*Atlas, error) {
	if load == nil {
		return nil, fmt.Errorf("guide: map loader is nil")
	}
	a := &Atlas{index: make(map[string]int, len(mapNames))}
	for _, name := range mapNames {
		if _, seen := a.index[name]; seen {
			continue
		}
		m, err := load(name)
		if err != nil {
			return nil, fmt.Errorf("guide: map %q: %w", name, err)
		}
		if m == nil {
			return nil, fmt.Errorf("guide: map %q: loader returned no map", name)
		}
		a.index[name] = len(a.names)
		a.names = append(a.names, name)
		a.places = append(a.places, place{npcs: m.NPCs(), items: m.Items(), warps: m.Warps()})
	}
	a.routes = make([][]hop, len(a.names))
	for from := range a.names {
		a.routes[from] = a.paths(from)
	}
	return a, nil
}

// paths searches breadth-first over the warps from map from and returns the
// first hop towards every map. Warps are tried in layer order, so of two
// equally short paths the one through the earlier warp wins.
func (a *Atlas) paths(from int) []hop {
	routes := make([]hop, len(a.names))
	for i := range routes {
		routes[i] = hop{warp: -1, dist: -1}
	}
	routes[from] = hop{warp: -1, dist: 0}
	queue := []int{from}
	for len(queue) > 0 {
		at := queue[0]
		queue = queue[1:]
		for w, warp := range a.places[at].warps {
			to, ok := a.index[warp.TargetMap]
			if !ok || routes[to].dist >= 0 {
				continue
			}
			first := routes[at].warp
			if at == from {
				first = w
			}
			routes[to] = hop{warp: first, dist: routes[at].dist + 1}
			queue = append(queue, to)
		}
	}
	return routes
}

// Target returns the world position on here.Map that step leads to, and
// false when it leads nowhere on it:
//   - talk and deliver: the villager step.NPC, at its live position when
//     here.NPCPos knows it, else at its spawn on here.Map;
//   - collect: the shown step.Item on here.Map nearest to here.Player;
//   - goto: nothing on the map already reached, step.Target;
//   - when the villager, a shown item or the goto area is on another map: the
//     centre of the warp on here.Map that starts the shortest warp path to the
//     nearest such map, ties going to the map given first to NewAtlas.
//
// It is false when no warp path reaches the goal, and always for befriend,
// find, puzzle, defeat and clear steps, whose targets no map data names.
func (a *Atlas) Target(step quest.Step, here Here) (geom.Vec, bool) {
	switch step.Type {
	case quest.Talk, quest.Deliver:
		return a.villager(step.NPC, here)
	case quest.Collect:
		return a.item(step.Item, here)
	case quest.GoTo:
		if step.Target == here.Map {
			return geom.Vec{}, false
		}
		from, ok := a.index[here.Map]
		to, known := a.index[step.Target]
		if !ok || !known {
			return geom.Vec{}, false
		}
		return a.warpTowards(from, to)
	}
	return geom.Vec{}, false
}

// villager returns where the villager id is on here.Map, or the warp towards
// the nearest map whose npc objects hold it.
func (a *Atlas) villager(id string, here Here) (geom.Vec, bool) {
	if here.NPCPos != nil {
		if pos, ok := here.NPCPos(id); ok {
			return pos, true
		}
	}
	from, ok := a.index[here.Map]
	if !ok {
		return geom.Vec{}, false
	}
	best := -1
	for to, p := range a.places {
		if !hasVillager(p, id) {
			continue
		}
		if to == from {
			for _, n := range p.npcs {
				if n.ID == id {
					return n.Pos, true
				}
			}
		}
		best = a.nearer(from, best, to)
	}
	if best < 0 {
		return geom.Vec{}, false
	}
	return a.warpTowards(from, best)
}

// item returns the shown item id on here.Map nearest to here.Player, or the
// warp towards the nearest map where one is shown.
func (a *Atlas) item(id string, here Here) (geom.Vec, bool) {
	from, ok := a.index[here.Map]
	if !ok || here.ItemShown == nil {
		return geom.Vec{}, false
	}
	var nearest geom.Vec
	found := false
	for _, it := range a.places[from].items {
		if it.ItemID != id || !here.ItemShown(here.Map, it) {
			continue
		}
		if !found || it.Pos.Sub(here.Player).Len() < nearest.Sub(here.Player).Len() {
			nearest, found = it.Pos, true
		}
	}
	if found {
		return nearest, true
	}
	best := -1
	for to, p := range a.places {
		if to != from && hasShownItem(p, a.names[to], id, here.ItemShown) {
			best = a.nearer(from, best, to)
		}
	}
	if best < 0 {
		return geom.Vec{}, false
	}
	return a.warpTowards(from, best)
}

// nearer returns whichever of the maps best and to takes fewer warps to reach
// from map from, keeping best on a tie. best -1 is no map yet; a map no warp
// path reaches is never nearer.
func (a *Atlas) nearer(from, best, to int) int {
	d := a.routes[from][to].dist
	if d < 0 {
		return best
	}
	if best < 0 || d < a.routes[from][best].dist {
		return to
	}
	return best
}

// warpTowards returns the centre of the warp on map from that starts the
// shortest warp path to map to, and false when to is from or no path leads
// there.
func (a *Atlas) warpTowards(from, to int) (geom.Vec, bool) {
	h := a.routes[from][to]
	if h.dist <= 0 {
		return geom.Vec{}, false
	}
	r := a.places[from].warps[h.warp].Rect
	return r.Min.Add(r.Max).Scale(0.5), true
}

// hasVillager reports whether p has an npc object for the villager id.
func hasVillager(p place, id string) bool {
	for _, n := range p.npcs {
		if n.ID == id {
			return true
		}
	}
	return false
}

// hasShownItem reports whether the map p, called name, has an item id that
// shown says lies there now.
func hasShownItem(p place, name, id string, shown func(string, world.ItemSpawn) bool) bool {
	for _, it := range p.items {
		if it.ItemID == id && shown(name, it) {
			return true
		}
	}
	return false
}
