// Package title is the title scene: Continue, the three save slots, the new
// critter steps (species, colour, name) and the language flags.
//
// Model holds the title's rules with no Ebitengine imports: which screen is
// up, what each button does and what gets saved. The scene only hit-tests
// taps and draws what the model says.
package title

import (
	"errors"
	"fmt"
	"slices"

	"github.com/Elpulgo/critterkingdom/internal/avatar"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/save"
)

// Screen is one page of the title.
type Screen int

const (
	// Home shows the huge Continue button, the three slots and the flags.
	// The title opens on it when a slot can be continued.
	Home Screen = iota
	// Slots shows the three slots and the flags without Continue. The title
	// opens on it when no slot can be continued.
	Slots
	// Species asks which species the new critter is.
	Species
	// Colour asks for the new critter's coat.
	Colour
	// Name asks for the new critter's name: a preset or a typed one.
	Name
)

// Result is the game to start: a slot and the critter played in it.
type Result struct {
	// Slot is the slot number, 1 to save.SlotCount.
	Slot    int
	Critter save.Critter
}

// Model is the title's state. Actions that do not fit the current screen,
// or pick something that is not offered, change nothing. Once a result is
// yielded every further action changes nothing.
//
// The model writes to its store only when a game starts: the new critter to
// its slot, and the slot to the settings' LastSlot. SetLanguage writes the
// settings at once. A slot that cannot be read is never written.
type Model struct {
	store    save.Store
	settings save.Settings
	slots    [save.SlotCount]save.Slot
	// cont is the slot Continue starts, or 0 when Continue is not offered.
	cont   int
	start  Screen
	screen Screen

	// The new critter's choices so far; slot is 0 until an empty slot is
	// picked, species and coat are "" until chosen.
	slot    int
	species string
	coat    string

	result *Result
}

// New reads the slots and settings from store and returns the title on its
// first screen. Settings that cannot be read are replaced by the defaults
// and the error is returned for logging; the model is usable either way.
func New(store save.Store) (*Model, error) {
	st, err := save.ReadSettings(store)
	m := &Model{
		store:    store,
		settings: st,
		slots:    save.ReadSlots(store),
	}
	m.cont = m.continueSlot()
	m.start = Slots
	if m.cont != 0 {
		m.start = Home
	}
	m.screen = m.start
	return m, err
}

// continueSlot picks the slot Continue starts: the last played slot when it
// is filled, else the first filled slot, else 0 for none.
func (m *Model) continueSlot() int {
	if n := m.settings.LastSlot; n >= 1 && n <= save.SlotCount && m.slots[n-1].State == save.SlotFilled {
		return n
	}
	for _, s := range m.slots {
		if s.State == save.SlotFilled {
			return s.Number
		}
	}
	return 0
}

// Screen returns the screen that is up.
func (m *Model) Screen() Screen { return m.screen }

// Slots returns what each slot held when the title opened, in slot order.
func (m *Model) Slots() [save.SlotCount]save.Slot { return m.slots }

// ContinueSlot returns the slot the Continue button starts, and false when
// no slot is filled and Continue is not offered.
func (m *Model) ContinueSlot() (save.Slot, bool) {
	if m.cont == 0 {
		return save.Slot{}, false
	}
	return m.slots[m.cont-1], true
}

// Language returns the language held in the settings, "" when none is
// chosen yet.
func (m *Model) Language() i18n.Lang { return i18n.Lang(m.settings.Lang) }

// NewSlot returns the slot the new critter is being made for, or 0.
func (m *Model) NewSlot() int { return m.slot }

// ChosenSpecies returns the new critter's species, "" until one is picked.
func (m *Model) ChosenSpecies() string { return m.species }

// ChosenCoat returns the new critter's coat id, "" until one is picked.
func (m *Model) ChosenCoat() string { return m.coat }

// Result returns the game to start, and false while the title is still up.
func (m *Model) Result() (Result, bool) {
	if m.result == nil {
		return Result{}, false
	}
	return *m.result, true
}

// Continue starts the slot ContinueSlot names, on Home only. It remembers
// that slot as the last played. The game starts even when that write fails;
// the error is returned for logging.
func (m *Model) Continue() error {
	if m.done() || m.screen != Home || m.cont == 0 {
		return nil
	}
	return m.play(m.cont, m.slots[m.cont-1].Critter)
}

// PickSlot picks slot n on Home or Slots. A filled slot starts at once with
// its saved critter and is remembered as the last played; an empty slot
// moves on to Species to make a new critter. An unreadable slot, or a
// number that is not a slot, cannot be picked.
func (m *Model) PickSlot(n int) error {
	if m.done() || (m.screen != Home && m.screen != Slots) || n < 1 || n > save.SlotCount {
		return nil
	}
	switch s := m.slots[n-1]; s.State {
	case save.SlotFilled:
		return m.play(n, s.Critter)
	case save.SlotEmpty:
		m.slot = n
		m.screen = Species
	}
	return nil
}

// PickSpecies picks the new critter's species, one of avatar.Species(), and
// moves on to Colour. A coat picked earlier is kept when the new species
// offers it too.
func (m *Model) PickSpecies(id string) error {
	if m.done() || m.screen != Species || !slices.Contains(avatar.Species(), id) {
		return nil
	}
	if m.coat != "" && !hasCoat(id, m.coat) {
		m.coat = ""
	}
	m.species = id
	m.screen = Colour
	return nil
}

// PickColour picks the new critter's coat, one of avatar.Coats for the
// chosen species, and moves on to Name.
func (m *Model) PickColour(id string) error {
	if m.done() || m.screen != Colour || !hasCoat(m.species, id) {
		return nil
	}
	m.coat = id
	m.screen = Name
	return nil
}

// PickName confirms one of avatar.PresetNames() as the new critter's name;
// see confirm for what happens next.
func (m *Model) PickName(name string) error {
	if m.done() || m.screen != Name || !slices.Contains(avatar.PresetNames(), name) {
		return nil
	}
	return m.confirm(name)
}

// TypeName confirms a typed name, cleaned by avatar.CleanName, as the new
// critter's name; see confirm for what happens next.
func (m *Model) TypeName(text string) error {
	if m.done() || m.screen != Name {
		return nil
	}
	return m.confirm(avatar.CleanName(text))
}

// confirm writes the new critter to its slot and the slot to the settings'
// LastSlot, then yields the result. The game starts even when the store
// fails to save; the errors are returned for logging.
func (m *Model) confirm(name string) error {
	c := save.Critter{Name: name, Species: m.species, Colour: m.coat}
	key, err := save.SlotKey(m.slot)
	if err == nil {
		err = save.Write(m.store, key, save.SaveGame{Critter: c})
	}
	return errors.Join(err, m.play(m.slot, c))
}

// Back steps one screen towards Home: Name to Colour, Colour to Species and
// Species to the screen the title opened on. The choices made so far are
// kept. On Home or Slots it does nothing.
func (m *Model) Back() error {
	if m.done() {
		return nil
	}
	switch m.screen {
	case Name:
		m.screen = Colour
	case Colour:
		m.screen = Species
	case Species:
		m.screen = m.start
	}
	return nil
}

// SetLanguage stores lang in the settings at once, on any screen. The
// returned error is for logging; the title goes on either way.
func (m *Model) SetLanguage(lang i18n.Lang) error {
	if m.done() {
		return nil
	}
	m.settings.Lang = string(lang)
	if err := save.WriteSettings(m.store, m.settings); err != nil {
		return fmt.Errorf("title: store language: %w", err)
	}
	return nil
}

// play remembers slot n as the last played and yields the result, even when
// the settings cannot be written.
func (m *Model) play(n int, c save.Critter) error {
	m.result = &Result{Slot: n, Critter: c}
	m.settings.LastSlot = n
	if err := save.WriteSettings(m.store, m.settings); err != nil {
		return fmt.Errorf("title: store last slot: %w", err)
	}
	return nil
}

func (m *Model) done() bool { return m.result != nil }

func hasCoat(speciesID, coatID string) bool {
	return slices.ContainsFunc(avatar.Coats(speciesID), func(c avatar.Swatch) bool { return c.ID == coatID })
}
