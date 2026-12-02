package combat_test

import (
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
)

func TestParseBossRewards_ABrokenEntryIsRefusedNamingTheEntry(t *testing.T) {
	tests := []struct {
		name  string
		entry string
		want  []string
	}{
		{"empty boss id", `{"id": "", "rewards": {"items": ["glow_seed"]}}`, []string{"boss 1", "empty id"}},
		{"boss id given twice", `{"id": "grumbling_grub", "rewards": {"items": ["glow_seed"]}}`, []string{"boss 1", `"grumbling_grub"`, "duplicate id"}},
		{"empty reward item", `{"id": "bristlecone", "rewards": {"items": ["glow_seed", ""]}}`, []string{"boss 1", `"bristlecone"`, "reward item 1", "empty"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			data := `[{"id": "grumbling_grub", "rewards": {"items": ["glow_seed"], "weapon": "sturdy_stick"}}, ` + tc.entry + `]`

			rewards, err := combat.ParseBossRewards([]byte(data))

			if err == nil {
				t.Fatalf("ParseBossRewards(%s) = %v, nil; want an error", data, rewards)
			}
			for _, w := range tc.want {
				if !strings.Contains(err.Error(), w) {
					t.Errorf("error %q does not name %s", err, w)
				}
			}
		})
	}
}
