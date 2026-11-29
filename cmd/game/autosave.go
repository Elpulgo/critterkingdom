package main

import (
	"log"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// newSlotAutosaver returns the autosaver that writes the playthrough to key
// in store: critter unchanged, play's progress at the position where reports,
// and as its preset the name preset returns at the flush, "" while no preset
// is picked.
func newSlotAutosaver(store save.Store, key string, critter save.Critter, play *session.Session, where func() (string, geom.Vec), preset func() string) *save.Autosaver {
	return save.NewAutosaver(store, key, func() save.SaveGame {
		sg := save.Capture(critter, play, where)
		sg.Preset = preset()
		return sg
	})
}

// autosavingStack is the scene stack the game runs, flushing the autosaver
// once after every tick, so the save points of one tick become one write
// holding the game as it stands at the end of the tick. Everything else,
// drawing, Overlaid and the debug overlay, is the embedded stack's.
type autosavingStack struct {
	*engine.Stack
	// autosaver is the playthrough's; nil, on the title or when the
	// playthrough does not autosave, flushes nothing.
	autosaver *save.Autosaver
	// failing is true from a failed write until a write succeeds, so a
	// store that keeps failing is logged once rather than every tick.
	failing bool
}

// Update updates the stack and then flushes the autosaver, if there is one
// yet: the title's start sets it during the update. A failed write
// is logged and play goes on; the autosaver tries again on later ticks.
func (s *autosavingStack) Update(f engine.Frame) error {
	if err := s.Stack.Update(f); err != nil {
		return err
	}
	if s.autosaver == nil {
		return nil
	}
	if err := s.autosaver.Flush(); err != nil {
		if !s.failing {
			log.Printf("autosave: %v; trying again every tick", err)
		}
		s.failing = true
		return nil
	}
	s.failing = false
	return nil
}
