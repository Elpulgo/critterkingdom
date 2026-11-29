package puzzle_test

import (
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/puzzle"
)

func TestSequence_RightOrderSolvesAndWrongPressResets(t *testing.T) {
	const (
		A = puzzle.Advanced
		S = puzzle.Solved
		R = puzzle.Reset
	)
	tests := []struct {
		name         string
		n            int
		presses      []int
		want         []puzzle.Result
		wantProgress int
		wantSolved   bool
	}{
		{"pressing every piece in order solves on the last",
			3, []int{0, 1, 2}, []puzzle.Result{A, A, S}, 3, true},
		{"a single piece solves on its first press",
			1, []int{0}, []puzzle.Result{S}, 1, true},
		{"a wrong first press resets to nothing",
			3, []int{2}, []puzzle.Result{R}, 0, false},
		{"a wrong press midway resets to nothing",
			3, []int{0, 2}, []puzzle.Result{A, R}, 0, false},
		{"pressing the last-pressed piece again resets to nothing",
			3, []int{0, 1, 1}, []puzzle.Result{A, A, R}, 0, false},
		{"a wrong press of the first piece counts as a new first press",
			3, []int{0, 1, 0}, []puzzle.Result{A, A, R}, 1, false},
		{"the order can be finished after a reset on the first piece",
			3, []int{0, 1, 0, 1, 2}, []puzzle.Result{A, A, R, A, S}, 3, true},
		{"an index outside the pieces is a wrong press",
			3, []int{0, 3}, []puzzle.Result{A, R}, 0, false},
		{"presses after the solve leave it solved",
			3, []int{0, 1, 2, 2, 0, 1}, []puzzle.Result{A, A, S, S, S, S}, 3, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			s := puzzle.NewSequence(tc.n)
			for i, p := range tc.presses {
				if got := s.Press(p); got != tc.want[i] {
					t.Fatalf("press %d (piece %d) = %v, want %v", i, p, got, tc.want[i])
				}
			}
			if got := s.Progress(); got != tc.wantProgress {
				t.Errorf("Progress() = %d, want %d", got, tc.wantProgress)
			}
			if got := s.Solved(); got != tc.wantSolved {
				t.Errorf("Solved() = %v, want %v", got, tc.wantSolved)
			}
		})
	}
}
