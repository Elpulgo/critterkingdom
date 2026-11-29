package save

import (
	"encoding/json"
	"errors"
	"fmt"
)

// SettingsKey is the store key the device's settings are kept under.
const SettingsKey = "settings"

// SettingsVersion is the settings format version written by WriteSettings.
const SettingsVersion = 1

// Settings are choices that belong to the device rather than to one slot.
type Settings struct {
	Version int `json:"version"`
	// Lang is the chosen language code, or "" when none has been chosen.
	Lang string `json:"lang"`
	// LastSlot is the slot played last, 1 to SlotCount, or 0 for none.
	LastSlot int `json:"lastSlot"`
}

// DefaultSettings returns the settings used when none are stored: no
// language chosen and no slot played.
func DefaultSettings() Settings {
	return Settings{Version: SettingsVersion}
}

// ReadSettings loads the settings from s. With nothing stored under
// SettingsKey it returns DefaultSettings and no error. When the stored
// settings cannot be read (the store fails, the data is corrupt or holds a
// last slot out of range, or it was written by a newer game) it returns
// DefaultSettings together with an error the caller can log; the error wraps
// ErrCorrupt or ErrNewerVersion where those apply. ReadSettings never writes.
func ReadSettings(s Store) (Settings, error) {
	data, err := s.Load(SettingsKey)
	if errors.Is(err, ErrNotFound) {
		return DefaultSettings(), nil
	}
	if err != nil {
		return DefaultSettings(), fmt.Errorf("read settings: %w", err)
	}
	st, err := decodeSettings(data)
	if err != nil {
		return DefaultSettings(), fmt.Errorf("read settings: %w", err)
	}
	return st, nil
}

// WriteSettings saves st under SettingsKey in s with Version set to
// SettingsVersion. It returns an error wrapping ErrInvalidSlot when LastSlot
// is not 0 or a slot number.
func WriteSettings(s Store, st Settings) error {
	if st.LastSlot < 0 || st.LastSlot > SlotCount {
		return fmt.Errorf("write settings: last slot %d not in 0..%d: %w", st.LastSlot, SlotCount, ErrInvalidSlot)
	}
	st.Version = SettingsVersion
	data, err := json.Marshal(st)
	if err != nil {
		return fmt.Errorf("write settings: encode: %w", err)
	}
	if err := s.Save(SettingsKey, data); err != nil {
		return fmt.Errorf("write settings: %w", err)
	}
	return nil
}

func decodeSettings(data []byte) (Settings, error) {
	var raw struct {
		Version  *int   `json:"version"`
		Lang     string `json:"lang"`
		LastSlot int    `json:"lastSlot"`
	}
	if err := json.Unmarshal(data, &raw); err != nil {
		return Settings{}, fmt.Errorf("unmarshal settings: %w (%w)", ErrCorrupt, err)
	}
	if raw.Version == nil || *raw.Version < 1 {
		return Settings{}, fmt.Errorf("missing or invalid settings version: %w", ErrCorrupt)
	}
	if *raw.Version > SettingsVersion {
		return Settings{}, fmt.Errorf("settings version %d > current %d: %w", *raw.Version, SettingsVersion, ErrNewerVersion)
	}
	if raw.LastSlot < 0 || raw.LastSlot > SlotCount {
		return Settings{}, fmt.Errorf("last slot %d not in 0..%d: %w", raw.LastSlot, SlotCount, ErrCorrupt)
	}
	return Settings{Version: *raw.Version, Lang: raw.Lang, LastSlot: raw.LastSlot}, nil
}
