package combat_test

import (
	"math/rand/v2"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
)

func TestRollDrops_EachEntryIsRolledIndependentlyInTableOrder(t *testing.T) {
	// Seed (1, 0) yields the draws 0.2384 0.5009 | 0.0500 0.4895 |
	// 0.7500 0.5726 | 0.1154 0.0057 | 0.7710 0.2920, one per entry: a heart
	// drops under 0.5 and a berry under 0.2.
	rng := rand.New(rand.NewPCG(1, 0))
	table := []combat.Drop{{Item: "heart", Chance: 0.5}, {Item: "berry", Chance: 0.2}}
	want := [][]string{
		{"heart"},
		{"heart"},
		nil,
		{"heart", "berry"},
		nil,
	}

	for i, w := range want {
		if got := combat.RollDrops(table, rng); !slices.Equal(got, w) {
			t.Errorf("roll %d = %v, want %v", i+1, got, w)
		}
	}
}

func TestRollDrops_ACertainDropAlwaysDrops(t *testing.T) {
	rng := rand.New(rand.NewPCG(7, 0))
	table := []combat.Drop{{Item: "heart", Chance: 1}}

	for i := range 1000 {
		if got := combat.RollDrops(table, rng); !slices.Equal(got, []string{"heart"}) {
			t.Fatalf("roll %d = %v, want [heart]", i+1, got)
		}
	}
}

func TestRollDrops_AnEmptyTableDropsNothingAndLeavesTheGeneratorUntouched(t *testing.T) {
	for _, table := range [][]combat.Drop{nil, {}} {
		rng := rand.New(rand.NewPCG(1, 0))
		if got := combat.RollDrops(table, rng); len(got) != 0 {
			t.Errorf("RollDrops(%v) = %v, want nothing", table, got)
		}
		// Seed (1, 0) starts with 0.2384...: an untouched generator still gives it.
		if got, want := rng.Float64(), rand.New(rand.NewPCG(1, 0)).Float64(); got != want {
			t.Errorf("after RollDrops(%v) the next draw is %v, want the first draw %v", table, got, want)
		}
	}
}

func TestParsePotDrops_ABrokenDropIsRefusedNamingTheDrop(t *testing.T) {
	tests := []struct {
		name string
		drop string
		want []string
	}{
		{"chance of 0", `{"item": "berry", "chance": 0}`, []string{"pots", "drop 1", `"berry"`, "chance"}},
		{"chance above 1", `{"item": "berry", "chance": 1.01}`, []string{"pots", "drop 1", `"berry"`, "chance"}},
		{"empty item", `{"item": "", "chance": 0.2}`, []string{"pots", "drop 1", "empty item"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			data := `{"drops": [{"item": "heart", "chance": 0.5}, ` + tc.drop + `]}`

			drops, err := combat.ParsePotDrops([]byte(data))

			if err == nil {
				t.Fatalf("ParsePotDrops(%s) = %v, nil; want an error", data, drops)
			}
			for _, w := range tc.want {
				if !strings.Contains(err.Error(), w) {
					t.Errorf("error %q does not name %s", err, w)
				}
			}
		})
	}
}

func TestParsePotDrops_AValidTableIsReturnedInOrder(t *testing.T) {
	drops, err := combat.ParsePotDrops([]byte(`{"drops": [{"item": "heart", "chance": 0.5}, {"item": "berry", "chance": 1}]}`))
	if err != nil {
		t.Fatalf("ParsePotDrops: %v", err)
	}
	want := []combat.Drop{{Item: "heart", Chance: 0.5}, {Item: "berry", Chance: 1}}
	if !slices.Equal(drops, want) {
		t.Errorf("ParsePotDrops = %v, want %v", drops, want)
	}
}
