// Package avatar holds the player's own critter as data: the playable
// species, the coat colours a child can pick for each, the preset names and
// the rule for a typed name. It is pure Go with no Ebitengine imports, so the
// title, the world and cmd/game can all share it.
package avatar

import (
	"image/color"
	"strings"
	"unicode/utf8"
)

// MaxNameLen is the longest name a critter can have, in runes, so å, ä and ö
// count as one letter each.
const MaxNameLen = 12

// Swatch is one coat a child can pick: its id as stored in a save, and the
// fur fill and outline colours from the Endesga 32 palette.
type Swatch struct {
	ID      string
	Fur     color.NRGBA
	Outline color.NRGBA
}

// The species ids, as stored in save.Critter.Species.
const (
	Fox          = "fox"
	Bunny        = "bunny"
	Hedgehog     = "hedgehog"
	Horse        = "horse"
	Pony         = "pony"
	DollStar     = "doll_star"
	DollDancer   = "doll_dancer"
	DollExplorer = "doll_explorer"
	Emberpup     = "emberpup"
	Puddlefin    = "puddlefin"
	Leafling     = "leafling"
	Zapbug       = "zapbug"
)

// species lists the twelve playable species in the order the title shows
// them: the three critters, the two horses, the three dolls and the four
// little monsters.
var species = []string{Fox, Bunny, Hedgehog, Horse, Pony, DollStar, DollDancer, DollExplorer, Emberpup, Puddlefin, Leafling, Zapbug}

// Coats shared by every species after its own ART-BIBLE coat.
var (
	grey   = Swatch{ID: "grey", Fur: rgb(0x8b9bb4), Outline: rgb(0x5a6988)}
	pink   = Swatch{ID: "pink", Fur: rgb(0xf6757a), Outline: rgb(0xb55088)}
	yellow = Swatch{ID: "yellow", Fur: rgb(0xfeae34), Outline: rgb(0xd77643)}
)

// coats lists each species' coats; the first is the coat ART-BIBLE gives the
// species and the fallback for an unknown coat id.
var coats = map[string][]Swatch{
	Fox:      {{ID: "orange", Fur: rgb(0xf77622), Outline: rgb(0xbe4a2f)}, grey, pink, yellow},
	Bunny:    {{ID: "cream", Fur: rgb(0xead4aa), Outline: rgb(0xc28569)}, grey, pink, yellow},
	Hedgehog: {{ID: "brown", Fur: rgb(0xb86f50), Outline: rgb(0x733e39)}, grey, pink, yellow},
	Horse:    {{ID: "chestnut", Fur: rgb(0xbe4a2f), Outline: rgb(0x733e39)}, grey, pink, yellow},
	Pony:     {{ID: "white", Fur: rgb(0xffffff), Outline: rgb(0xc0cbdc)}, grey, pink, yellow},
	// A doll's coat is her outfit: the dress and shoes. Her skin, hair and
	// eyes are drawn off this blend, so they keep their colours.
	DollStar: {{ID: "blue", Fur: rgb(0x0099db), Outline: rgb(0x124e89)}, grey, pink, yellow},
	// The dancer's coat is her leotard, tutu and slippers; the explorer's
	// is her shirt and shorts (her boots and backpack are brown leather).
	DollDancer:   {{ID: "plum", Fur: rgb(0xb55088), Outline: rgb(0x68386c)}, grey, pink, yellow},
	DollExplorer: {{ID: "green", Fur: rgb(0x3e8948), Outline: rgb(0x265c42)}, grey, pink, yellow},
	// The emberpup's coat is its red fur. Its flames (the flame and
	// tail_flame parts), ember spots, belly and muzzle keep their colours.
	Emberpup: {{ID: "red", Fur: rgb(0xe43b44), Outline: rgb(0xa22633)}, grey, pink, yellow},
	// The puddlefin's coat is its blue skin. Its fins (the cheek fins are
	// its ears, plus tail_fin), pale belly and face keep their colours.
	Puddlefin: {{ID: "blue", Fur: rgb(0x0099db), Outline: rgb(0x124e89)}, grey, pink, yellow},
	// The leafling's coat is its seed-brown fur. Its leaves (the sprout and
	// its leaf tail), cream belly and face keep their colours.
	Leafling: {{ID: "brown", Fur: rgb(0xb86f50), Outline: rgb(0x733e39)}, grey, pink, yellow},
	// The zapbug's coat is its purple shell (its antenna stalks take the
	// coat's outline). Its sparks, wings, cream face plate and belly keep
	// their colours.
	Zapbug: {{ID: "purple", Fur: rgb(0x68386c), Outline: rgb(0x3e2731)}, grey, pink, yellow},
}

// presetNames are names a child can tap instead of typing one. They read the
// same in Swedish and English.
var presetNames = []string{"Pip", "Nova", "Sol", "Mio", "Tuva", "Luna", "Kotte", "Bus"}

// Species returns the ids of the twelve playable species in the order the
// title shows them: fox, bunny, hedgehog, horse, pony, doll_star,
// doll_dancer, doll_explorer, emberpup, puddlefin, leafling and zapbug.
func Species() []string {
	return append([]string(nil), species...)
}

// Coats returns the coats a child can pick for a species, its ART-BIBLE coat
// first. An unknown species gets the fox's coats.
func Coats(speciesID string) []Swatch {
	list, ok := coats[speciesID]
	if !ok {
		list = coats[Fox]
	}
	return append([]Swatch(nil), list...)
}

// Coat returns the coat with the given id for a species. An unknown coat id
// gives the species' first coat, and an unknown species gives the fox's first
// coat, so a save from an older or newer game still draws a critter.
func Coat(speciesID, coatID string) Swatch {
	list, ok := coats[speciesID]
	if !ok {
		return coats[Fox][0]
	}
	for _, c := range list {
		if c.ID == coatID {
			return c
		}
	}
	return list[0]
}

// PresetNames returns the names a child can pick without typing.
func PresetNames() []string {
	return append([]string(nil), presetNames...)
}

// CleanName turns a typed name into the critter's name: spaces around it are
// trimmed and it is cut to MaxNameLen runes, so a letter such as å is never
// split. An empty or all-space name becomes the first preset name.
func CleanName(name string) string {
	name = strings.TrimSpace(name)
	if utf8.RuneCountInString(name) > MaxNameLen {
		name = strings.TrimSpace(string([]rune(name)[:MaxNameLen]))
	}
	if name == "" {
		return presetNames[0]
	}
	return name
}

// rgb turns a 0xrrggbb hex value into an opaque colour.
func rgb(hex uint32) color.NRGBA {
	return color.NRGBA{R: uint8(hex >> 16), G: uint8(hex >> 8), B: uint8(hex), A: 0xff}
}
