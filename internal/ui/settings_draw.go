package ui

import (
	"github.com/hajimehoshi/ebiten/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
)

// DrawUI draws the settings screen. The backdrop, panel and button pictures
// are not drawn yet; until they are, the screen is invisible but works.
func (s *Settings) DrawUI(*ebiten.Image, engine.UI) {}
