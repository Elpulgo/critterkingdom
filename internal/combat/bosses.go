package combat

import (
	"encoding/json"
	"fmt"
)

// BossReward is what a boss hands over the first time it is befriended: 1 of
// each item in Items, in order, and Weapon when it is not empty.
type BossReward struct {
	Items  []string `json:"items"`
	Weapon string   `json:"weapon"`
}

// bossEntry is one entry of bosses.json: a boss id and its rewards.
type bossEntry struct {
	ID      string     `json:"id"`
	Rewards BossReward `json:"rewards"`
}

// ParseBossRewards parses a bosses.json file, an array of
// {"id", "rewards": {"items": [...], "weapon": ""}}, and returns the rewards
// by boss id. An entry with an empty id, an id an earlier entry already has,
// or an empty reward item is an error naming the entry by index and id. A
// boss with no entry gives no rewards.
func ParseBossRewards(data []byte) (map[string]BossReward, error) {
	var entries []bossEntry
	if err := json.Unmarshal(data, &entries); err != nil {
		return nil, fmt.Errorf("parse bosses: %w", err)
	}
	rewards := make(map[string]BossReward, len(entries))
	for i, e := range entries {
		if e.ID == "" {
			return nil, fmt.Errorf("boss %d: empty id", i)
		}
		if _, dup := rewards[e.ID]; dup {
			return nil, fmt.Errorf("boss %d %q: duplicate id", i, e.ID)
		}
		for j, item := range e.Rewards.Items {
			if item == "" {
				return nil, fmt.Errorf("boss %d %q: reward item %d is empty", i, e.ID, j)
			}
		}
		rewards[e.ID] = e.Rewards
	}
	return rewards, nil
}
