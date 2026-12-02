package main

import (
	"slices"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// gateOpen returns the answer the scene asks, every tick, whether a gate is
// open, read anew from play each time so a companion swapped or a quest
// finished during play opens or closes a gate at once. A light gate is open
// when play's companion is one of species with ability critter.AbilityLight,
// or when the inventory holds an item with ability inventory.AbilityLight,
// such as the lantern. A quest gate is open once its quest is done. Any
// other gate stays closed.
func gateOpen(play *session.Session, species []critter.Species) func(mapName string, g world.Gate) bool {
	return func(_ string, g world.Gate) bool {
		switch g.Needs {
		case world.GateNeedsLight:
			return companionLights(play, species) || play.Inventory().CountWith(inventory.AbilityLight) > 0
		case world.GateNeedsQuest:
			return play.Log().Status(g.Quest) == quest.Done
		default:
			return false
		}
	}
}

// holdsAbility returns the answer the scene asks through world.WithGates,
// whether the critter carries itemID, read anew from play each time. The
// scene's world.SnippersItem is answered by any held item with ability
// inventory.AbilityCutBramble and its world.SplashBootsItem by any with
// inventory.AbilityWade; any other id by holding that item itself.
func holdsAbility(play *session.Session) func(itemID string) bool {
	return func(itemID string) bool {
		switch itemID {
		case world.SnippersItem:
			return play.Inventory().CountWith(inventory.AbilityCutBramble) > 0
		case world.SplashBootsItem:
			return play.Inventory().CountWith(inventory.AbilityWade) > 0
		default:
			return play.Inventory().Has(itemID, 1)
		}
	}
}

// questDone returns the answer the scene asks, every tick, whether a
// quest_prop's quest is done, read anew from play each time so a quest
// finished during play swaps the prop's sprite at once.
func questDone(play *session.Session) func(questID string) bool {
	return func(questID string) bool {
		return play.Log().Status(questID) == quest.Done
	}
}

// companionLights reports whether play's companion is one of species with
// ability critter.AbilityLight. No companion, or a companion id that is no
// species in species, lights nothing.
func companionLights(play *session.Session, species []critter.Species) bool {
	id, ok := play.Companion()
	if !ok {
		return false
	}
	i := slices.IndexFunc(species, func(s critter.Species) bool { return s.ID == id })
	return i >= 0 && species[i].Ability == critter.AbilityLight
}
