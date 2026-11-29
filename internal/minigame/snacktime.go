package minigame

import (
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
)

// Sounds plays the overlay's sound effects. *audio.Manager satisfies it.
type Sounds interface {
	// PlaySound plays the named sound effect once.
	PlaySound(name string)
}

// The sound effects Snack Time plays, by name in assets/audio/sfx.
const (
	// SoundWrongSnack plays on every wrong snack.
	SoundWrongSnack = "wrong_snack"
	// SoundBefriend and SoundHearts play together on the right snack.
	SoundBefriend = "befriend"
	SoundHearts   = "hearts"
)

// How long each reaction is shown, in seconds. Input is ignored meanwhile.
const (
	// giggleTime is how long the critter giggles at a wrong snack before the
	// player may pick again.
	giggleTime = 0.8
	// endTime is how long the hearts or the hop-off are shown before the
	// overlay closes.
	endTime = 1.5
	// timeSlack absorbs the rounding of adding up many short ticks, so a
	// reaction ends on the tick its time is reached.
	timeSlack = 1e-9
)

// Phase is what the Snack Time overlay is showing.
type Phase int

// The phases of a round of Snack Time.
const (
	// Choosing waits for the player to pick a snack.
	Choosing Phase = iota
	// Giggling shows the critter giggling at a wrong snack.
	Giggling
	// Hearts shows the hearts of a befriended critter.
	Hearts
	// HoppingOff shows the critter hopping off after the last wrong snack.
	HoppingOff
)

// SnackTime is the overlay for a round of Snack Time with one wild critter:
// three big snack icons, and the critter's reaction to each one offered.
//
// A tap on an icon offers that snack. Move left or right moves a highlight
// one icon at a time, starting on the middle icon, and paw offers the
// highlighted snack. Taps elsewhere and Menu do nothing, and so does all
// input while a reaction is showing. A wrong snack makes the critter giggle
// and the player picks again; the round ends when the right snack befriends
// it or the third wrong one makes it hop off, and the overlay closes once
// that reaction has been shown.
type SnackTime struct {
	species *critter.Species
	snacks  [snackChoices]inventory.Item
	rules   *critter.SnackTime
	sounds  Sounds
	onEnd   func(critter.Outcome)
	// nameFace draws the species name; nil draws no name.
	nameFace *text.GoTextFace

	phase Phase
	// elapsed is how long the current reaction has been shown, in seconds.
	elapsed float64
	done    bool

	highlight int
	// giggled is the icon the critter giggled at last.
	giggled int
	// lastMoveX is the sign of Move.X on the previous tick, so holding a
	// direction moves the highlight only once.
	lastMoveX float64
	// started is set by the first Update. A direction already held on that
	// tick was pressed before the overlay opened, so it does not move the
	// highlight.
	started bool
}

// A SnackTime is an overlay on the scene stack.
var _ engine.Overlay = (*SnackTime)(nil)

// NewSnackTime returns the overlay for a round of Snack Time with a critter
// of species sp, offering snacks, shown left to right. font is the game's
// font, for the species name; nil leaves the name out. sounds plays its
// sound effects; nil is silent. onEnd, when not nil, is called once with
// critter.Befriended or critter.HoppedOff on the tick the round ends, before
// its reaction is shown.
func NewSnackTime(font *text.GoTextFaceSource, sp *critter.Species, snacks [snackChoices]inventory.Item, sounds Sounds, onEnd func(critter.Outcome)) *SnackTime {
	s := &SnackTime{
		species:   sp,
		snacks:    snacks,
		rules:     critter.NewSnackTime(sp),
		sounds:    sounds,
		onEnd:     onEnd,
		phase:     Choosing,
		highlight: snackChoices / 2,
	}
	if font != nil {
		s.nameFace = engine.NewFace(font, nameSize, nameWeight)
	}
	return s
}

// Phase returns what the overlay is showing.
func (s *SnackTime) Phase() Phase {
	return s.phase
}

// TriesLeft returns how many wrong snacks the player may still offer before
// the critter hops off, as the tries pips show.
func (s *SnackTime) TriesLeft() int {
	return s.rules.TriesLeft()
}

// Done reports whether the round has ended and its reaction has been shown.
func (s *SnackTime) Done() bool {
	return s.done
}

// Update shows a reaction on for f.DT seconds, or, while the player is
// choosing, turns this tick's taps, moves and paw press into an offer.
func (s *SnackTime) Update(f engine.Frame) error {
	moveX := sign(f.Input.Move.X)
	pressedX := s.started && moveX != 0 && moveX != s.lastMoveX
	s.started = true
	s.lastMoveX = moveX

	if s.done {
		return nil
	}
	if s.phase != Choosing {
		s.react(f.DT)
		return nil
	}

	pick := -1
	if f.Input.Tap {
		l := LayoutSnackTime(f.ScreenW, f.ScreenH, f.Unit)
		for i, r := range l.Icons {
			if r.Contains(f.Input.TapAt) {
				pick = i
			}
		}
	}
	if pick < 0 && pressedX {
		s.highlight = min(max(s.highlight+int(moveX), 0), snackChoices-1)
	}
	if pick < 0 && f.Input.Paw {
		pick = s.highlight
	}
	if pick >= 0 {
		s.offer(pick)
	}
	return nil
}

// react counts dt seconds of the current reaction, and ends it once it has
// been shown long enough.
func (s *SnackTime) react(dt float64) {
	s.elapsed += dt
	length := endTime
	if s.phase == Giggling {
		length = giggleTime
	}
	if s.elapsed+timeSlack < length {
		return
	}
	if s.phase == Giggling {
		s.phase = Choosing
		return
	}
	s.done = true
}

// offer gives the critter the snack of icon i and starts its reaction.
func (s *SnackTime) offer(i int) {
	s.highlight = i
	s.elapsed = 0
	switch out := s.rules.Offer(s.snacks[i].ID); out {
	case critter.Giggled:
		s.phase = Giggling
		s.giggled = i
		s.play(SoundWrongSnack)
	case critter.Befriended:
		s.phase = Hearts
		s.play(SoundBefriend)
		s.play(SoundHearts)
		s.end(out)
	case critter.HoppedOff:
		s.phase = HoppingOff
		s.giggled = i
		s.play(SoundWrongSnack)
		s.end(out)
	}
}

func (s *SnackTime) end(out critter.Outcome) {
	if s.onEnd != nil {
		s.onEnd(out)
	}
}

func (s *SnackTime) play(name string) {
	if s.sounds != nil {
		s.sounds.PlaySound(name)
	}
}

func sign(x float64) float64 {
	switch {
	case x < 0:
		return -1
	case x > 0:
		return 1
	}
	return 0
}
