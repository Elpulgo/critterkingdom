package combat_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
)

func TestWeaponDamage_TheSturdyStickAndSparkleWandHitForTwoAndEveryOtherSwingForOne(t *testing.T) {
	tests := []struct {
		name   string
		weapon string
		want   int
	}{
		{"the stick", "stick", 1},
		{"the Sturdy Stick", "sturdy_stick", 2},
		{"the Sparkle Wand", "sparkle_wand", 2},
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

func TestShootsSparkle_OnlyTheSparkleWandShoots(t *testing.T) {
	tests := []struct {
		name   string
		weapon string
		want   bool
	}{
		{"the Sparkle Wand", "sparkle_wand", true},
		{"the stick", "stick", false},
		{"the Sturdy Stick", "sturdy_stick", false},
		{"no weapon yet", "", false},
		{"a weapon from a newer save", "golden_branch", false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := combat.ShootsSparkle(tc.weapon); got != tc.want {
				t.Errorf("ShootsSparkle(%q) = %t; want %t", tc.weapon, got, tc.want)
			}
		})
	}
}
