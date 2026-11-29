// Package puzzle holds the solve rules of the room puzzles, free of the
// engine so they can be tested on their own.
package puzzle

import "fmt"

// Result is what one press did to a Sequence.
type Result int

const (
	// Advanced means the press was the next one in the order and the
	// sequence is not solved yet.
	Advanced Result = iota
	// Solved means the sequence is solved: the press was the last one in the
	// order, or the sequence was already solved and the press changed nothing.
	Solved
	// Reset means the press was out of order and the progress started over.
	// When the wrong press was the first of the order it counts as the new
	// first press, so Progress is 1 rather than 0.
	Reset
)

// String names the result, for test failures and logs.
func (r Result) String() string {
	switch r {
	case Advanced:
		return "Advanced"
	case Solved:
		return "Solved"
	case Reset:
		return "Reset"
	}
	return fmt.Sprintf("Result(%d)", int(r))
}

// Sequence is an ordered solve: pieces 0..n-1 must be pressed in that order,
// like mushrooms lit in the order a painting shows or tiles stepped on in
// order. A wrong press starts it over; once solved it stays solved.
type Sequence struct {
	n        int
	progress int
}

// NewSequence returns an unsolved sequence of n pieces. It panics when n is
// less than 1, since a sequence with no pieces has nothing to press.
func NewSequence(n int) *Sequence {
	if n < 1 {
		panic(fmt.Sprintf("puzzle: sequence of %d pieces", n))
	}
	return &Sequence{n: n}
}

// Press presses piece i, counted from 0 in the solve order, and reports what
// it did. An index outside 0..n-1 is a wrong press.
func (s *Sequence) Press(i int) Result {
	switch {
	case s.Solved():
		return Solved
	case i == s.progress:
		s.progress++
		if s.Solved() {
			return Solved
		}
		return Advanced
	case i == 0:
		s.progress = 1
		return Reset
	default:
		s.progress = 0
		return Reset
	}
}

// Progress is how many pieces, from the first, have been pressed in order:
// pieces 0..Progress()-1 are lit or pressed and the rest are not.
func (s *Sequence) Progress() int { return s.progress }

// Solved reports whether every piece has been pressed in order.
func (s *Sequence) Solved() bool { return s.progress == s.n }
