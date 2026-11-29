package main

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/guide"
	"github.com/Elpulgo/critterkingdom/internal/preset"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// newPresetApplier wires an applier as main does over a real village scene
// started on Explorer, the HUD over it with no arrow, and a game running
// them with the touch pad as -pad would set it, and the arrow start option
// arrow. It marks no save point.
func newPresetApplier(t *testing.T, play *session.Session, touchPad bool, arrow string) *presetApplier {
	t.Helper()
	_, uiImages, err := loadInterfaceImages()
	if err != nil {
		t.Fatalf("loadInterfaceImages: %v", err)
	}
	scene, err := world.NewScene(nil, assets.LoadMap, "village", world.WithPreset(combat.PresetExplorer))
	if err != nil {
		t.Fatalf("NewScene(village): %v", err)
	}
	hud := newHUDScene(nil, scene, play, nil)
	stack := engine.NewStack(hud)
	game, err := engine.NewGame(stack, engine.Options{TouchPad: touchPad, UIImages: uiImages})
	if err != nil {
		t.Fatalf("NewGame: %v", err)
	}
	return &presetApplier{stack: stack, scene: scene, game: game, hud: hud, arrow: arrow, loadAtlas: loadAtlas, markSavePoint: func() {}}
}

func TestPreset_LittleExplorerGivesGentleEnemiesTapToWalkAndTheArrow_ExplorerGivesBaseEnemiesNoArrowAndLeavesTheControls(t *testing.T) {
	a := newPresetApplier(t, hatSession(t), true, "")
	var firstAtlas *guide.Atlas

	// The steps run in order on one game whose touch pad starts on.
	steps := []struct {
		apply     combat.Preset
		wantPad   bool
		wantArrow bool
		wantHints preset.HintLevel
		wantName  string
	}{
		{combat.PresetExplorer, true, false, preset.HintsFewer, "explorer"},
		{combat.PresetLittleExplorer, false, true, preset.HintsMore, "little-explorer"},
		// Explorer leaves the pad off as Little Explorer left it.
		{combat.PresetExplorer, false, false, preset.HintsFewer, "explorer"},
		{combat.PresetLittleExplorer, false, true, preset.HintsMore, "little-explorer"},
	}
	for i, st := range steps {
		a.applyPreset(st.apply)

		if got := a.scene.Preset(); got != st.apply {
			t.Errorf("step %d, %s: next spawn's enemies on %s; want %s", i, st.wantName, got.Name(), st.wantName)
		}
		if got := a.game.TouchPad(); got != st.wantPad {
			t.Errorf("step %d, %s: touch pad on = %v; want %v", i, st.wantName, got, st.wantPad)
		}
		if got := a.hud.atlas != nil; got != st.wantArrow {
			t.Errorf("step %d, %s: arrow shown = %v; want %v", i, st.wantName, got, st.wantArrow)
		}
		if a.profile.Hints != st.wantHints || a.name != st.wantName {
			t.Errorf("step %d, %s: recorded hints %v and name %q; want hints %v and name %q", i, st.wantName, a.profile.Hints, a.name, st.wantHints, st.wantName)
		}
		// The atlas is built the first time the arrow is turned on and
		// reused after that.
		if st.wantArrow {
			if firstAtlas == nil {
				firstAtlas = a.hud.atlas
			} else if a.hud.atlas != firstAtlas {
				t.Errorf("step %d, %s: the arrow got a newly built atlas; want the one built at step 1", i, st.wantName)
			}
		}
	}
}

func TestPreset_TheArrowStartOptionWinsOverTheAppliedPreset(t *testing.T) {
	tests := []struct {
		name      string
		option    string
		apply     combat.Preset
		wantArrow bool
	}{
		{"little-explorer with -arrow=off", "off", combat.PresetLittleExplorer, false},
		{"explorer with -arrow=on", "on", combat.PresetExplorer, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			a := newPresetApplier(t, hatSession(t), false, tc.option)

			a.applyPreset(tc.apply)

			if got := a.hud.atlas != nil; got != tc.wantArrow {
				t.Errorf("arrow shown = %v; want %v", got, tc.wantArrow)
			}
		})
	}
}

func TestPreset_AnArrowAtlasThatCannotBeBuiltLeavesTheArrowOff(t *testing.T) {
	a := newPresetApplier(t, hatSession(t), false, "")
	// A map list naming a map that is not shipped makes the real atlas fail.
	a.loadAtlas = func() (*guide.Atlas, error) {
		return guide.NewAtlas(assets.LoadMap, []string{"village", "no_such_map"})
	}

	a.applyPreset(combat.PresetLittleExplorer)

	if a.hud.atlas != nil {
		t.Errorf("arrow shown with an atlas that failed to build; want it off")
	}
	if a.scene.Preset() != combat.PresetLittleExplorer || a.name != "little-explorer" {
		t.Errorf("preset on the scene %s, recorded %q; want little-explorer applied anyway", a.scene.Preset().Name(), a.name)
	}
}

func TestPreset_ApplyingAPresetMarksASavePoint_SoTheNextAutosaveHoldsIt(t *testing.T) {
	quests, items := shippedContent(t)
	store := save.FileStore{Dir: t.TempDir()}
	loaded := loadPlaythrough(store, "slot1", "", quests, items)
	a := newPresetApplier(t, loaded.session, false, "")
	a.name = loaded.preset
	autosaver := newSlotAutosaver(store, "slot1", loaded.critter, loaded.session,
		func() (string, geom.Vec) { return a.scene.Position() },
		func() string { return a.name })
	a.markSavePoint = autosaver.MarkDirty

	for _, p := range []combat.Preset{combat.PresetLittleExplorer, combat.PresetExplorer} {
		a.applyPreset(p)
		if err := autosaver.Flush(); err != nil {
			t.Fatalf("Flush: %v", err)
		}

		again := loadPlaythrough(store, "slot1", "", quests, items)
		if again.preset != p.Name() {
			t.Errorf("slot's preset after applying %s and an autosave = %q; want %q", p.Name(), again.preset, p.Name())
		}
	}
}

func TestPreset_AStartUsesTheStartOptionElseTheSavedPresetElseAsks(t *testing.T) {
	tests := []struct {
		name    string
		option  string
		saved   string
		want    combat.Preset
		wantAsk bool
	}{
		{"option over no save", "little-explorer", "", combat.PresetLittleExplorer, false},
		{"option over a saved preset", "explorer", "little-explorer", combat.PresetExplorer, false},
		{"option over a garbage save", "little-explorer", "grown-up", combat.PresetLittleExplorer, false},
		{"unknown option gives explorer", "toddler", "little-explorer", combat.PresetExplorer, false},
		{"saved little-explorer", "", "little-explorer", combat.PresetLittleExplorer, false},
		{"saved explorer", "", "explorer", combat.PresetExplorer, false},
		{"nothing picked yet asks on explorer", "", "", combat.PresetExplorer, true},
		{"garbage save asks on explorer", "", "grown-up", combat.PresetExplorer, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, ask := choosePreset(tc.option, tc.saved)

			if got != tc.want || ask != tc.wantAsk {
				t.Errorf("choosePreset(%q, %q) = %s, ask %v; want %s, ask %v", tc.option, tc.saved, got.Name(), ask, tc.want.Name(), tc.wantAsk)
			}
		})
	}
}

func TestPreset_ANewSlotAsksOnce_ThePickIsSavedAndTheNextStartUsesItWithoutAsking(t *testing.T) {
	quests, items := shippedContent(t)
	store := save.FileStore{Dir: t.TempDir()}
	// startSlot starts slot1 of store with no -preset as main does, up to
	// the first tick.
	startSlot := func() (*presetApplier, *save.Autosaver) {
		loaded := loadPlaythrough(store, "slot1", "", quests, items)
		a := newPresetApplier(t, loaded.session, false, "")
		a.name = loaded.preset
		autosaver := newSlotAutosaver(store, "slot1", loaded.critter, loaded.session,
			func() (string, geom.Vec) { return a.scene.Position() },
			func() string { return a.name })
		a.markSavePoint = autosaver.MarkDirty
		p, ask := choosePreset("", loaded.preset)
		a.start(p, ask, func() *ui.PresetPicker {
			return ui.NewPresetPicker(nil, nil, func(key string) string { return key })
		})
		return a, autosaver
	}
	// Paw picks the highlighted button, Little Explorer on a new slot.
	paw := engine.Frame{Input: engine.Input{Paw: true}, DT: 1.0 / 60, ScreenW: 1024, ScreenH: 768, Unit: 1}

	first, autosaver := startSlot()
	if !first.stack.Overlaid() {
		t.Fatalf("a new slot started with no picker; want the picker asking for a preset")
	}
	if err := first.stack.Update(paw); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if err := autosaver.Flush(); err != nil {
		t.Fatalf("Flush: %v", err)
	}
	if first.stack.Overlaid() || first.scene.Preset() != combat.PresetLittleExplorer {
		t.Errorf("after the pick: picker still up = %v, scene on %s; want it closed and little-explorer applied", first.stack.Overlaid(), first.scene.Preset().Name())
	}

	again, _ := startSlot()

	if again.stack.Overlaid() {
		t.Errorf("the slot asked again after little-explorer was picked and saved; want no picker")
	}
	if again.scene.Preset() != combat.PresetLittleExplorer || again.name != "little-explorer" {
		t.Errorf("second start on %s with %q recorded; want little-explorer", again.scene.Preset().Name(), again.name)
	}
}
