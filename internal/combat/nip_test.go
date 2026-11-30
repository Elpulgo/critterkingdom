package combat_test

import (
	"slices"
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// nipsBetween steps nipper every millisecond from from to to inclusive, with
// enemies near or not as near says, and returns the clock times it nipped.
func nipsBetween(t *testing.T, nipper *combat.Nipper, clock *fakeClock, from, to time.Duration, near func(time.Duration) bool) []time.Duration {
	t.Helper()
	companion := geom.Vec{X: 100, Y: 100}
	enemy := []geom.Vec{{X: 120, Y: 100}}
	var nips []time.Duration
	for at := from; at <= to; at += time.Millisecond {
		clock.now = at
		enemies := enemy
		if !near(at) {
			enemies = nil
		}
		if _, ok := nipper.Step(companion, enemies); ok {
			nips = append(nips, at)
		}
	}
	return nips
}

func TestNipper_NipsEveryThreeSecondsWhileAnEnemyStaysNear_NeverSooner(t *testing.T) {
	clock := &fakeClock{}
	nipper := combat.NewNipper(clock.read)

	got := nipsBetween(t, nipper, clock, 0, 6*time.Second, func(time.Duration) bool { return true })

	want := []time.Duration{3 * time.Second, 6 * time.Second}
	if !slices.Equal(got, want) {
		t.Fatalf("nips at %v, want %v", got, want)
	}
}

func TestNipper_NipsTheNearestEnemyInRange_TheRadiusIsInclusive(t *testing.T) {
	companion := geom.Vec{X: 0, Y: 0}
	cases := []struct {
		name      string
		enemies   []geom.Vec
		wantIndex int
		wantOK    bool
	}{
		{"nearest of two in range", []geom.Vec{{X: 30}, {Y: -10}}, 1, true},
		{"tie goes to the first", []geom.Vec{{X: 20}, {X: -20}}, 0, true},
		{"exactly 40 px is near", []geom.Vec{{X: 40}}, 0, true},
		{"one in range among far ones", []geom.Vec{{X: 200}, {Y: 39}, {X: -41}}, 1, true},
		{"40.01 px is too far", []geom.Vec{{X: 40.01}}, -1, false},
		{"no enemies", []geom.Vec{}, -1, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			clock := &fakeClock{}
			nipper := combat.NewNipper(clock.read)
			nipper.Step(companion, tc.enemies)
			clock.now = 3 * time.Second

			index, ok := nipper.Step(companion, tc.enemies)

			if ok != tc.wantOK || (ok && index != tc.wantIndex) {
				t.Fatalf("Step = (%d, %v), want (%d, %v)", index, ok, tc.wantIndex, tc.wantOK)
			}
		})
	}
}

func TestNipper_TheWaitStartsOver(t *testing.T) {
	t.Run("when no enemy is near", func(t *testing.T) {
		clock := &fakeClock{}
		nipper := combat.NewNipper(clock.read)
		// The enemy leaves at 2 s and is back at 2.5 s.
		near := func(at time.Duration) bool { return at < 2*time.Second || at >= 2500*time.Millisecond }

		got := nipsBetween(t, nipper, clock, 0, 5500*time.Millisecond, near)

		want := []time.Duration{5500 * time.Millisecond}
		if !slices.Equal(got, want) {
			t.Fatalf("nips at %v, want %v", got, want)
		}
	})

	t.Run("after Reset", func(t *testing.T) {
		clock := &fakeClock{}
		nipper := combat.NewNipper(clock.read)
		always := func(time.Duration) bool { return true }
		nipsBetween(t, nipper, clock, 0, 1999*time.Millisecond, always)

		nipper.Reset()
		got := nipsBetween(t, nipper, clock, 2*time.Second, 5*time.Second, always)

		want := []time.Duration{5 * time.Second}
		if !slices.Equal(got, want) {
			t.Fatalf("nips at %v, want %v", got, want)
		}
	})
}
