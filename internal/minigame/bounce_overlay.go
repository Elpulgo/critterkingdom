package minigame

import (
	"math/rand/v2"

	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
)

// How long each part of showing the sequence lasts, in seconds. They are
// slow enough for a five-year-old to follow.
const (
	// bounceLeadIn is the pause before the first flower bounces.
	bounceLeadIn = 0.5
	// bounceStepTime is how long each flower of the sequence bounces.
	bounceStepTime = 0.6
	// bouncePause is the pause between two flowers of the sequence.
	bouncePause = 0.25
	// bounceShowTime is how long showing the whole sequence takes.
	bounceShowTime = bounceLeadIn + BounceSteps*bounceStepTime + (BounceSteps-1)*bouncePause
	// bounceHopTime is how long a flower pressed right bounces.
	bounceHopTime = 0.4
)

// BounceNotes are the sound effects of the flowers, by flower, by name in
// assets/audio/sfx: a flower's note plays each time it starts bouncing while
// the sequence is shown, and when it is pressed right.
var BounceNotes = [BounceFlowers]string{"bounce_low", "bounce_mid", "bounce_high"}

// BouncePhase is what the Follow the Bounce overlay is showing.
type BouncePhase int

// The phases of a round of Follow the Bounce.
const (
	// BounceShowing bounces the flowers of the sequence one at a time, in
	// order. Input other than Menu is ignored.
	BounceShowing BouncePhase = iota
	// BounceRepeating waits for the player to press the flowers in order.
	BounceRepeating
	// BounceOops shows the wrong flower wobbling, before the sequence is
	// shown again. Input other than Menu is ignored.
	BounceOops
	// BounceCheering shows the cheer of a won round. All input is ignored.
	BounceCheering
)

// FollowTheBounce is the overlay for a round of Follow the Bounce with a
// befriended critter: three flowers bounce in a three-step order, and the
// player presses them in the same order.
//
// A tap on a flower presses it. Move left or right moves a highlight one
// flower at a time, starting on the middle flower, and paw presses the
// highlighted flower. Taps elsewhere do nothing, and so does all input but
// Menu while the sequence is shown or a mistake is shown. A wrong flower
// costs nothing: it wobbles, and the same sequence is shown again, as many
// times as it takes. Menu closes the overlay without a win at any time but
// the cheer; the third right flower wins, and the overlay closes once the
// cheer has been shown.
type FollowTheBounce struct {
	species *critter.Species
	rules   *Bounce
	sounds  Sounds
	onWin   func()
	// nameFace draws the species name; nil draws no name.
	nameFace *text.GoTextFace

	phase BouncePhase
	// elapsed is how long the current phase has been shown, in seconds.
	elapsed float64
	done    bool

	highlight int
	// wrong is the flower pressed last by mistake.
	wrong int
	// hopped is the flower pressed right last, while it bounces, and -1
	// otherwise; hopTime is how long it has bounced, in seconds.
	hopped  int
	hopTime float64
	// sounded is the step of the sequence whose note played last while the
	// sequence is shown, and -1 before the first; it is reset each time the
	// sequence is shown again.
	sounded int
	// lastMoveX is the sign of Move.X on the previous tick, so holding a
	// direction moves the highlight only once. It is kept while the sequence
	// is shown too, so a direction already held when the overlay opened, or
	// pressed during the showing, does not move the highlight afterwards.
	lastMoveX float64
}

// A FollowTheBounce is an overlay on the scene stack.
var _ engine.Overlay = (*FollowTheBounce)(nil)

// NewFollowTheBounce returns the overlay for a round of Follow the Bounce
// with a critter of species sp, with a sequence drawn from rng. font is the
// game's font, for the species name; nil leaves the name out. sounds plays
// its sound effects; nil is silent. onWin, when not nil, is called once on
// the tick the round is won, before the cheer is shown.
func NewFollowTheBounce(font *text.GoTextFaceSource, sp *critter.Species, rng *rand.Rand, sounds Sounds, onWin func()) *FollowTheBounce {
	b := &FollowTheBounce{
		species:   sp,
		rules:     NewBounce(rng),
		sounds:    sounds,
		onWin:     onWin,
		phase:     BounceShowing,
		highlight: BounceFlowers / 2,
		hopped:    -1,
		sounded:   -1,
	}
	if font != nil {
		b.nameFace = engine.NewFace(font, nameSize, nameWeight)
	}
	return b
}

// Phase returns what the overlay is showing.
func (b *FollowTheBounce) Phase() BouncePhase {
	return b.phase
}

// Sequence returns the flowers to press, in order.
func (b *FollowTheBounce) Sequence() [BounceSteps]int {
	return b.rules.Sequence()
}

// ShownFlower returns the flower bouncing while the sequence is shown, or -1
// in the pauses between flowers and in the other phases.
func (b *FollowTheBounce) ShownFlower() int {
	flower, _ := b.shown()
	return flower
}

// shown returns the flower bouncing while the sequence is shown and how far
// through its bounce it is, from 0 to 1, or -1 in the pauses between flowers
// and in the other phases.
func (b *FollowTheBounce) shown() (flower int, p float64) {
	step, p := b.shownStep()
	if step < 0 {
		return -1, 0
	}
	return b.rules.Sequence()[step], p
}

// shownStep returns the step of the sequence whose flower is bouncing while
// the sequence is shown and how far through its bounce it is, from 0 to 1,
// or -1 in the pauses between flowers and in the other phases.
func (b *FollowTheBounce) shownStep() (step int, p float64) {
	if b.done || b.phase != BounceShowing {
		return -1, 0
	}
	t := b.elapsed + timeSlack - bounceLeadIn
	if t < 0 {
		return -1, 0
	}
	step = int(t / (bounceStepTime + bouncePause))
	in := t - float64(step)*(bounceStepTime+bouncePause)
	if step >= BounceSteps || in >= bounceStepTime {
		return -1, 0
	}
	return step, in / bounceStepTime
}

// Done reports whether the overlay has closed, after the cheer or on Menu.
func (b *FollowTheBounce) Done() bool {
	return b.done
}

// Update runs the current phase on for f.DT seconds, and turns this tick's
// Menu, taps, moves and paw press into leaving or pressing a flower.
func (b *FollowTheBounce) Update(f engine.Frame) error {
	moveX := sign(f.Input.Move.X)
	pressedX := moveX != 0 && moveX != b.lastMoveX
	b.lastMoveX = moveX

	if b.done {
		return nil
	}
	b.runHop(f.DT)
	if f.Input.Menu && b.phase != BounceCheering {
		b.done = true
		return nil
	}
	if b.phase != BounceRepeating {
		b.run(f.DT)
		b.soundShown()
		return nil
	}

	pick := -1
	if f.Input.Tap {
		l := LayoutBounce(f.ScreenW, f.ScreenH, f.Unit)
		for i, r := range l.Flowers {
			if r.Contains(f.Input.TapAt) {
				pick = i
			}
		}
	}
	if pick < 0 && pressedX {
		b.highlight = min(max(b.highlight+int(moveX), 0), BounceFlowers-1)
	}
	if pick < 0 && f.Input.Paw {
		pick = b.highlight
	}
	if pick >= 0 {
		b.press(pick)
	}
	return nil
}

// run counts dt seconds of the current phase, and moves on to the next
// phase once this one has been shown long enough.
func (b *FollowTheBounce) run(dt float64) {
	b.elapsed += dt
	var length float64
	switch b.phase {
	case BounceShowing:
		length = bounceShowTime
	case BounceOops:
		length = giggleTime
	default:
		length = endTime
	}
	if b.elapsed+timeSlack < length {
		return
	}
	b.elapsed = 0
	switch b.phase {
	case BounceShowing:
		b.phase = BounceRepeating
	case BounceOops:
		b.phase = BounceShowing
		b.sounded = -1
	default:
		b.done = true
	}
}

// soundShown plays the note of the flower shown, on the tick it starts
// bouncing.
func (b *FollowTheBounce) soundShown() {
	step, _ := b.shownStep()
	if step < 0 || step == b.sounded {
		return
	}
	b.sounded = step
	b.play(BounceNotes[b.rules.Sequence()[step]])
}

// runHop counts dt seconds of the bounce of the flower pressed right last,
// and ends the bounce once it has lasted bounceHopTime.
func (b *FollowTheBounce) runHop(dt float64) {
	if b.hopped < 0 {
		return
	}
	b.hopTime += dt
	if b.hopTime+timeSlack >= bounceHopTime {
		b.hopped = -1
	}
}

// press presses flower i and reacts to it: a right flower bounces and plays
// its note, a wrong one starts the oops.
func (b *FollowTheBounce) press(i int) {
	b.highlight = i
	result := b.rules.Press(i)
	if result == BounceWrong {
		b.phase = BounceOops
		b.elapsed = 0
		b.wrong = i
		b.hopped = -1
		b.play(SoundWrongSnack)
		return
	}
	b.hopped, b.hopTime = i, 0
	b.play(BounceNotes[i])
	if result == BounceWon {
		b.phase = BounceCheering
		b.elapsed = 0
		if b.onWin != nil {
			b.onWin()
		}
		b.play(SoundHearts)
	}
}

func (b *FollowTheBounce) play(name string) {
	if b.sounds != nil {
		b.sounds.PlaySound(name)
	}
}

// DrawWorld draws nothing: Follow the Bounce is all interface.
func (b *FollowTheBounce) DrawWorld(engine.Canvas) {}
