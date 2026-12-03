package minigame

import "math/rand/v2"

// The size of a round of Follow the Bounce.
const (
	// BounceFlowers is how many flowers there are to press, numbered 0, 1
	// and 2 from left to right.
	BounceFlowers = 3
	// BounceSteps is how many presses the sequence has.
	BounceSteps = 3
)

// BounceResult is what one press in Follow the Bounce did.
type BounceResult int

// The results of a press.
const (
	// BounceRight is the next flower of the sequence, but not the last.
	BounceRight BounceResult = iota
	// BounceWrong is any other flower; progress starts over from the first
	// step and the sequence stays the same.
	BounceWrong
	// BounceWon is the last flower of the sequence, or any press once the
	// round is won.
	BounceWon
)

// Bounce holds the rules of a round of Follow the Bounce: a fixed sequence
// of BounceSteps flowers, which the player repeats press by press. A wrong
// press costs nothing but the progress made so far, and tries are
// unlimited. Once won, the round stays won.
type Bounce struct {
	sequence [BounceSteps]int
	progress int
	won      bool
}

// NewBounce draws a sequence of BounceSteps flowers from rng; a flower may
// appear more than once.
func NewBounce(rng *rand.Rand) *Bounce {
	b := &Bounce{}
	for i := range b.sequence {
		b.sequence[i] = rng.IntN(BounceFlowers)
	}
	return b
}

// Sequence is the flowers to press, in order.
func (b *Bounce) Sequence() [BounceSteps]int {
	return b.sequence
}

// Progress is how many flowers of the sequence have been pressed right in a
// row so far; BounceSteps once won.
func (b *Bounce) Progress() int {
	return b.progress
}

// Press presses a flower. A flower outside 0..BounceFlowers-1 is a wrong
// press. After the round is won every press returns BounceWon and changes
// nothing.
func (b *Bounce) Press(flower int) BounceResult {
	if b.won {
		return BounceWon
	}
	if flower != b.sequence[b.progress] {
		b.progress = 0
		return BounceWrong
	}
	b.progress++
	if b.progress == BounceSteps {
		b.won = true
		return BounceWon
	}
	return BounceRight
}
