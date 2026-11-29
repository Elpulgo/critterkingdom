package preset_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/preset"
)

func TestFor_LittleExplorerGetsGentleEnemiesArrowMoreHintsAndTap_ExplorerGetsBaseEnemiesAndFewerHints(t *testing.T) {
	tests := []struct {
		name   string
		preset combat.Preset
		want   preset.Profile
	}{
		{
			name:   "little explorer",
			preset: combat.PresetLittleExplorer,
			want: preset.Profile{
				Enemies:     combat.PresetLittleExplorer,
				HelperArrow: true,
				Hints:       preset.HintsMore,
				TapToWalk:   true,
			},
		},
		{
			name:   "explorer",
			preset: combat.PresetExplorer,
			want: preset.Profile{
				Enemies:     combat.PresetExplorer,
				HelperArrow: false,
				Hints:       preset.HintsFewer,
				TapToWalk:   false,
			},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := preset.For(tc.preset); got != tc.want {
				t.Errorf("For(%v) = %+v; want %+v", tc.preset, got, tc.want)
			}
		})
	}
}
