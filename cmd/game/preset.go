package main

import (
	"log"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/guide"
	"github.com/Elpulgo/critterkingdom/internal/preset"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// choosePreset returns the age preset a start uses, from option, the
// -preset / ?preset= start option ("" when not given), and saved, the
// slot's saved preset ("" when none is picked yet):
//
//  1. the option's preset when it is given, Explorer when it names no
//     preset (logged);
//  2. else the saved preset;
//  3. else ask is true: the player picks in the preset picker, and p is
//     Explorer, which the scene starts on until the pick. A saved value
//     that names no preset asks too.
func choosePreset(option, saved string) (p combat.Preset, ask bool) {
	var err error
	if option != "" {
		if p, err = combat.ParsePreset(option); err != nil {
			log.Printf("preset: %v; starting on explorer", err)
		}
		return p, false
	}
	if p, err = combat.ParsePreset(saved); err == nil {
		return p, false
	}
	if saved != "" {
		log.Printf("saved preset %q is not a preset; asking for one", saved)
	}
	return combat.PresetExplorer, true
}

// presetApplier applies an age preset to the running game: the scene's
// enemies, the touch pad, the HUD's helper arrow, and the preset the
// autosaver writes to the slot. The title screen (#51) and settings (#47)
// call its applyPreset once they push the preset picker.
type presetApplier struct {
	// stack is the scene stack the game runs, on which start pushes the
	// preset picker.
	stack *engine.Stack
	scene *world.Scene
	game  *engine.Game
	hud   *hudScene
	// arrow is the -arrow / ?arrow= start option, which overrides the
	// preset's helper arrow (arrowEnabled).
	arrow string
	// loadAtlas builds the helper arrow's atlas. It is called at most once,
	// the first time the arrow is turned on, since it loads every map.
	loadAtlas func() (*guide.Atlas, error)
	// markSavePoint asks the autosaver to write the slot after this tick;
	// a no-op when the slot is not autosaved.
	markSavePoint func()

	// atlas is the atlas loadAtlas built, kept while the arrow is off so
	// turning it on again does not build another; nil until then.
	atlas *guide.Atlas
	// atlasTried is true once loadAtlas has been called, whether or not it
	// built the atlas.
	atlasTried bool

	// name is the applied preset's name the autosaver writes to the slot,
	// "" while none is picked. It starts as the slot's saved preset.
	name string
	// profile is the applied preset's profile, for features that read the
	// hint level.
	profile preset.Profile
}

// applyPreset switches the running game to the preset p: enemies spawned
// from the next map entry or nap get p's stats, Little Explorer turns the
// touch pad off for tap-to-walk while Explorer leaves the controls alone, the
// helper arrow follows p unless the arrow start option forces it, and p is
// recorded and saved to the slot at the next autosave.
func (a *presetApplier) applyPreset(p combat.Preset) {
	prof := preset.For(p)
	a.scene.SetPreset(prof.Enemies)
	if prof.TapToWalk {
		a.game.SetTouchPad(false)
	}
	a.showArrow(arrowEnabled(p, a.arrow))
	a.profile = prof
	a.name = p.Name()
	a.markSavePoint()
}

// showArrow turns the HUD's helper arrow on or off. Turning it on builds the
// atlas the first time; when that fails it logs the error and the arrow
// stays off, without trying again.
func (a *presetApplier) showArrow(on bool) {
	if !on {
		a.hud.setArrow(nil)
		return
	}
	if !a.atlasTried {
		a.atlasTried = true
		atlas, err := a.loadAtlas()
		if err != nil {
			log.Printf("helper arrow: %v; playing without it", err)
		} else {
			a.atlas = atlas
		}
	}
	a.hud.setArrow(a.atlas)
}

// start sets the start's preset going before the first tick, given p and
// ask as choosePreset returned them. Without ask it applies p, so it is
// written to the slot by the next autosave. With ask it pushes the picker
// newPicker returns on the stack, pausing the world, which started on
// Explorer, until a preset is picked there, and then applies the pick.
func (a *presetApplier) start(p combat.Preset, ask bool, newPicker func() *ui.PresetPicker) {
	if !ask {
		a.applyPreset(p)
		return
	}
	a.stack.Push(&presetPicking{PresetPicker: newPicker(), apply: a.applyPreset})
}

// presetPicking is the preset picker on the scene stack: it hands the
// preset picked to apply in the tick it is picked, the tick after which the
// stack removes the picker.
type presetPicking struct {
	*ui.PresetPicker
	apply func(combat.Preset)
}

// Update updates the picker and applies the preset once it is picked.
func (o *presetPicking) Update(f engine.Frame) error {
	if o.Done() {
		return nil
	}
	if err := o.PresetPicker.Update(f); err != nil {
		return err
	}
	if p, ok := o.Picked(); ok {
		o.apply(p)
	}
	return nil
}
