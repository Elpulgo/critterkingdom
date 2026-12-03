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

func TestWeaponInUse_TheNewestWeaponInTheOrderIsUsedWhateverOrderItWasGranted(t *testing.T) {
	tests := []struct {
		name  string
		owned []string
		want  string
	}{
		{"no weapon yet", nil, ""},
		{"the stick alone", []string{"stick"}, "stick"},
		{"the Sturdy Stick after the stick", []string{"stick", "sturdy_stick"}, "sturdy_stick"},
		{"the Sturdy Stick granted after the Sparkle Wand", []string{"sparkle_wand", "sturdy_stick"}, "sparkle_wand"},
		{"the stick granted after the Sturdy Stick", []string{"sturdy_stick", "stick"}, "sturdy_stick"},
		{"a weapon from a newer save beside the stick", []string{"golden_branch", "stick"}, "stick"},
		{"only a weapon from a newer save", []string{"golden_branch"}, "golden_branch"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := combat.WeaponInUse(tc.owned); got != tc.want {
				t.Errorf("WeaponInUse(%q) = %q; want %q", tc.owned, got, tc.want)
			}
		})
	}
}
