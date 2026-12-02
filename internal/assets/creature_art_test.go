package assets_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
	"github.com/Elpulgo/critterkingdom/internal/assets"
)

func TestWorldArtCoversCreaturesAndInterface(t *testing.T) {
	art, err := assets.LoadWorldArt()
	if err != nil {
		t.Fatal(err)
	}
	species, err := assets.LoadCritters()
	if err != nil {
		t.Fatal(err)
	}
	enemies, err := assets.LoadEnemies()
	if err != nil {
		t.Fatal(err)
	}
	sprites := []string{"enemies/grumbling_grub"}
	for _, sp := range species {
		sprites = append(sprites, sp.Sprite)
	}
	for _, enemy := range enemies {
		sprites = append(sprites, enemy.Sprite)
	}
	for _, sprite := range sprites {
		c, ok := art.Creatures[sprite]
		if !ok {
			t.Errorf("missing creature %q", sprite)
			continue
		}
		for _, view := range []string{anim.ViewDown, anim.ViewUp, anim.ViewSide} {
			for _, part := range c.Layout.View(view).Parts {
				if art.CreatureParts[sprite][part.Image] == nil {
					t.Errorf("%s: missing %s", sprite, part.Image)
				}
			}
		}
	}
	items, err := assets.LoadItems()
	if err != nil {
		t.Fatal(err)
	}
	images, err := assets.LoadUIImages(items)
	if err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{"panel", "button", "button_pressed", "checkmark", "paw_button", "joystick_ring", "joystick_knob", "arrow_next", "star_full", "star_empty", "icons/berry_64", "icons/hat_64", "icons/star_64", "icons/stick_64", "icons/speech_32"} {
		if images[key] == nil || images[key].Bounds().Empty() {
			t.Errorf("missing UI image %q", key)
		}
	}
}
