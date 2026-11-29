package main

import (
	"log"

	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/settings"
)

// The three parts of the running game a setting changes, each behind the one
// switch it needs, so the settings can be applied without a window.
type (
	// muter is the game's sound: an *audio.Manager.
	muter interface{ SetMuted(muted bool) }
	// touchPadSwitch is the input layer: an *engine.Game.
	touchPadSwitch interface{ SetTouchPad(on bool) }
	// peacefulSwitch is the world: a *world.Scene.
	peacefulSwitch interface{ SetPeaceful(on bool) }
)

// liveSettings are the settings the game runs with now, and the parts of the
// game they are applied to. Its embedded Settings are the live values:
// ReadAloud is there for speech (issue #44) to read; nothing reads it yet.
type liveSettings struct {
	settings.Settings

	// stored is what the store holds. It differs from the live values only
	// in a setting a start flag overrode and the player has not changed
	// since.
	stored settings.Settings
	// store keeps the settings across runs; nil when the device has no
	// usable store, and then the settings last for this run only.
	store save.Store

	sound muter
	pad   touchPadSwitch
	scene peacefulSwitch
}

// startSettings returns the settings to start the game with: those loaded
// from store, with the start flags in opts laid over them for this run. It
// also returns the loaded settings, which the flags leave untouched. A nil
// store, or one with nothing stored, gives the defaults; stored data that
// cannot be read gives the defaults and the error, for the caller to log.
func startSettings(store save.Store, opts options) (live, stored settings.Settings, err error) {
	stored = settings.Defaults()
	if store != nil {
		stored, err = settings.Load(store)
	}
	live = stored
	if opts.touchPad != nil {
		live.Controls = settings.ControlsTap
		if *opts.touchPad {
			live.Controls = settings.ControlsPad
		}
	}
	if opts.peaceful != nil {
		live.Peaceful = *opts.peaceful
	}
	return live, stored, err
}

// attach gives l the parts of the game to change and applies the live
// settings to them, as the game starts.
func (l *liveSettings) attach(sound muter, pad touchPadSwitch, scene peacefulSwitch) {
	l.sound, l.pad, l.scene = sound, pad, scene
	l.apply(l.Settings)
}

// apply makes the game follow s at once: the sound, the touch pad and
// Peaceful mode. Read-aloud changes nothing until speech lands.
func (l *liveSettings) apply(s settings.Settings) {
	l.Settings = s
	l.sound.SetMuted(!s.Sound)
	l.pad.SetTouchPad(s.Controls == settings.ControlsPad)
	l.scene.SetPeaceful(s.Peaceful)
}

// change is the settings screen's sink: it applies next to the game at once
// and stores it, so a reload starts with the same choices. Only the settings
// next changes are written over the stored ones, so a value a start flag
// gave this run is stored only once the player changes that setting. Without
// a store nothing is written; a failed write is logged and the game goes on
// with next.
func (l *liveSettings) change(next settings.Settings) {
	prev := l.Settings
	if next.Sound != prev.Sound {
		l.stored.Sound = next.Sound
	}
	if next.ReadAloud != prev.ReadAloud {
		l.stored.ReadAloud = next.ReadAloud
	}
	if next.Controls != prev.Controls {
		l.stored.Controls = next.Controls
	}
	if next.Peaceful != prev.Peaceful {
		l.stored.Peaceful = next.Peaceful
	}
	l.apply(next)
	if l.store == nil {
		return
	}
	if err := settings.Store(l.store, l.stored); err != nil {
		log.Printf("settings: %v; the change lasts for this run only", err)
	}
}
