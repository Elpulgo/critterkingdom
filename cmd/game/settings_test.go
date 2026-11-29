package main

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/audio"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/settings"
)

// soundDevice stands in for the sound device (a process boundary) under a
// real audio.Manager: it records the sound effects that reach it and the
// volume of the looping track.
type soundDevice struct {
	musicVolume float64
	sounds      []string
}

func (d *soundDevice) Ready() bool { return true }
func (d *soundDevice) PlayMusic(_ string, volume float64) error {
	d.musicVolume = volume
	return nil
}
func (d *soundDevice) StopMusic()                    {}
func (d *soundDevice) SetMusicVolume(volume float64) { d.musicVolume = volume }
func (d *soundDevice) PlaySound(name string, _ float64) error {
	d.sounds = append(d.sounds, name)
	return nil
}

// switches records the last value given to the touch pad and Peaceful
// switches. It stands in for engine.Game and world.Scene, which need a window
// and map assets and show neither switch from outside; their switches are
// tested in their own packages.
type switches struct {
	pad, peaceful bool
}

func (s *switches) SetTouchPad(on bool) { s.pad = on }
func (s *switches) SetPeaceful(on bool) { s.peaceful = on }

// startGame starts the settings as main does, over a fresh FileStore on dir
// and a fresh sound manager and switches.
func startGame(t *testing.T, dir string, opts options) (*liveSettings, *audio.Manager, *soundDevice, *switches) {
	t.Helper()
	store := save.FileStore{Dir: dir}
	s, stored, err := startSettings(store, opts)
	if err != nil {
		t.Fatalf("startSettings: %v", err)
	}
	device := &soundDevice{}
	sound := audio.NewManager(device)
	sound.SetMusic("village")
	sw := &switches{}
	live := &liveSettings{Settings: s, stored: stored, store: store}
	live.attach(sound, sw, sw)
	return live, sound, device, sw
}

func TestSettings_SoundOffPadOnAndPeacefulOnChangeTheGameAtOnceAndComeBackAfterAReload(t *testing.T) {
	dir := t.TempDir()
	live, _, device, sw := startGame(t, dir, options{})

	next := live.Settings
	next.Sound = false
	next.Controls = settings.ControlsPad
	next.Peaceful = true
	live.change(next)

	if device.musicVolume != 0 {
		t.Errorf("music volume after sound off = %v; want 0", device.musicVolume)
	}
	if !sw.pad || !sw.peaceful {
		t.Errorf("after the change pad = %v, peaceful = %v; want both on", sw.pad, sw.peaceful)
	}

	// A second start over the same directory loads and applies the choices.
	_, sound, device, sw := startGame(t, dir, options{})
	sound.PlaySound("pop")
	if !sound.Muted() || device.musicVolume != 0 || len(device.sounds) != 0 {
		t.Errorf("after the reload muted = %v, music volume = %v, effects heard = %v; want muted, 0, none",
			sound.Muted(), device.musicVolume, device.sounds)
	}
	if !sw.pad || !sw.peaceful {
		t.Errorf("after the reload pad = %v, peaceful = %v; want both on", sw.pad, sw.peaceful)
	}
}

func TestSettings_APeacefulStartFlagOverridesStoredPeacefulOffForTheRunWithoutStoringIt(t *testing.T) {
	dir := t.TempDir()
	if err := settings.Store(save.FileStore{Dir: dir}, settings.Defaults()); err != nil {
		t.Fatalf("Store: %v", err)
	}
	on := true
	live, _, _, sw := startGame(t, dir, options{peaceful: &on})

	if !live.Peaceful || !sw.peaceful {
		t.Errorf("with -peaceful the run has Peaceful = %v, scene peaceful = %v; want both on", live.Peaceful, sw.peaceful)
	}

	// Changing another setting stores that one but not the flag's Peaceful.
	next := live.Settings
	next.Sound = false
	live.change(next)
	stored, err := settings.Load(save.FileStore{Dir: dir})
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if stored.Peaceful || stored.Sound {
		t.Errorf("stored Peaceful = %v, Sound = %v; want Peaceful still off and Sound off", stored.Peaceful, stored.Sound)
	}
}
