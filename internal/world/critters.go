package world

import (
	"fmt"
	"math/rand/v2"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// placeTries is how many random points of a zone are tried for a new wild
// critter before giving up until the next tick.
const placeTries = 20

// wildCritter is one wild critter in the scene: the spawner's critter with
// the entity that moves it.
type wildCritter struct {
	*entity.Wild
	id      int // the critter.Spawned ID
	species *critter.Species
	zone    string // the ID of the zone it belongs to
}

// AddWildCritters makes wild critters of species appear in the spawn zones of
// the scene's maps from the next Update on, the current map and every map a
// warp leads to. All their randomness comes from rng. Without this call the
// scene has no wild critters. It returns an error if configured world art lacks
// any species' images.
func (s *Scene) AddWildCritters(species []critter.Species, rng *rand.Rand) error {
	if s.scenery != nil {
		for _, sp := range species {
			if _, ok := s.creatureArt[sp.Sprite]; !ok {
				return fmt.Errorf("wild critter %q: missing artwork %q", sp.ID, sp.Sprite)
			}
		}
	}
	s.species = species
	s.rng = rng
	s.resetWildCritters()
	return nil
}

// resetWildCritters drops the wild critters and builds a new spawner for the
// current map's zones, if AddWildCritters was called.
func (s *Scene) resetWildCritters() {
	s.wild = nil
	s.spawner = nil
	if s.rng == nil {
		return
	}
	zones := s.m.SpawnZones()
	czones := make([]critter.Zone, len(zones))
	for i, z := range zones {
		czones[i] = critter.Zone{ID: z.ID, Habitat: z.Habitat, Max: z.Max, RespawnAfter: z.RespawnAfter}
	}
	s.spawner = critter.NewSpawner(s.species, czones, s.rng, s.gameTime)
}

// gameTime is the scene's elapsed game time, the spawner's clock.
func (s *Scene) gameTime() time.Duration {
	return time.Duration(s.elapsed * float64(time.Second))
}

// updateWildCritters brings the spawner up to date, gives every critter the
// spawner has present an entity and drops the entities of those it no longer
// has, then moves each critter on by dt.
func (s *Scene) updateWildCritters(dt float64) {
	if s.spawner == nil {
		return
	}
	s.spawner.Update(critter.World{TimeOfDay: s.timeOfDay})

	// The next list is built in the spare buffer from the current one, which
	// then becomes the spare, so a steady tick allocates nothing.
	wild := s.spareWild[:0]
	for _, z := range s.m.zones {
		s.present = s.spawner.AppendPresent(s.present[:0], z.ID)
		for _, sp := range s.present {
			if w := wildByID(s.wild, sp.ID); w != nil {
				wild = append(wild, w)
				continue
			}
			pos, ok := s.openPointIn(z.Rect)
			if !ok {
				continue // tried again next tick
			}
			e := entity.NewWild(pos, z.Rect, s.rng)
			e.Walls = s.walls
			e.Rare = sp.Rare
			wild = append(wild, &wildCritter{Wild: e, id: sp.ID, species: sp.Species, zone: z.ID})
		}
	}
	// The old list keeps no critter the spawner has dropped alive.
	clear(s.wild)
	s.spareWild = s.wild[:0]
	s.wild = wild

	for _, w := range s.wild {
		w.Update(dt, s.player.Pos)
	}
}

// wildByID returns the critter in wild whose critter.Spawned ID is id, or nil.
func wildByID(wild []*wildCritter, id int) *wildCritter {
	for _, w := range wild {
		if w.id == id {
			return w
		}
	}
	return nil
}

// openPointIn draws up to placeTries random points inside r and returns the
// first where a critter's feet box stays inside the map on open cells, and
// false when none of them is.
func (s *Scene) openPointIn(r geom.Rect) (geom.Vec, bool) {
	size := r.Max.Sub(r.Min)
	for range placeTries {
		p := geom.Vec{
			X: r.Min.X + s.rng.Float64()*size.X,
			Y: r.Min.Y + s.rng.Float64()*size.Y,
		}
		if s.walkable.Contains(p) && s.walls.boxOpen(critterFeet(p)) {
			return p, true
		}
	}
	return geom.Vec{}, false
}

// critterFeet returns the 12 by 10 feet box of a critter whose feet are at p.
func critterFeet(p geom.Vec) geom.Rect {
	return geom.Rect{
		Min: geom.Vec{X: p.X - feetMarginX, Y: p.Y - feetMarginTop},
		Max: p.Add(geom.Vec{X: feetMarginX}),
	}
}

// boxOpen reports whether box overlaps no solid cell with positive area. A nil
// grid is open everywhere.
func (g *Grid) boxOpen(box geom.Rect) bool {
	if g == nil || g.TileSize <= 0 {
		return true
	}
	c0, r0, c1, r1 := g.cellRange(box)
	for row := r0; row <= r1; row++ {
		for col := c0; col <= c1; col++ {
			if g.Solid(col, row) {
				return false
			}
		}
	}
	return true
}

// RemoveWildCritter takes the wild critter whose critter.Spawned ID is id
// off the current map, for example when it hops off after Snack Time. It is
// gone after the next Update, and its zone fills its place again only once
// the zone's respawn_s of game time has passed. An unknown id, or a scene
// without wild critters, is ignored.
func (s *Scene) RemoveWildCritter(id int) {
	if s.spawner == nil {
		return
	}
	s.spawner.Remove(id)
}

// CheerWildCritter sends up a hearts burst and a sparkle burst at the feet of
// the wild critter on the current map whose critter.Spawned ID is id, for
// example when Snack Time closes with it befriended. The bursts age with the
// scene's own updates, so while the scene is paused under an overlay they
// play once it runs again. An id with no wild critter on the map, or a scene
// without wild critters, is ignored.
func (s *Scene) CheerWildCritter(id int) {
	for _, w := range s.wild {
		if w.id == id {
			s.fx.add(burstHearts, w.Pos)
			s.fx.add(burstSparkle, w.Pos)
			return
		}
	}
}
