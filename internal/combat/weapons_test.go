package combat_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
)

func TestWeaponDamage_TheSturdyStickHitsForTwoAndEveryOtherSwingForOne(t *testing.T) {
	tests := []struct {
		name   string
		weapon string
		want   int
	}{
		{"the stick", "stick", 1},
		{"the Sturdy Stick", "sturdy_stick", 2},
		{"no weapon yet", "", 1},
		{"a weapon from a newer save", "golden_branch", 1},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := combat.WeaponDamage(tc.weapon); got != tc.want {
				t.Errorf("WeaponDamage(%q) = %d; want %d", tc.weapon, got, tc.want)
			}
		})
	}
}
