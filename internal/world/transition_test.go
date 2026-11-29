package world

import (
	"math"
	"testing"
)

func TestTransition_FadesTheOldPictureOutOverFourTenthsOfASecondAndStartsOverWhenStartedAgain(t *testing.T) {
	var tr transition
	if got := tr.alpha(); got != 0 {
		t.Errorf("before any start: alpha %v; want 0", got)
	}

	tr.start()
	if got := tr.alpha(); got != 1 {
		t.Errorf("on start: alpha %v; want 1", got)
	}
	prev := tr.alpha()
	for tick := 1; tick <= 12; tick++ {
		tr.update(1.0 / 60)
		if got := tr.alpha(); got > prev {
			t.Errorf("tick %d: alpha rose to %v from %v; want it never to rise", tick, got, prev)
		}
		prev = tr.alpha()
	}
	if got := tr.alpha(); math.Abs(got-0.5) > 1e-9 {
		t.Errorf("after 0.2 s: alpha %v; want 0.5", got)
	}

	tr.start()
	if got := tr.alpha(); got != 1 {
		t.Errorf("started again mid-fade: alpha %v; want 1", got)
	}
	for range 24 {
		tr.update(1.0 / 60)
	}
	if got := tr.alpha(); got != 0 {
		t.Errorf("0.4 s after starting again: alpha %v; want 0", got)
	}
	tr.update(1.0 / 60)
	if got := tr.alpha(); got != 0 {
		t.Errorf("past 0.4 s: alpha %v; want 0", got)
	}
}
