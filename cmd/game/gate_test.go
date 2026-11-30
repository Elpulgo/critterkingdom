package main

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

func TestGateOpen_ALightGateOpensForALightingCompanionOrAHeldLantern(t *testing.T) {
	defs, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	gate := world.Gate{ObjectID: 7, Needs: world.GateNeedsLight}

	tests := []struct {
		name      string
		companion string // "" for none
		lantern   bool
		want      bool
	}{
		{name: "the firefly companion lights the way", companion: "firefly", want: true},
		{name: "a held lantern lights the way", lantern: true, want: true},
		{name: "no companion and no lantern stays shut", want: false},
		{name: "a snail companion stays shut", companion: "snail", want: false},
		{name: "a frog companion, whose ability is fetch, stays shut", companion: "frog", want: false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			play := session.New(defs, items)
			play.SetSpecies(speciesIDs(species))
			if tc.companion != "" {
				play.UnlockSticker(tc.companion)
				if err := play.SetCompanion(tc.companion); err != nil {
					t.Fatalf("SetCompanion(%q): %v", tc.companion, err)
				}
			}
			if tc.lantern {
				if err := play.Inventory().Add("lantern", 1); err != nil {
					t.Fatalf("Add(lantern): %v", err)
				}
			}

			if got := gateOpen(play, species)("meadow", gate); got != tc.want {
				t.Errorf("light gate open = %v; want %v", got, tc.want)
			}
		})
	}
}

func TestGateOpen_AQuestGateOpensOnlyOnceItsQuestIsDone(t *testing.T) {
	defs, items := shippedContent(t)
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatalf("LoadCritters: %v", err)
	}
	play := session.New(defs, items)
	open := gateOpen(play, species)
	gate := world.Gate{ObjectID: 3, Needs: world.GateNeedsQuest, Quest: "missing_hat"}

	if open("meadow", gate) {
		t.Fatal("quest gate open before The Missing Hat is started; want shut")
	}
	if err := play.Log().Start("missing_hat"); err != nil {
		t.Fatalf("Start(missing_hat): %v", err)
	}
	play.EnterArea("meadow")
	if err := play.Collect(session.ItemKey{Map: "meadow", ObjectID: 1}, "grandmas_hat"); err != nil {
		t.Fatalf("Collect the hat: %v", err)
	}
	if open("meadow", gate) {
		t.Fatal("quest gate open with The Missing Hat on its last step; want shut until it is done")
	}
	play.TalkTo("grandma_hedgehog")
	if !open("meadow", gate) {
		t.Error("quest gate shut after The Missing Hat is done; want open")
	}
}
