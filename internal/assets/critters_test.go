package assets_test

import (
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/critter"
)

func TestLoadCritters_LoadsTheShippedSpeciesFromTheEmbeddedFile(t *testing.T) {
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}

	want := []critter.Species{
		{
			ID:       "firefly",
			Name:     critter.Text{"en": "Firefly", "sv": "Eldfluga"},
			Habitat:  "pond",
			ActiveAt: []critter.TimeOfDay{critter.Night},
			Likes:    "berry",
			Rarity:   critter.Uncommon,
			Sprite:   "critters/firefly",
			Ability:  "light",
			Fact:     critter.Text{"en": "Fireflies glow to say hello.", "sv": "Eldflugor lyser för att säga hej."},
		},
		{
			ID:      "frog",
			Name:    critter.Text{"en": "Frog", "sv": "Groda"},
			Habitat: "pond",
			Likes:   "cookie",
			Rarity:  critter.Common,
			Sprite:  "critters/frog",
			Ability: "fetch",
			Fact:    critter.Text{"en": "Frogs can jump many times their own length.", "sv": "Grodor kan hoppa många gånger sin egen längd."},
		},
		{
			ID:      "snail",
			Name:    critter.Text{"en": "Snail", "sv": "Snigel"},
			Habitat: "meadow",
			Likes:   "berry",
			Rarity:  critter.Common,
			Sprite:  "critters/snail",
			Fact:    critter.Text{"en": "Snails carry their house on their back.", "sv": "Sniglar bär sitt hus på ryggen."},
		},
		{
			ID:      "bird",
			Name:    critter.Text{"en": "Bird", "sv": "Fågel"},
			Habitat: "meadow",
			Likes:   "berry",
			Rarity:  critter.Uncommon,
			Sprite:  "critters/bird",
			Ability: "point",
			Fact:    critter.Text{"en": "Birds sing to talk to each other.", "sv": "Fåglar sjunger för att prata med varandra."},
		},
		{
			ID:      "squirrel",
			Name:    critter.Text{"en": "Squirrel", "sv": "Ekorre"},
			Habitat: "meadow",
			Likes:   "cookie",
			Rarity:  critter.Rare,
			Sprite:  "critters/squirrel",
			Fact:    critter.Text{"en": "Squirrels hide nuts to eat in winter.", "sv": "Ekorrar gömmer nötter att äta på vintern."},
		},
		{
			ID:      "butterfly",
			Name:    critter.Text{"en": "Butterfly", "sv": "Fjäril"},
			Habitat: "meadow",
			Likes:   "berry",
			Rarity:  critter.Uncommon,
			Sprite:  "critters/butterfly",
			Fact:    critter.Text{"en": "Butterflies taste with their feet.", "sv": "Fjärilar smakar med fötterna."},
		},
		{
			ID:      "ladybug",
			Name:    critter.Text{"en": "Ladybug", "sv": "Nyckelpiga"},
			Habitat: "meadow",
			Likes:   "nut",
			Rarity:  critter.Common,
			Sprite:  "critters/ladybug",
			Fact:    critter.Text{"en": "Ladybugs keep their wings folded under their spotty shell.", "sv": "Nyckelpigor har vingarna gömda under sitt prickiga skal."},
		},
		{
			ID:      "dragonfly",
			Name:    critter.Text{"en": "Dragonfly", "sv": "Trollslända"},
			Habitat: "pond",
			Likes:   "cookie",
			Rarity:  critter.Uncommon,
			Sprite:  "critters/dragonfly",
			Fact:    critter.Text{"en": "Dragonflies can fly backwards.", "sv": "Trollsländor kan flyga baklänges."},
		},
		{
			ID:      "caterpillar",
			Name:    critter.Text{"en": "Caterpillar", "sv": "Larv"},
			Habitat: "woods",
			Likes:   "berry",
			Rarity:  critter.Common,
			Sprite:  "critters/caterpillar",
			Fact:    critter.Text{"en": "A caterpillar grows up to be a butterfly or a moth.", "sv": "En larv växer upp och blir en fjäril."},
		},
		{
			ID:      "fawn",
			Name:    critter.Text{"en": "Fawn", "sv": "Rådjurskid"},
			Habitat: "woods",
			Likes:   "nut",
			Rarity:  critter.Rare,
			Sprite:  "critters/fawn",
			Fact:    critter.Text{"en": "A fawn's white spots help it hide in the sunny woods.", "sv": "Rådjurskidets vita prickar hjälper det att gömma sig i den soliga skogen."},
		},
		{
			ID:      "raccoon",
			Name:    critter.Text{"en": "Raccoon", "sv": "Tvättbjörn"},
			Habitat: "woods",
			Likes:   "cookie",
			Rarity:  critter.Uncommon,
			Sprite:  "critters/raccoon",
			Fact:    critter.Text{"en": "Raccoons feel their food with their clever front paws.", "sv": "Tvättbjörnar känner på maten med sina fiffiga framtassar."},
		},
		{
			ID:      "turtle",
			Name:    critter.Text{"en": "Turtle", "sv": "Sköldpadda"},
			Habitat: "beach",
			Likes:   "berry",
			Rarity:  critter.Common,
			Sprite:  "critters/turtle",
			Fact:    critter.Text{"en": "A turtle's shell is part of its body, so it can never take it off.", "sv": "En sköldpaddas skal är en del av kroppen, så den kan aldrig ta av det."},
		},
		{
			ID:      "seal",
			Name:    critter.Text{"en": "Seal", "sv": "Säl"},
			Habitat: "beach",
			Likes:   "cookie",
			Rarity:  critter.Rare,
			Sprite:  "critters/seal",
			Fact:    critter.Text{"en": "A seal's whiskers help it feel where the fish are swimming.", "sv": "Sälens morrhår hjälper den att känna var fiskarna simmar."},
		},
		{
			ID:      "bat",
			Name:    critter.Text{"en": "Bat", "sv": "Fladdermus"},
			Habitat: "cave",
			Likes:   "berry",
			Rarity:  critter.Common,
			Sprite:  "critters/bat",
			Fact:    critter.Text{"en": "Bats sleep upside down, hanging by their feet.", "sv": "Fladdermöss sover upp och ner och hänger i fötterna."},
		},
		{
			ID:      "mole",
			Name:    critter.Text{"en": "Mole", "sv": "Mullvad"},
			Habitat: "cave",
			Likes:   "nut",
			Rarity:  critter.Uncommon,
			Sprite:  "critters/mole",
			Fact:    critter.Text{"en": "A mole digs long tunnels with its big front paws.", "sv": "En mullvad gräver långa tunnlar med sina stora framtassar."},
		},
	}
	if !reflect.DeepEqual(species, want) {
		t.Errorf("LoadCritters() =\n%+v\nwant\n%+v", species, want)
	}
}
