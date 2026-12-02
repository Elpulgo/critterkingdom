package main

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
)

// shippedBossRewards loads the boss rewards of the embedded data/bosses.json,
// as the game does at start.
func shippedBossRewards(t *testing.T) map[string]combat.BossReward {
	t.Helper()
	rewards, err := assets.LoadBossRewards()
	if err != nil {
		t.Fatalf("LoadBossRewards: %v", err)
	}
	return rewards
}
