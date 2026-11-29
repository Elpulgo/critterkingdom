package settings

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/save"
)

// writeStored puts raw settings data where a FileStore over dir keeps them,
// as an older game or a damaged disk would have left them.
func writeStored(t *testing.T, dir, data string) {
	t.Helper()
	if err := os.WriteFile(filepath.Join(dir, StoreKey+".json"), []byte(data), 0o644); err != nil {
		t.Fatalf("write stored settings: %v", err)
	}
}

func TestSettings_ChangedSettingsSurviveAReload(t *testing.T) {
	dir := t.TempDir()
	changed := Settings{Sound: false, ReadAloud: false, Controls: ControlsPad, Peaceful: true}

	if err := Store(save.FileStore{Dir: dir}, changed); err != nil {
		t.Fatalf("Store(%+v) unexpected error: %v", changed, err)
	}
	got, err := Load(save.FileStore{Dir: dir})
	if err != nil {
		t.Fatalf("Load after reload unexpected error: %v", err)
	}

	if got != changed {
		t.Errorf("Load after reload = %+v, want %+v", got, changed)
	}
}

func TestSettings_AFileFromBeforeASettingExistedKeepsThatSettingsDefault(t *testing.T) {
	dir := t.TempDir()
	// Written by a game that only knew about Peaceful mode and controls.
	writeStored(t, dir, `{"controls":"pad","peaceful":true}`)

	got, err := Load(save.FileStore{Dir: dir})
	if err != nil {
		t.Fatalf("Load unexpected error: %v", err)
	}

	want := Settings{Sound: true, ReadAloud: true, Controls: ControlsPad, Peaceful: true}
	if got != want {
		t.Errorf("Load = %+v, want %+v (sound and read-aloud stay on)", got, want)
	}
}

func TestSettings_MissingOrUnreadableSettingsFallBackToDefaults(t *testing.T) {
	defaults := Settings{Sound: true, ReadAloud: true, Controls: ControlsTap, Peaceful: false}
	tests := []struct {
		name        string
		stored      string // "" leaves no settings file
		wantCorrupt bool
	}{
		{name: "nothing stored yet gives defaults without an error", stored: ""},
		{name: "data that is not JSON gives defaults and an error", stored: "sound=off\x00", wantCorrupt: true},
		{name: "a field of the wrong type gives defaults and an error", stored: `{"sound":false,"peaceful":"yes"}`, wantCorrupt: true},
		{name: "unknown controls give defaults and an error", stored: `{"sound":false,"controls":"joystick"}`, wantCorrupt: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			dir := t.TempDir()
			if tt.stored != "" {
				writeStored(t, dir, tt.stored)
			}

			got, err := Load(save.FileStore{Dir: dir})

			if got != defaults {
				t.Errorf("Load = %+v, want defaults %+v", got, defaults)
			}
			if tt.wantCorrupt && !errors.Is(err, ErrCorrupt) {
				t.Errorf("Load error = %v, want errors.Is(_, ErrCorrupt)", err)
			}
			if !tt.wantCorrupt && err != nil {
				t.Errorf("Load error = %v, want nil", err)
			}
		})
	}
}
