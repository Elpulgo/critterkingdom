package assets_test

import (
	"errors"
	"io/fs"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/avatar"
)

func TestLoadCharacter_TheFoxIsBuiltFromPartsInEveryViewAndUsesAllFiveMotions(t *testing.T) {
	fox, err := assets.LoadCharacter("fox")
	if err != nil {
		t.Fatalf(`LoadCharacter("fox"): %v`, err)
	}

	for _, view := range []string{anim.ViewDown, anim.ViewUp, anim.ViewSide} {
		v := fox.Layout.View(view)
		if v.Name != view {
			t.Errorf("the fox has no %s view (got the %s view instead)", view, v.Name)
			continue
		}
		has := make(map[string]bool, len(v.Parts))
		for _, p := range v.Parts {
			has[p.Name] = true
		}
		for _, part := range []string{"head", "body", "ear_left", "ear_right", "tail", "foot_left", "foot_right"} {
			if !has[part] {
				t.Errorf("the fox's %s view has no %s", view, part)
			}
		}
	}

	used := make(map[anim.MotionKind]bool)
	for _, a := range []anim.Animation{fox.Idle, fox.Walk} {
		for _, m := range a.Motions {
			used[m.Kind] = true
		}
	}
	for _, kind := range []anim.MotionKind{anim.Breathe, anim.Blink, anim.Bob, anim.Patter, anim.Wiggle} {
		if !used[kind] {
			t.Errorf("neither the fox's idle nor its walk uses %s", kind)
		}
	}

	if !slices.ContainsFunc(fox.Swing.Motions, func(m anim.Motion) bool { return m.Kind == anim.Lean && m.Period == 0.25 }) {
		t.Errorf("the fox's swing has no lean with a period of 0.25 s (got %+v)", fox.Swing.Motions)
	}
}

// Every species a child can pick on the title must load as a character with
// the parts ART-BIBLE lists for the playable critters in all three views,
// and an idle and a walk that each move something the view shows, so the
// critter never stands frozen whichever way it faces.
func TestLoadCharacter_EveryPlayableSpeciesHasItsPartsAndAnIdleAndAWalkInEveryView(t *testing.T) {
	everyView := []string{"tail", "body", "foot_left", "foot_right", "ear_left", "ear_right", "head"}
	ownParts := map[string][]string{avatar.Hedgehog: {"spines"}}
	faceViews := []string{anim.ViewDown, anim.ViewSide}

	for _, species := range avatar.Species() {
		t.Run(species, func(t *testing.T) {
			c, err := assets.LoadCharacter(species)
			if err != nil {
				t.Fatalf("LoadCharacter(%q): %v", species, err)
			}
			for _, view := range []string{anim.ViewDown, anim.ViewUp, anim.ViewSide} {
				v := c.Layout.View(view)
				if v.Name != view {
					t.Errorf("no %s view (got the %s view instead)", view, v.Name)
					continue
				}
				has := make(map[string]bool, len(v.Parts))
				for _, p := range v.Parts {
					has[p.Name] = true
				}
				want := append(append([]string(nil), everyView...), ownParts[species]...)
				if slices.Contains(faceViews, view) {
					want = append(want, "eyes")
				}
				for _, part := range want {
					if !has[part] {
						t.Errorf("the %s view has no %s", view, part)
					}
				}
				for _, a := range []anim.Animation{c.Idle, c.Walk} {
					if !movesAPartOf(a, has) {
						t.Errorf("%s moves no part of the %s view", a.Name, view)
					}
				}
			}
		})
	}
}

// movesAPartOf reports whether any motion of a moves one of the parts in has
// (a motion naming no parts moves the whole character).
func movesAPartOf(a anim.Animation, has map[string]bool) bool {
	for _, m := range a.Motions {
		if len(m.Parts) == 0 {
			return true
		}
		for _, p := range m.Parts {
			if has[p] {
				return true
			}
		}
	}
	return false
}

func TestLoadCharacter_ACharacterWithNoRigFileIsAnErrorNamingTheFile(t *testing.T) {
	_, err := assets.LoadCharacter("unicorn")
	if err == nil {
		t.Fatal(`LoadCharacter("unicorn") returned no error`)
	}

	if !errors.Is(err, fs.ErrNotExist) {
		t.Errorf("error %v does not wrap fs.ErrNotExist", err)
	}
	if !strings.Contains(err.Error(), "data/rigs/unicorn.json") {
		t.Errorf("error %q does not name data/rigs/unicorn.json", err)
	}
}

func TestLoadCharacterImages_LoadsEveryFoxPart(t *testing.T) {
	fox, err := assets.LoadCharacter("fox")
	if err != nil {
		t.Fatal(err)
	}
	images, err := assets.LoadCharacterImages(fox)
	if err != nil {
		t.Fatal(err)
	}
	for _, view := range []string{anim.ViewDown, anim.ViewUp, anim.ViewSide} {
		for _, part := range fox.Layout.View(view).Parts {
			img := images[part.Image]
			if img == nil || img.Bounds().Empty() {
				t.Errorf("%s part %s has no usable image %q", view, part.Name, part.Image)
			}
		}
	}
}
