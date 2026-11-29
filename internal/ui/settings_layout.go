package ui

import "github.com/Elpulgo/critterkingdom/internal/geom"

// The settings buttons, in the order they are laid out and highlighted:
// left to right, then top to bottom when they wrap onto two rows.
const (
	SettingSound = iota
	SettingReadAloud
	SettingControls
	SettingPeaceful
	// settingCount is the number of setting buttons.
	settingCount
)

// Settings screen sizes, in CSS pixels. They are multiplied by the unit
// (screen pixels per CSS pixel) so the buttons have the same physical size on
// every screen.
const (
	// settingButtonSize is the side of a square setting button, big enough
	// for a picture a child understands without reading.
	settingButtonSize = 96
	// settingGap is the space between two setting buttons, and between the
	// close button's row and the setting buttons.
	settingGap = 16
	// settingPadding is the gap inside the panel around its contents.
	settingPadding = 24
	// settingMargin is the least gap between the panel and the screen edges.
	settingMargin = 12
	// closeSize is the side of the square close button; 64 CSS pixels is the
	// smallest touch target small fingers hit reliably.
	closeSize = 64
)

// SettingsLayout is where the parts of the settings screen go, in screen
// pixels.
type SettingsLayout struct {
	// Panel is the card the buttons sit on, centred on the screen. A tap
	// outside it closes the screen.
	Panel geom.Rect
	// Buttons are the setting buttons, indexed by SettingSound,
	// SettingReadAloud, SettingControls and SettingPeaceful.
	Buttons [settingCount]geom.Rect
	// Close is the close button in the panel's top-right corner.
	Close geom.Rect
}

// LayoutSettings places the settings screen on a screen screenW by screenH
// screen pixels, with unit screen pixels per CSS pixel. The four setting
// buttons sit in one row when the screen is wide enough for it, and in two
// rows of two otherwise, as on a phone held upright.
func LayoutSettings(screenW, screenH, unit float64) SettingsLayout {
	u := unit
	if u <= 0 {
		u = 1
	}
	cols := settingCount
	if rowWidth(cols)+2*settingMargin > screenW/u {
		cols = 2
	}
	rows := (settingCount + cols - 1) / cols

	w := rowWidth(cols) * u
	h := (2*settingPadding + closeSize + settingGap +
		float64(rows)*settingButtonSize + float64(rows-1)*settingGap) * u
	panel := geom.Rect{Min: geom.Vec{X: (screenW - w) / 2, Y: (screenH - h) / 2}}
	panel.Max = geom.Vec{X: panel.Min.X + w, Y: panel.Min.Y + h}

	inner := panel.Inset(settingPadding * u)
	l := SettingsLayout{Panel: panel}
	l.Close = geom.Rect{
		Min: geom.Vec{X: inner.Max.X - closeSize*u, Y: inner.Min.Y},
		Max: geom.Vec{X: inner.Max.X, Y: inner.Min.Y + closeSize*u},
	}
	top := l.Close.Max.Y + settingGap*u
	step := (settingButtonSize + settingGap) * u
	for i := range l.Buttons {
		x := inner.Min.X + float64(i%cols)*step
		y := top + float64(i/cols)*step
		l.Buttons[i] = geom.Rect{
			Min: geom.Vec{X: x, Y: y},
			Max: geom.Vec{X: x + settingButtonSize*u, Y: y + settingButtonSize*u},
		}
	}
	return l
}

// rowWidth is the panel's width, in CSS pixels, with cols setting buttons
// side by side.
func rowWidth(cols int) float64 {
	return 2*settingPadding + float64(cols)*settingButtonSize + float64(cols-1)*settingGap
}
