// Package settings holds the player's device settings (sound, read-aloud,
// controls and Peaceful mode) and keeps them in a save.Store under their own
// key, apart from the save slots. It has no Ebitengine imports, so it is
// tested without a window and shared by cmd/game and internal/ui.
package settings

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/Elpulgo/critterkingdom/internal/save"
)

// StoreKey is the key the settings are kept under in a save.Store. It
// follows the store's key rule (a-z, 0-9, '-', '_') and differs from every
// save slot key and from save.SettingsKey, where the title keeps the
// language and the slot played last.
const StoreKey = "preferences"

// ErrCorrupt reports stored settings that could not be decoded.
var ErrCorrupt = errors.New("settings: corrupt settings data")

// Controls is how the critter is steered on a touch screen.
type Controls string

const (
	// ControlsTap walks the critter to where a finger points.
	ControlsTap Controls = "tap"
	// ControlsPad steers the critter with the floating touch pad on the left
	// half of the screen.
	ControlsPad Controls = "pad"
)

// Settings are the player's choices for this device, shared by all save
// slots.
type Settings struct {
	// Sound plays music and sound effects when true.
	Sound bool `json:"sound"`
	// ReadAloud asks for text to be spoken. Nothing reads it yet: speech
	// arrives with issue #44.
	ReadAloud bool `json:"readAloud"`
	// Controls picks tap-to-walk or the touch pad.
	Controls Controls `json:"controls"`
	// Peaceful puts every enemy to sleep when true.
	Peaceful bool `json:"peaceful"`
}

// Defaults returns the settings a new device starts with: sound on,
// read-aloud on, tap-to-walk controls and Peaceful mode off.
func Defaults() Settings {
	return Settings{
		Sound:     true,
		ReadAloud: true,
		Controls:  ControlsTap,
		Peaceful:  false,
	}
}

// Load reads the settings from store. Nothing stored yet gives Defaults and a
// nil error. A field missing from the stored data keeps its default, so data
// written before a setting existed never turns that setting off. Data that
// cannot be decoded gives Defaults and an error wrapping ErrCorrupt; any
// other store failure gives Defaults and that error. Load never writes.
func Load(store save.Store) (Settings, error) {
	data, err := store.Load(StoreKey)
	if errors.Is(err, save.ErrNotFound) {
		return Defaults(), nil
	}
	if err != nil {
		return Defaults(), fmt.Errorf("load settings: %w", err)
	}
	s := Defaults()
	if err := json.Unmarshal(data, &s); err != nil {
		return Defaults(), fmt.Errorf("load settings: %w (%w)", ErrCorrupt, err)
	}
	if s.Controls != ControlsTap && s.Controls != ControlsPad {
		return Defaults(), fmt.Errorf("load settings: unknown controls %q: %w", s.Controls, ErrCorrupt)
	}
	return s, nil
}

// Store writes s to store under StoreKey, replacing what was there.
func Store(store save.Store, s Settings) error {
	data, err := json.Marshal(s)
	if err != nil {
		return fmt.Errorf("encode settings: %w", err)
	}
	if err := store.Save(StoreKey, data); err != nil {
		return fmt.Errorf("store settings: %w", err)
	}
	return nil
}
