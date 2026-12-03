package minigame_test

import (
	"math/rand/v2"
	"slices"
	"strings"
	"testing"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/assets"
	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/minigame"
)

// Ticks at 60 ticks per second of showing the sequence: 0.5 s before the
// first flower, 0.6 s per flower and 0.25 s between two flowers.
const (
	leadInTicks = 30
	stepTicks   = 36
	pauseTicks  = 15
	showTicks   = leadInTicks + 3*stepTicks + 2*pauseTicks
)

// flowerNotes is the sound effect of each flower, left to right: low, middle
// and high.
var flowerNotes = [3]string{"bounce_low", "bounce_mid", "bounce_high"}

// bounceRound is a Follow the Bounce overlay, with what it played and how
// often it reported a win.
type bounceRound struct {
	*minigame.FollowTheBounce
	sounds *heard
	wins   int
}

// newBounceRound opens a round whose sequence is drawn from the seed.
func newBounceRound(seed uint64) *bounceRound {
	return newBounceRoundWithFont(nil, seed)
}

// newBounceRoundWithFont opens a round whose sequence is drawn from the
// seed, drawing the species name in font; nil draws no name.
func newBounceRoundWithFont(font *text.GoTextFaceSource, seed uint64) *bounceRound {
	r := &bounceRound{sounds: &heard{}}
	sp := &critter.Species{ID: "frog", Name: critter.Text{"en": "Frog"}}
	rng := rand.New(rand.NewPCG(seed, seed))
	r.FollowTheBounce = minigame.NewFollowTheBounce(font, sp, rng, r.sounds, func() { r.wins++ })
	return r
}

// bounceRoundStartingWith opens a round whose sequence starts with flower,
// trying seeds in turn.
func bounceRoundStartingWith(t *testing.T, flower int) *bounceRound {
	t.Helper()
	for seed := uint64(1); seed < 1000; seed++ {
		if r := newBounceRound(seed); r.Sequence()[0] == flower {
			return r
		}
	}
	t.Fatalf("no seed gives a sequence starting with flower %d", flower)
	return nil
}

// bounceRoundOfThreeFlowers opens a round whose sequence has three
// different flowers, so the order they are shown in can be told apart.
func bounceRoundOfThreeFlowers(t *testing.T) *bounceRound {
	t.Helper()
	for seed := uint64(1); seed < 1000; seed++ {
		r := newBounceRound(seed)
		if seq := r.Sequence(); seq[0] != seq[1] && seq[1] != seq[2] && seq[0] != seq[2] {
			return r
		}
	}
	t.Fatalf("no seed gives a sequence of three different flowers")
	return nil
}

func (r *bounceRound) step(t *testing.T, in engine.Input) {
	t.Helper()
	f := engine.Frame{Input: in, DT: 1.0 / 60, ScreenW: screenW, ScreenH: screenH, Unit: unit}
	if err := r.Update(f); err != nil {
		t.Fatalf("Update: %v", err)
	}
}

func (r *bounceRound) wait(t *testing.T, n int) {
	t.Helper()
	for range n {
		r.step(t, engine.Input{})
	}
}

// watchShowing runs the showing of the sequence with no input and returns
// the flower shown on each tick, -1 where none is.
func (r *bounceRound) watchShowing(t *testing.T) []int {
	t.Helper()
	var shown []int
	for range showTicks {
		r.step(t, engine.Input{})
		shown = append(shown, r.ShownFlower())
	}
	return shown
}

// tapFlowers taps the flowers in order.
func (r *bounceRound) tapFlowers(t *testing.T, flowers ...int) {
	t.Helper()
	for _, fl := range flowers {
		r.step(t, tapFlower(fl))
	}
}

// tapFlower is a tap in the middle of flower i.
func tapFlower(i int) engine.Input {
	fl := minigame.LayoutBounce(screenW, screenH, unit).Flowers[i]
	return engine.Input{Tap: true, TapAt: geom.Vec{X: (fl.Min.X + fl.Max.X) / 2, Y: (fl.Min.Y + fl.Max.Y) / 2}}
}

// wantShowing is what ShownFlower reports tick by tick while seq is shown:
// nothing during the lead-in and the pauses, and each flower of seq in turn
// for 0.6 s.
func wantShowing(seq [3]int) []int {
	var want []int
	none := func(n int) {
		for range n {
			want = append(want, -1)
		}
	}
	none(leadInTicks - 1)
	for i, fl := range seq {
		if i > 0 {
			none(pauseTicks)
		}
		for range stepTicks {
			want = append(want, fl)
		}
	}
	// The last tick has moved on to repeating, where nothing is shown.
	return append(want, -1)
}

func TestFollowTheBounce_ShowsTheSequenceOneFlowerAtATimeInOrderThenWaitsForTheChild(t *testing.T) {
	r := bounceRoundOfThreeFlowers(t)
	seq := r.Sequence()

	if got := r.Phase(); got != minigame.BounceShowing {
		t.Fatalf("phase at the start = %v, want BounceShowing", got)
	}
	shown := r.watchShowing(t)

	if want := wantShowing(seq); !slices.Equal(shown, want) {
		t.Errorf("flower shown tick by tick =\n%v\nwant\n%v", shown, want)
	}
	if got := r.Phase(); got != minigame.BounceRepeating {
		t.Errorf("phase after the showing = %v, want BounceRepeating", got)
	}
}

func TestFollowTheBounce_EachFlowerPlaysItsNoteWhenItStartsBouncingAndWhenPressedRight(t *testing.T) {
	cases := []struct {
		name string
		// fits picks the sequence the round is played with.
		fits func(seq [3]int) bool
	}{
		{"three different flowers", func(seq [3]int) bool { return seq[0] != seq[1] && seq[1] != seq[2] && seq[0] != seq[2] }},
		{"the same flower twice in a row", func(seq [3]int) bool { return seq[0] == seq[1] && seq[1] != seq[2] }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var r *bounceRound
			for seed := uint64(1); seed < 1000 && r == nil; seed++ {
				if c := newBounceRound(seed); tc.fits(c.Sequence()) {
					r = c
				}
			}
			if r == nil {
				t.Fatalf("no seed gives such a sequence")
			}
			seq := r.Sequence()
			// wantNotes is what showing seq plays, tick by tick: each
			// step's note on the tick its flower starts bouncing.
			wantNotes := func() []string {
				var want []string
				for i, fl := range wantShowing(seq) {
					if fl >= 0 && (i == 0 || wantShowing(seq)[i-1] != fl) {
						want = append(want, flowerNotes[fl])
					} else {
						want = append(want, "")
					}
				}
				return want
			}()
			// listen runs the showing and returns the sound played on each
			// tick, "" where none is.
			listen := func() []string {
				var got []string
				for range showTicks {
					r.sounds.names = nil
					r.step(t, engine.Input{})
					got = append(got, strings.Join(r.sounds.names, "+"))
				}
				return got
			}

			if got := listen(); !slices.Equal(got, wantNotes) {
				t.Fatalf("sounds tick by tick =\n%q\nwant\n%q", got, wantNotes)
			}

			r.sounds.names = nil
			r.tapFlowers(t, seq[0])
			if want := []string{flowerNotes[seq[0]]}; !slices.Equal(r.sounds.names, want) {
				t.Errorf("sounds of a right press = %v, want %v", r.sounds.names, want)
			}

			// After a mistake the sequence is shown again with its notes.
			r.tapFlowers(t, otherFlower(seq[1]))
			r.wait(t, giggleTicks)
			if got := listen(); !slices.Equal(got, wantNotes) {
				t.Errorf("sounds tick by tick when shown again =\n%q\nwant\n%q", got, wantNotes)
			}
		})
	}
}

func TestFollowTheBounce_InputWhileTheSequenceIsShownIsIgnored(t *testing.T) {
	cases := []struct {
		name string
		in   func(seq [3]int) engine.Input
	}{
		{"a tap on the flower being shown", func(seq [3]int) engine.Input { return tapFlower(seq[0]) }},
		{"a tap on another flower", func(seq [3]int) engine.Input { return tapFlower(otherFlower(seq[0])) }},
		{"a paw press", func([3]int) engine.Input { return engine.Input{Paw: true} }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := newBounceRound(7)
			seq := r.Sequence()
			r.wait(t, leadInTicks+stepTicks/2)
			r.sounds.names = nil

			r.step(t, tc.in(seq))

			if got := r.Phase(); got != minigame.BounceShowing {
				t.Fatalf("phase = %v, want still BounceShowing", got)
			}
			if got := r.ShownFlower(); got != seq[0] {
				t.Errorf("flower shown = %d, want still the first of the sequence, %d", got, seq[0])
			}
			if len(r.sounds.names) != 0 {
				t.Errorf("sounds = %v, want none", r.sounds.names)
			}
			r.wait(t, showTicks)
			// Had the press counted, the second tap below would win early
			// or be a mistake.
			r.tapFlowers(t, seq[0], seq[1])
			if r.wins != 0 || r.Phase() != minigame.BounceRepeating {
				t.Fatalf("after two right taps: wins %d, phase %v; want no win yet and still BounceRepeating", r.wins, r.Phase())
			}
			r.tapFlowers(t, seq[2])
			if r.wins != 1 {
				t.Errorf("wins after the full sequence = %d, want 1", r.wins)
			}
		})
	}
}

func TestFollowTheBounce_RepeatingTheSequenceWinsReportsItOnceAndClosesAfterTheCheer(t *testing.T) {
	r := newBounceRound(7)
	seq := r.Sequence()
	r.wait(t, showTicks)

	r.tapFlowers(t, seq[0], seq[1])
	if r.wins != 0 {
		t.Fatalf("wins after two of three flowers = %d, want 0", r.wins)
	}
	r.sounds.names = nil
	r.tapFlowers(t, seq[2])

	if r.wins != 1 {
		t.Fatalf("wins after the third flower = %d, want 1", r.wins)
	}
	if want := []string{flowerNotes[seq[2]], "hearts"}; !slices.Equal(r.sounds.names, want) {
		t.Errorf("sounds = %v, want %v", r.sounds.names, want)
	}
	if got := r.Phase(); got != minigame.BounceCheering {
		t.Errorf("phase = %v, want BounceCheering", got)
	}
	r.wait(t, endTicks-1)
	if r.Done() {
		t.Fatalf("closed before the cheer had been shown for 1.5 s")
	}
	r.wait(t, 1)
	if !r.Done() {
		t.Fatalf("still open after the cheer had been shown for 1.5 s")
	}
	r.tapFlowers(t, seq[0], seq[1], seq[2])
	if r.wins != 1 {
		t.Errorf("wins after closing = %d, want the win reported once", r.wins)
	}
}

func TestFollowTheBounce_AWrongFlowerCostsNothingAndTheSameSequenceIsShownAgain(t *testing.T) {
	cases := []struct {
		name     string
		mistakes int
		// rightFirst is how many flowers are pressed right before each
		// mistake.
		rightFirst int
	}{
		{"one mistake on the first flower", 1, 0},
		{"one mistake on the third flower", 1, 2},
		{"five mistakes in a row", 5, 1},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := newBounceRound(7)
			seq := r.Sequence()
			r.wait(t, showTicks)

			for range tc.mistakes {
				r.tapFlowers(t, seq[:tc.rightFirst]...)
				r.sounds.names = nil
				r.tapFlowers(t, otherFlower(seq[tc.rightFirst]))

				if got := r.Phase(); got != minigame.BounceOops {
					t.Fatalf("phase after a wrong flower = %v, want BounceOops", got)
				}
				if want := []string{"wrong_snack"}; !slices.Equal(r.sounds.names, want) {
					t.Errorf("sounds = %v, want %v", r.sounds.names, want)
				}
				r.wait(t, giggleTicks-1)
				if got := r.Phase(); got != minigame.BounceOops {
					t.Fatalf("phase before the oops had lasted 0.8 s = %v, want BounceOops", got)
				}
				r.wait(t, 1)
				if got := r.Phase(); got != minigame.BounceShowing {
					t.Fatalf("phase after the oops = %v, want BounceShowing", got)
				}
				if shown, want := r.watchShowing(t), wantShowing(seq); !slices.Equal(shown, want) {
					t.Fatalf("shown again tick by tick =\n%v\nwant the same sequence\n%v", shown, want)
				}
			}
			if r.Done() || r.wins != 0 {
				t.Fatalf("mistakes ended the round: done %v, wins %d", r.Done(), r.wins)
			}

			r.tapFlowers(t, seq[:]...)

			if r.wins != 1 {
				t.Errorf("wins after the full sequence = %d, want 1", r.wins)
			}
		})
	}
}

func TestFollowTheBounce_LeftRightAndPawPressTheHighlightedFlower(t *testing.T) {
	left := engine.Input{Move: geom.Vec{X: -1}}
	right := engine.Input{Move: geom.Vec{X: 1}}
	none := engine.Input{}
	cases := []struct {
		name string
		// held is held from the round's first tick until the sequence has
		// been shown.
		held   engine.Input
		moves  []engine.Input
		flower int
	}{
		{"paw at once presses the middle flower", none, nil, 1},
		{"left presses the first flower", none, []engine.Input{left}, 0},
		{"right presses the last flower", none, []engine.Input{right}, 2},
		{"left twice stops at the first flower", none, []engine.Input{left, none, left}, 0},
		{"right twice stops at the last flower", none, []engine.Input{right, none, right}, 2},
		{"holding right moves one flower only", none, []engine.Input{left, none, right, right, right}, 1},
		{"right held from before the round opened does not move the highlight", right, []engine.Input{right}, 1},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := bounceRoundStartingWith(t, tc.flower)
			for range showTicks {
				r.step(t, tc.held)
			}
			r.sounds.names = nil
			for _, in := range tc.moves {
				r.step(t, in)
			}

			r.step(t, engine.Input{Paw: true})

			if got := r.Phase(); got != minigame.BounceRepeating {
				t.Errorf("phase = %v, want BounceRepeating: flower %d, the first of the sequence, pressed right", got, tc.flower)
			}
			if want := []string{flowerNotes[tc.flower]}; !slices.Equal(r.sounds.names, want) {
				t.Errorf("sounds = %v, want only the note of flower %d, no mistake", r.sounds.names, tc.flower)
			}
		})
	}
}

func TestFollowTheBounce_MenuLeavesWithoutAWin(t *testing.T) {
	cases := []struct {
		name string
		// to brings the round to the phase Menu is pressed in.
		to   func(t *testing.T, r *bounceRound)
		want minigame.BouncePhase
	}{
		{"while the sequence is shown", func(t *testing.T, r *bounceRound) { r.wait(t, leadInTicks) }, minigame.BounceShowing},
		{"while the child repeats it", func(t *testing.T, r *bounceRound) {
			r.wait(t, showTicks)
			r.tapFlowers(t, r.Sequence()[0])
		}, minigame.BounceRepeating},
		{"after a mistake", func(t *testing.T, r *bounceRound) {
			r.wait(t, showTicks)
			r.tapFlowers(t, otherFlower(r.Sequence()[0]))
		}, minigame.BounceOops},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := newBounceRound(7)
			tc.to(t, r)
			if got := r.Phase(); got != tc.want {
				t.Fatalf("phase = %v, want %v", got, tc.want)
			}

			r.step(t, engine.Input{Menu: true})

			if !r.Done() {
				t.Errorf("still open after Menu")
			}
			if r.wins != 0 {
				t.Errorf("wins = %d, want 0", r.wins)
			}
		})
	}
}

func TestFollowTheBounce_MenuDuringTheCheerLetsTheCheerFinish(t *testing.T) {
	r := newBounceRound(7)
	seq := r.Sequence()
	r.wait(t, showTicks)
	r.tapFlowers(t, seq[:]...)

	r.step(t, engine.Input{Menu: true})

	if r.Done() {
		t.Fatalf("Menu cut the cheer short")
	}
	r.wait(t, endTicks-1)
	if !r.Done() || r.wins != 1 {
		t.Errorf("after the cheer: done %v, wins %d; want closed with one win", r.Done(), r.wins)
	}
}

func TestFollowTheBounce_TapsOutsideTheFlowersDoNothing(t *testing.T) {
	l := minigame.LayoutBounce(screenW, screenH, unit)
	between := geom.Vec{X: (l.Flowers[0].Max.X + l.Flowers[1].Min.X) / 2, Y: (l.Flowers[0].Min.Y + l.Flowers[0].Max.Y) / 2}
	cases := []struct {
		name string
		at   geom.Vec
	}{
		{"a tap in the screen corner", geom.Vec{X: 1, Y: 1}},
		{"a tap on the panel between two flowers", between},
		{"a tap on the species name", l.Name.Min.Add(geom.Vec{X: 4, Y: 4})},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := newBounceRound(7)
			r.wait(t, showTicks)
			r.sounds.names = nil

			r.step(t, engine.Input{Tap: true, TapAt: tc.at})
			r.wait(t, endTicks)

			if r.Done() {
				t.Errorf("the round closed")
			}
			if got := r.Phase(); got != minigame.BounceRepeating {
				t.Errorf("phase = %v, want BounceRepeating", got)
			}
			if r.wins != 0 || len(r.sounds.names) != 0 {
				t.Errorf("wins %d and sounds %v, want none", r.wins, r.sounds.names)
			}
		})
	}
}

func TestFollowTheBounce_DrawsEveryPhaseWithoutPanicking(t *testing.T) {
	loaded, err := assets.LoadFont()
	if err != nil {
		t.Fatalf("LoadFont: %v", err)
	}
	phases := []struct {
		name string
		// to brings the round to the phase drawn.
		to   func(t *testing.T, r *bounceRound)
		want minigame.BouncePhase
	}{
		{"showing, the first flower bouncing", func(t *testing.T, r *bounceRound) { r.wait(t, leadInTicks) }, minigame.BounceShowing},
		{"repeating, a right flower bouncing", func(t *testing.T, r *bounceRound) {
			r.wait(t, showTicks)
			r.tapFlowers(t, r.Sequence()[0])
		}, minigame.BounceRepeating},
		{"oops", func(t *testing.T, r *bounceRound) {
			r.wait(t, showTicks)
			r.tapFlowers(t, otherFlower(r.Sequence()[0]))
		}, minigame.BounceOops},
		{"cheering", func(t *testing.T, r *bounceRound) {
			r.wait(t, showTicks)
			seq := r.Sequence()
			r.tapFlowers(t, seq[:]...)
		}, minigame.BounceCheering},
	}
	for _, font := range []struct {
		name string
		src  *text.GoTextFaceSource
	}{
		{"with a font", loaded},
		{"without a font", nil},
	} {
		for _, ph := range phases {
			t.Run(font.name+"/"+ph.name, func(t *testing.T) {
				r := newBounceRoundWithFont(font.src, 7)
				ph.to(t, r)
				if got := r.Phase(); got != ph.want {
					t.Fatalf("phase = %v, want %v", got, ph.want)
				}
				screen := ebiten.NewImage(screenW, screenH)
				defer screen.Deallocate()

				// Draw tick by tick through the first part of the phase,
				// while flowers bounce, sway and hearts rise, staying in it.
				for range 30 {
					if r.Phase() != ph.want {
						break
					}
					r.FollowTheBounce.DrawUI(screen, engine.UI{Unit: unit})
					r.wait(t, 1)
				}
			})
		}
	}
}
