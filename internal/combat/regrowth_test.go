package combat_test

import (
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
)

// tick advances r by n one-second updates.
func tick(r *combat.Regrowth, n int, fighting bool) {
	for range n {
		r.Update(time.Second, fighting)
	}
}

func TestRegrowth_OutOfAFightRegrowsOnePetalEvery20SecondsUpToTheMaximum(t *testing.T) {
	now := time.Duration(0)
	h := combat.NewHealth(func() time.Duration { return now }) // fake for time, the only boundary here
	h.Hit(2)
	r := combat.NewRegrowth(h)

	tick(r, 39, false)
	if got := h.Petals(); got != 2 {
		t.Fatalf("Petals() after 39 s = %d, want 2", got)
	}
	tick(r, 1, false)
	if got := h.Petals(); got != 3 {
		t.Fatalf("Petals() after 40 s = %d, want 3", got)
	}
	tick(r, 60, false)
	if got := h.Petals(); got != 3 {
		t.Errorf("Petals() after 100 s = %d, want 3 (the maximum)", got)
	}
}

func TestRegrowth_AFightPausesRegrowthWithoutLosingProgress(t *testing.T) {
	now := time.Duration(0)
	h := combat.NewHealth(func() time.Duration { return now }) // fake for time, the only boundary here
	h.Hit(2)
	r := combat.NewRegrowth(h)

	tick(r, 15, false)
	tick(r, 30, true)
	if got := h.Petals(); got != 1 {
		t.Fatalf("Petals() after 15 s out and 30 s in a fight = %d, want 1", got)
	}
	tick(r, 4, false)
	if got := h.Petals(); got != 1 {
		t.Fatalf("Petals() after 19 s out of a fight = %d, want 1", got)
	}
	tick(r, 1, false)
	if got := h.Petals(); got != 2 {
		t.Errorf("Petals() after 20 s out of a fight = %d, want 2", got)
	}
}

func TestRegrowth_TimeAtFullPetalsDoesNotShortenTheFirstRegrowthAfterAHit(t *testing.T) {
	now := time.Duration(0)
	h := combat.NewHealth(func() time.Duration { return now }) // fake for time, the only boundary here
	r := combat.NewRegrowth(h)

	tick(r, 60, false)
	h.Hit(1)
	tick(r, 19, false)
	if got := h.Petals(); got != 2 {
		t.Fatalf("Petals() 19 s after a hit from full = %d, want 2", got)
	}
	tick(r, 1, false)
	if got := h.Petals(); got != 3 {
		t.Errorf("Petals() 20 s after a hit from full = %d, want 3", got)
	}
}
