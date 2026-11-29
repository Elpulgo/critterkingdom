// Package preset says what each age preset turns on (docs/PLAN.md §7 (5),
// M7): how enemies are scaled, whether the helper arrow shows, how many hints
// to give and whether the critter walks where a finger taps. A preset's
// identity is combat.Preset; features read its Profile instead of comparing
// presets, so tuning a preset is a change to one table.
package preset

import "github.com/Elpulgo/critterkingdom/internal/combat"

// HintLevel is how many hints a preset gives. The zero value is HintsFewer.
type HintLevel int

const (
	// HintsFewer gives the hints an Explorer (7 to 9) needs.
	HintsFewer HintLevel = iota
	// HintsMore gives a Little Explorer (5 to 6) extra hints.
	HintsMore
)

// Profile is the set of switches an age preset turns on.
type Profile struct {
	// Enemies is the preset enemy stats are scaled for (combat.EnemyDef.ForPreset).
	Enemies combat.Preset
	// HelperArrow shows the arrow that points to the next quest step.
	HelperArrow bool
	// Hints is how many hints to give.
	Hints HintLevel
	// TapToWalk makes the critter walk where a finger taps instead of
	// showing the touch pad.
	TapToWalk bool
}

// For returns the profile of preset p. Little Explorer gets easier enemies,
// the helper arrow, more hints and tap-to-walk; Explorer gets base enemies,
// no arrow, fewer hints and leaves the controls as they are. Like
// combat.EnemyDef.ForPreset, any value other than combat.PresetLittleExplorer
// is treated as combat.PresetExplorer.
func For(p combat.Preset) Profile {
	if p == combat.PresetLittleExplorer {
		return Profile{
			Enemies:     combat.PresetLittleExplorer,
			HelperArrow: true,
			Hints:       HintsMore,
			TapToWalk:   true,
		}
	}
	return Profile{
		Enemies:     combat.PresetExplorer,
		HelperArrow: false,
		Hints:       HintsFewer,
		TapToWalk:   false,
	}
}
