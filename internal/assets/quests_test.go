package assets_test

import (
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/quest"
)

func TestLoadQuests_LoadsTheMissingHatQuestFromTheEmbeddedFiles(t *testing.T) {
	defs, err := assets.LoadQuests()
	if err != nil {
		t.Fatalf("LoadQuests: %v", err)
	}

	want := []quest.Definition{{
		ID:    "berry_pie",
		Giver: "baker_badger",
		Title: quest.Text{"en": "Berry Pie", "sv": "Bärpaj"},
		Steps: []quest.Step{
			{Type: quest.Collect, Item: "berry", Count: 5, Icon: "berry"},
			{Type: quest.Talk, NPC: "baker_badger", Icon: "speech"},
		},
		Reward: quest.Reward{Sticker: "pie_helper", Item: "cookie"},
	}, {
		ID:    "fix_bridge",
		Giver: "beaver_woodcutter",
		Title: quest.Text{"en": "Fix the Bridge", "sv": "Laga bron"},
		Steps: []quest.Step{
			{Type: quest.Collect, Item: "plank", Count: 3, Icon: "plank"},
			{Type: quest.Deliver, Item: "plank", Count: 3, NPC: "beaver_woodcutter", Icon: "plank"},
		},
	}, {
		ID:    "missing_hat",
		Giver: "grandma_hedgehog",
		Title: quest.Text{"en": "The Missing Hat", "sv": "Den försvunna hatten"},
		Steps: []quest.Step{
			{Type: quest.GoTo, Target: "meadow", Icon: "footsteps"},
			{Type: quest.Collect, Item: "grandmas_hat", Count: 1, Icon: "hat"},
			{Type: quest.Talk, NPC: "grandma_hedgehog", Icon: "speech"},
		},
		Reward: quest.Reward{Sticker: "hat_hero", Item: "cookie"},
	}, {
		ID:    "scared_mouse",
		Giver: "pip_mouse",
		Title: quest.Text{"en": "Scared Little Mouse", "sv": "Den rädda lilla musen"},
		Steps: []quest.Step{
			{Type: quest.Befriend, Critter: "firefly", Icon: "sticker"},
			{Type: quest.Talk, NPC: "pip_mouse", Companion: "firefly", Time: "night", Icon: "speech"},
		},
		Reward: quest.Reward{Sticker: "mouse_friend", Item: "cookie"},
	}, {
		ID:    "sleepy_tree",
		Giver: "mayor_owl",
		Main:  true,
		Title: quest.Text{"en": "The Sleepy Tree", "sv": "Det sömniga trädet"},
		Steps: []quest.Step{
			{Type: quest.Collect, Item: "glow_seed", Count: 4, Icon: "glow_seed", CountHeld: true},
			{Type: quest.Deliver, Item: "glow_seed", Count: 4, NPC: "mayor_owl", Icon: "glow_seed"},
		},
		Reward: quest.Reward{Sticker: "tree_waker", Item: "leaf_crown"},
	}, {
		ID:    "slimes_in_the_berry_patch",
		Giver: "baker_badger",
		Title: quest.Text{"en": "Slimes in the Berry Patch", "sv": "Surt Slem i bärlandet"},
		Steps: []quest.Step{
			{Type: quest.Defeat, Enemy: "sulky_slime", Count: 3, Icon: "stick"},
			{Type: quest.Talk, NPC: "baker_badger", Icon: "speech"},
		},
		Reward: quest.Reward{Sticker: "slime_calmer", Item: "cookie"},
	}}
	if !reflect.DeepEqual(defs, want) {
		t.Errorf("LoadQuests() =\n%+v\nwant\n%+v", defs, want)
	}
}
