package main

import (
	"fmt"
	"log"
	"math/rand/v2"

	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/minigame"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// snacker opens a mini-game as an overlay on the scene stack when the critter
// paws a wild critter, and applies how the round ends. A critter whose
// species is not yet befriended is met with Snack Time: befriended, it
// unlocks its species' sticker in the session and is cheered with hearts and
// sparkles in the world, and a critter that hops off leaves the scene. A
// critter whose species is already befriended is met with Follow the Bounce:
// a win befriends it once more, which gives nothing new, and cheers it in the
// world; a mistake or leaving changes nothing.
type snacker struct {
	font    *text.GoTextFaceSource
	catalog *inventory.Catalog
	session *session.Session
	// rng draws the flower sequence of each round of Follow the Bounce.
	rng *rand.Rand
	// sounds plays the overlay's sound effects; nil is silent.
	sounds minigame.Sounds
	// stack and scene are filled in once the scene exists, as for the
	// talker.
	stack *engine.Stack
	scene *world.Scene
}

// encounter is the world's wild encounter sink. When the session holds the
// sticker of the pawed critter's species, it pushes a round of Follow the
// Bounce with it: a win befriends the species in the session again, which
// unlocks and gives nothing but still counts for a befriend quest step, and
// the scene cheers the critter; a mistake or Menu leaves the critter and the
// inventory as they were.
//
// Otherwise it pushes a round of Snack Time with the pawed critter, offering
// snackChoices. Nothing is taken from the inventory, so it opens whatever the
// critter carries. When the round ends befriended, the critter's species is
// befriended in the session and the scene cheers the critter; when it hops
// off, the critter leaves the scene. A catalog that cannot give three snacks
// is logged and opens nothing.
//
// The scene is paused under either overlay, so the cheer, or the critter
// leaving, plays once the overlay closes.
func (s *snacker) encounter(e world.WildEncounter) {
	if s.session.Inventory().HasSticker(e.Species.ID) {
		s.stack.Push(minigame.NewFollowTheBounce(s.font, e.Species, s.rng, s.sounds, func() {
			s.session.Befriend(e.Species.ID, nil, "")
			s.scene.CheerWildCritter(e.ID)
		}))
		return
	}
	snacks, err := snackChoices(e.Species, s.catalog)
	if err != nil {
		log.Printf("snack time with %q: %v", e.Species.ID, err)
		return
	}
	s.stack.Push(minigame.NewSnackTime(s.font, e.Species, snacks, s.sounds, func(out critter.Outcome) {
		switch out {
		case critter.Befriended:
			s.session.Befriend(e.Species.ID, nil, "")
			// The scene is paused under the overlay, so the cheer plays
			// once Snack Time closes.
			s.scene.CheerWildCritter(e.ID)
		case critter.HoppedOff:
			// The scene is paused under the overlay, so the critter is
			// gone on its first update after Snack Time closes.
			s.scene.RemoveWildCritter(e.ID)
		}
	}))
}

// snackChoices returns the three snacks Snack Time offers a critter of
// species sp: the snack it likes and the first two other snacks of catalog,
// in catalog order, so each snack keeps its place on the screen. Only items
// marked as snacks are offered, and never a key item. It is an error when the
// critter likes no snack of catalog or catalog has fewer than three.
func snackChoices(sp *critter.Species, catalog *inventory.Catalog) ([3]inventory.Item, error) {
	var snacks [3]inventory.Item
	offerable := func(it inventory.Item) bool { return it.Snack && !it.Key }
	if liked, ok := catalog.Item(sp.Likes); !ok || !offerable(liked) {
		return snacks, fmt.Errorf("species %q likes %q, which is not a snack in the item catalog", sp.ID, sp.Likes)
	}
	n, others := 0, 0
	for _, it := range catalog.Items() {
		if n == len(snacks) {
			break
		}
		if !offerable(it) {
			continue
		}
		if it.ID != sp.Likes {
			if others == len(snacks)-1 {
				continue
			}
			others++
		}
		snacks[n] = it
		n++
	}
	if n < len(snacks) {
		return snacks, fmt.Errorf("the item catalog has %d snacks; Snack Time offers %d", n, len(snacks))
	}
	return snacks, nil
}
