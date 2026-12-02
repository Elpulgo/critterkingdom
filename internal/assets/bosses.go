package assets

import (
	"fmt"
	"io/fs"

	embedded "github.com/Elpulgo/critterkingdom/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
)

// LoadBossRewards loads what each boss hands over the first time it is
// befriended, by boss id, from the embedded data/bosses.json.
func LoadBossRewards() (map[string]combat.BossReward, error) {
	b, err := fs.ReadFile(embedded.FS, "data/bosses.json")
	if err != nil {
		return nil, fmt.Errorf("read bosses: %w", err)
	}
	rewards, err := combat.ParseBossRewards(b)
	if err != nil {
		return nil, fmt.Errorf("load bosses: %w", err)
	}
	return rewards, nil
}
