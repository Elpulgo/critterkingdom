package main

import (
	"log"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/guide"
	"github.com/Elpulgo/critterkingdom/internal/preset"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// presetApplier applies an age preset to the running game: the scene's
// enemies, the touch pad, the HUD's helper arrow, and the preset the
// autosaver writes to the slot. The title screen (#51) and settings (#47)
// call its applyPreset once they push the preset picker.
type presetApplier struct {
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
