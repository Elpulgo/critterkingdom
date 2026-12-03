package minigame_test

import (
	"math/rand/v2"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/minigame"
)

func newBounce(seed uint64) *minigame.Bounce {
	return minigame.NewBounce(rand.New(rand.NewPCG(seed, seed+1)))
}

// otherFlower is a flower that is not the given one.
func otherFlower(flower int) int {
	return (flower + 1) % minigame.BounceFlowers
}

// pressAll presses the whole sequence in order and returns each result.
func pressAll(b *minigame.Bounce) []minigame.BounceResult {
	var results []minigame.BounceResult
	for _, flower := range b.Sequence() {
		results = append(results, b.Press(flower))
	}
	return results
}

func TestBounce_PressingTheSequenceInOrderWinsOnTheThirdPressNotBefore(t *testing.T) {
	b := newBounce(1)

	got := pressAll(b)

	want := []minigame.BounceResult{minigame.BounceRight, minigame.BounceRight, minigame.BounceWon}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("press %d = %v, want %v (all presses: %v)", i+1, got[i], want[i], got)
		}
	}
	if b.Progress() != 3 {
		t.Errorf("Progress() after the win = %d, want 3", b.Progress())
	}
}

func TestBounce_AWrongPressRestartsProgressKeepsTheSequenceAndCanStillBeWon(t *testing.T) {
	tests := []struct {
		name string
		// rightFirst is how many right presses come before the wrong one.
		rightFirst int
	}{
		{"wrong at step 1", 0},
		{"wrong at step 2", 1},
		{"wrong at step 3", 2},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			b := newBounce(7)
			seq := b.Sequence()
			for i := 0; i < tc.rightFirst; i++ {
				b.Press(seq[i])
			}

			if got := b.Press(otherFlower(seq[tc.rightFirst])); got != minigame.BounceWrong {
				t.Fatalf("wrong press = %v, want BounceWrong", got)
			}
			if b.Progress() != 0 {
				t.Errorf("Progress() after a wrong press = %d, want 0", b.Progress())
			}
			if b.Sequence() != seq {
				t.Errorf("Sequence() after a wrong press = %v, want unchanged %v", b.Sequence(), seq)
			}
			if got := pressAll(b); got[2] != minigame.BounceWon {
				t.Errorf("the full sequence after a mistake gave %v, want a win on the third press", got)
			}
		})
	}
}

func TestBounce_APressOutsideTheFlowersIsWrong(t *testing.T) {
	for _, flower := range []int{-1, 3} {
		b := newBounce(3)
		b.Press(b.Sequence()[0])

		if got := b.Press(flower); got != minigame.BounceWrong {
			t.Errorf("Press(%d) = %v, want BounceWrong", flower, got)
		}
		if b.Progress() != 0 {
			t.Errorf("Progress() after Press(%d) = %d, want 0", flower, b.Progress())
		}
	}
}

func TestBounce_PressesAfterTheWinChangeNothing(t *testing.T) {
	b := newBounce(5)
	seq := b.Sequence()
	pressAll(b)

	for _, flower := range []int{seq[0], otherFlower(seq[0]), -1, 3} {
		if got := b.Press(flower); got != minigame.BounceWon {
			t.Errorf("Press(%d) after the win = %v, want BounceWon", flower, got)
		}
		if b.Progress() != 3 {
			t.Errorf("Progress() after Press(%d) past the win = %d, want 3", flower, b.Progress())
		}
		if b.Sequence() != seq {
			t.Errorf("Sequence() after Press(%d) past the win = %v, want %v", flower, b.Sequence(), seq)
		}
	}
}

func TestBounce_EveryStepIsOneOfTheThreeFlowers(t *testing.T) {
	for seed := uint64(0); seed < 200; seed++ {
		for i, flower := range newBounce(seed).Sequence() {
			if flower < 0 || flower > 2 {
				t.Fatalf("seed %d: step %d is flower %d, want 0..2", seed, i+1, flower)
			}
		}
	}
}

func TestBounce_TheSameSeedGivesTheSameSequence(t *testing.T) {
	for seed := uint64(0); seed < 20; seed++ {
		if a, b := newBounce(seed).Sequence(), newBounce(seed).Sequence(); a != b {
			t.Fatalf("seed %d gave %v and %v", seed, a, b)
		}
	}
}
