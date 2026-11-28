package save

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestSettings_AWrittenRecordReadsBackEqual(t *testing.T) {
	store := FileStore{Dir: t.TempDir()}
	written := Settings{Version: 1, Lang: "en", LastSlot: 2}

	if err := WriteSettings(store, written); err != nil {
		t.Fatalf("WriteSettings unexpected error: %v", err)
	}
	got, err := ReadSettings(store)

	if err != nil {
		t.Fatalf("ReadSettings unexpected error: %v", err)
	}
	if got != written {
		t.Errorf("ReadSettings = %+v, want %+v", got, written)
	}
}

func TestReadSettings_NoStoredSettingsGiveTheDefaultsWithoutError(t *testing.T) {
	got, err := ReadSettings(FileStore{Dir: t.TempDir()})

	if err != nil {
		t.Errorf("ReadSettings error = %v, want nil", err)
	}
	if got.Lang != "" || got.LastSlot != 0 {
		t.Errorf("ReadSettings = %+v, want no language and last slot 0", got)
	}
}

func TestReadSettings_UnreadableSettingsGiveTheDefaultsAndAnError(t *testing.T) {
	tests := []struct {
		name    string
		data    string
		wantErr error
	}{
		{"truncated JSON", `{"version":1,"lang":"en"`, ErrCorrupt},
		{"no version", `{"lang":"en","lastSlot":1}`, ErrCorrupt},
		{"last slot out of range", `{"version":1,"lang":"en","lastSlot":4}`, ErrCorrupt},
		{"newer version", `{"version":2,"lang":"en","lastSlot":1}`, ErrNewerVersion},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			if err := os.WriteFile(filepath.Join(dir, "settings.json"), []byte(tc.data), 0o644); err != nil {
				t.Fatalf("write settings: %v", err)
			}

			got, err := ReadSettings(FileStore{Dir: dir})

			if !errors.Is(err, tc.wantErr) {
				t.Errorf("ReadSettings error = %v, want errors.Is(_, %v)", err, tc.wantErr)
			}
			if got.Lang != "" || got.LastSlot != 0 {
				t.Errorf("ReadSettings = %+v, want no language and last slot 0", got)
			}
		})
	}
}
