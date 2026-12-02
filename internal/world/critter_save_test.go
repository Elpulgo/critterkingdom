package world_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/avatar"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// Every character a child can pick on the title, in every coat, must load
// with its part images, be ready to draw in that coat, and come back from a
// save as the same character: a species or coat the world does not know
// would quietly start the game as the fox, or in the species' first coat.
func TestCritterFromASave_EveryPlayableSpeciesInEveryCoatStartsTheWorldAsThatCritter(t *testing.T) {
	for _, species := range avatar.Species() {
		for _, coat := range avatar.Coats(species) {
			t.Run(species+"/"+coat.ID, func(t *testing.T) {
				character, err := assets.LoadCharacter(species)
				if err != nil {
					t.Fatalf("LoadCharacter(%q): %v", species, err)
				}
				images, err := assets.LoadCharacterImages(character)
				if err != nil {
					t.Fatalf("LoadCharacterImages(%q): %v", species, err)
				}
				if _, err := world.CritterImages(character.Layout, images, species, coat.ID); err != nil {
					t.Fatalf("CritterImages(%q, %q): %v", species, coat.ID, err)
				}
				store := save.FileStore{Dir: t.TempDir()}
				if err := save.Write(store, "slot1", save.SaveGame{Critter: save.Critter{Name: "Pip", Species: species, Colour: coat.ID}}); err != nil {
					t.Fatalf("Write: %v", err)
				}
				saved, err := save.Read(store, "slot1")
				if err != nil {
					t.Fatalf("Read: %v", err)
				}

				scene, err := world.NewScene(nil, assets.LoadMap, "village",
					world.WithCritter(saved.Critter.Species, saved.Critter.Colour),
					world.WithCharacters(assets.LoadCharacter),
					world.WithCharacterImages(assets.LoadCharacterImages),
				)
				if err != nil {
					t.Fatalf("NewScene from the save: %v", err)
				}

				if gotSpecies, gotCoat := scene.Look(); gotSpecies != species || gotCoat != coat.ID {
					t.Errorf("the save started the world as %s in %s; want %s in %s", gotSpecies, gotCoat, species, coat.ID)
				}
			})
		}
	}
}
