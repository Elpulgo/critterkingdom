package world

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
)

// newFeedbackScene returns a scene on the 96 by 80 arena of newDummyScene,
// the critter on the spawn at (24,40) facing down and objects beside it,
// that plays its sounds to a. With peaceful every enemy is asleep.
func newFeedbackScene(t *testing.T, objects string, peaceful bool, a Audio) *Scene {
	t.Helper()
	load := mapsLoader(map[string][]byte{
		"arena": roomMap(6, 5, "arena", villageStart+objects, ``),
	})
	opts := []Option{WithEnemies([]combat.EnemyDef{slimeDef, beastDef}), WithAudio(a)}
	if peaceful {
		opts = append(opts, WithPeaceful())
	}
	s, err := NewScene(nil, load, "arena", opts...)
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	return s
}

// soundTicks updates s with each frame in turn and returns, for each tick on
// which a played sounds, "tick N: " and the sounds of that tick joined by
// "+", N counting from 1.
func soundTicks(t *testing.T, s *Scene, a *recordingAudio, frames ...engine.Frame) []string {
	t.Helper()
	var got []string
	for i, f := range frames {
		before := len(a.sounds)
		if err := s.Update(f); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if played := a.sounds[before:]; len(played) > 0 {
			got = append(got, fmt.Sprintf("tick %d: %s", i+1, strings.Join(played, "+")))
		}
	}
	return got
}

// swingFrames is a paw press and 20 more ticks, past the 15 a swing lasts.
var swingFrames = append([]engine.Frame{pawFrame}, repeat(20, standFrame)...)

func TestScene_APawThatSwingsPlaysTheSwingSoundOnceAndOneThatTalksPicksUpOrSleepsPlaysNone(t *testing.T) {
	// The critter starts at (24,40) facing down; whatever the paw acts on lies
	// in front of it.
	tests := []struct {
		name    string
		mapData []byte
		options []Option
		want    []string
	}{
		{
			name:    "nothing in front swings",
			mapData: roomMap(6, 5, "arena", villageStart, ``),
			want:    []string{"tick 1: swing"},
		},
		{
			name:    "villager in front talks",
			mapData: roomMap(6, 5, "arena", villageStart+`,`+pointNPC(2, "grandma_hedgehog", 192, 480), ``),
		},
		{
			name:    "item in front is picked up",
			mapData: roomMap(6, 5, "arena", villageStart+`,`+itemObject(5, 24, 60, "cookie"), ``),
			options: func() []Option {
				var rec pickupRecorder
				return []Option{WithItems(rec.shown, rec.picked)}
			}(),
		},
		{
			name:    "bed in front sleeps",
			mapData: propRoomMap(10, 6, villageStart, bedInFront),
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &recordingAudio{}
			load := mapsLoader(map[string][]byte{"arena": tt.mapData})
			s, err := NewScene(nil, load, "arena", append(tt.options, WithAudio(a))...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			if got := soundTicks(t, s, a, swingFrames...); !slices.Equal(got, tt.want) {
				t.Errorf("sounds played = %q; want %q", got, tt.want)
			}
		})
	}
}

func TestScene_ASwingHitPlaysTheHitSoundAndTheHitThatDefeatsAnEnemyPlaysThePoofWithIt(t *testing.T) {
	// The two-HP beast sleeps at (24,56), its hurt-box (19.2,43.2)-(28.8,52.8)
	// inside the box a swing down hits, (13,28)-(35,50), from the tick the
	// swing starts.
	a := &recordingAudio{}
	s := newFeedbackScene(t, `,`+enemyObject(2, 24, 56, "thistle_beast"), true, a)

	if got, want := soundTicks(t, s, a, swingFrames...), []string{"tick 1: swing+hit_pop"}; !slices.Equal(got, want) {
		t.Errorf("first swing, leaving the beast 1 HP: sounds %q; want %q", got, want)
	}
	if got, want := soundTicks(t, s, a, swingFrames...), []string{"tick 1: swing+hit_pop+poof"}; !slices.Equal(got, want) {
		t.Errorf("second swing, defeating the beast: sounds %q; want %q", got, want)
	}
}

func TestScene_TwoEnemiesHitBySameSwingOnTheSameTickPlayEachSoundOnce(t *testing.T) {
	// Both one-HP slimes have their hurt-boxes inside the swing box
	// (13,28)-(35,50): the one at (24,56) at (19.2,43.2)-(28.8,52.8), the one
	// at (34,52) at (29.2,39.2)-(38.8,48.8).
	a := &recordingAudio{}
	s := newFeedbackScene(t, `,`+enemyObject(2, 24, 56, "sulky_slime")+`,`+enemyObject(3, 34, 52, "sulky_slime"), true, a)
	slimes := slices.Clone(s.enemies)

	got := soundTicks(t, s, a, swingFrames...)

	for i, e := range slimes {
		if !e.Defeated() {
			t.Fatalf("slime %d not defeated; want the swing to hit both", i)
		}
	}
	if want := []string{"tick 1: swing+hit_pop+poof"}; !slices.Equal(got, want) {
		t.Errorf("sounds = %q; want %q, one of each", got, want)
	}
}

func TestScene_AHazardThatTakesAPetalPlaysTheOofOnceAndNothingWhileTheCritterIsInvulnerable(t *testing.T) {
	// The critter stands on the spawn at (24,40) with the slime at (33,40)
	// close enough to touch: its hop, from tick 37 to 67, takes a petal on
	// landing and keeps touching the critter in the invulnerability second
	// after it (see TestScene_ASlimeHopThatTakesAPetalPlaysTheHurtActionForOneSecondWithoutRestarting).
	a := &recordingAudio{}
	s := newFeedbackScene(t, `,`+enemyObject(2, 33, 40, "sulky_slime"), false, a)

	hits := 0
	for tick := 1; tick <= 100; tick++ {
		petals := s.health.Petals()
		before := len(a.sounds)
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		played := a.sounds[before:]
		var want []string
		if s.health.Petals() < petals {
			hits++
			want = []string{"hurt"}
		}
		if !slices.Equal(played, want) {
			t.Errorf("tick %d, %d petals left: sounds %q; want %q", tick, s.health.Petals(), played, want)
		}
	}
	if hits != 1 {
		t.Errorf("the slime took a petal on %d ticks; want exactly one", hits)
	}
}
