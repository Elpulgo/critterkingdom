package world

import (
	"fmt"
	"math"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/entity"
	"github.com/Elpulgo/critterkingdom/internal/geom"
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

// burstsUnderWay returns the kind and position of each burst under way in s,
// with their ages left out.
func burstsUnderWay(s *Scene) []burst {
	out := make([]burst, 0, len(s.fx.bursts))
	for _, b := range s.fx.bursts {
		out = append(out, burst{kind: b.kind, pos: b.pos})
	}
	return out
}

func TestScene_ASwingHitPopsOnTheEnemyAndTheHitThatDefeatsItAlsoPoofsWhereItStood(t *testing.T) {
	// The enemy sleeps at (24,56), inside the swing down from the spawn. Its
	// sprite box is (16,40)-(32,56) and its hurt-box (19.2,43.2)-(28.8,52.8),
	// both centred on (24,48).
	tests := []struct {
		name  string
		enemy string
		want  []burst
	}{
		{
			name:  "a hit that leaves the two-HP beast standing pops and does not poof",
			enemy: "thistle_beast",
			want:  []burst{{kind: burstPop, pos: geom.Vec{X: 24, Y: 48}}},
		},
		{
			name:  "the hit that defeats the one-HP slime pops and poofs",
			enemy: "sulky_slime",
			want: []burst{
				{kind: burstPop, pos: geom.Vec{X: 24, Y: 48}},
				{kind: burstPoof, pos: geom.Vec{X: 24, Y: 48}},
			},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := newFeedbackScene(t, `,`+enemyObject(2, 24, 56, tt.enemy), true, nil)

			if err := s.Update(pawFrame); err != nil {
				t.Fatalf("Update: %v", err)
			}

			if got := burstsUnderWay(s); !slices.Equal(got, tt.want) {
				t.Errorf("bursts after the swing lands = %+v; want %+v", got, tt.want)
			}
		})
	}
}

func TestScene_AHazardThatTakesAPetalPopsOnTheCritter(t *testing.T) {
	// The critter stands on the spawn at (24,40), its hurt-box
	// (19.2,27.2)-(28.8,36.8) centred on (24,32); the slime at (33,40) hops
	// onto it.
	s := newFeedbackScene(t, `,`+enemyObject(2, 33, 40, "sulky_slime"), false, nil)

	petals := s.health.Petals()
	for tick := 1; s.health.Petals() == petals; tick++ {
		if tick > 100 {
			t.Fatal("no petal taken in 100 ticks")
		}
		if got := burstsUnderWay(s); len(got) != 0 {
			t.Fatalf("tick %d, before any hit: bursts %+v; want none", tick, got)
		}
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}

	want := []burst{{kind: burstPop, pos: geom.Vec{X: 24, Y: 32}}}
	if got := burstsUnderWay(s); !slices.Equal(got, want) {
		t.Errorf("bursts on the tick the petal is taken = %+v; want %+v", got, want)
	}
}

func TestScene_ChangingMapLeavesNoPopOrPoofBehind(t *testing.T) {
	// The one-HP slime sleeps at (24,56), inside the swing down from the spawn
	// at (24,40); a warp covers (32,32)-(48,48) east of the spawn. The poof
	// lasts 36 ticks, longer than the 15-tick swing and the 7 ticks of
	// walking into the warp.
	load := mapsLoader(map[string][]byte{
		"arena":  roomMap(6, 5, "arena", villageStart+`,`+enemyObject(2, 24, 56, "sulky_slime")+`,`+warpObject(3, 2, 2, "meadow", "from_village"), ``),
		"meadow": roomMap(6, 4, "meadow", caveObjects, ``),
	})
	s, err := NewScene(nil, load, "arena", WithEnemies([]combat.EnemyDef{slimeDef}), WithPeaceful())
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}
	for _, f := range swingFrames[:16] {
		if err := s.Update(f); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}

	east := walkFrame(geom.Vec{X: 1})
	for tick := 1; s.mapName == "arena"; tick++ {
		if tick > 30 {
			t.Fatalf("still on the arena at %v after 30 ticks walking east", s.player.Pos)
		}
		if len(s.fx.bursts) == 0 {
			t.Fatalf("walking tick %d, still on the arena: the poof is over; want it under way when the map changes", tick)
		}
		if err := s.Update(east); err != nil {
			t.Fatalf("Update: %v", err)
		}
	}

	if got := burstsUnderWay(s); len(got) != 0 {
		t.Errorf("bursts on the meadow = %+v; want none", got)
	}
}

// worldState is what a hitstop holds still: the game clock, the critter's
// feet and swing, and where each enemy stands.
type worldState struct {
	clock    time.Duration
	feet     geom.Vec
	swinging bool
	progress float64
	enemies  []geom.Vec
}

// stateOf returns the world state of s, with the enemies of enemies, which
// may have left s.
func stateOf(s *Scene, enemies []*entity.Enemy) worldState {
	st := worldState{
		clock:    s.now(),
		feet:     s.player.Pos,
		swinging: s.player.Swinging(),
		progress: s.player.SwingProgress(),
	}
	for _, e := range enemies {
		st.enemies = append(st.enemies, e.Pos)
	}
	return st
}

func TestScene_ALandedSwingHoldsTheWorldForThreeTicksWhileThePopKeepsAgeing(t *testing.T) {
	// One swing down from the spawn at (24,40) hits both the one-HP slime at
	// (24,56), which is defeated and runs off, and the two-HP beast at
	// (34,52), which sleeps on with 1 HP.
	a := &recordingAudio{}
	s := newFeedbackScene(t, `,`+enemyObject(2, 24, 56, "sulky_slime")+`,`+enemyObject(3, 34, 52, "thistle_beast"), true, a)
	enemies := slices.Clone(s.enemies)

	if err := s.Update(pawFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
	if len(s.fx.bursts) == 0 {
		t.Fatal("no pop after the swing; want the swing to land")
	}
	landed := stateOf(s, enemies)
	ticksBefore := len(a.ticks)

	for tick := 2; tick <= 4; tick++ {
		if err := s.Update(standFrame); err != nil {
			t.Fatalf("Update: %v", err)
		}
		if got := stateOf(s, enemies); !reflect.DeepEqual(got, landed) {
			t.Errorf("tick %d, in the hitstop: world %+v; want it held at %+v", tick, got, landed)
		}
		wantAge := float64(tick-1) / 60
		if got := s.fx.bursts[0].age; math.Abs(got-wantAge) > 1e-9 {
			t.Errorf("tick %d, in the hitstop: pop age %v; want %v", tick, got, wantAge)
		}
	}
	if got, want := a.ticks[ticksBefore:], []audioTick{{1.0 / 60, false}, {1.0 / 60, false}, {1.0 / 60, false}}; !slices.Equal(got, want) {
		t.Errorf("audio ticks in the hitstop = %v; want %v", got, want)
	}

	if err := s.Update(standFrame); err != nil {
		t.Fatalf("Update: %v", err)
	}
	moved := stateOf(s, enemies)
	if moved.clock <= landed.clock {
		t.Errorf("tick 5, after the hitstop: clock %v; want past %v", moved.clock, landed.clock)
	}
	if moved.progress <= landed.progress {
		t.Errorf("tick 5, after the hitstop: swing progress %v; want past %v", moved.progress, landed.progress)
	}
	if moved.enemies[0] == landed.enemies[0] {
		t.Errorf("tick 5, after the hitstop: the defeated slime still at %v; want it running off", moved.enemies[0])
	}

	// The swing lasts its 15 ticks of game time: started on tick 1, it is
	// still under way on tick 17 and over on tick 18.
	update(t, s, standFrame, 12)
	if !s.player.Swinging() {
		t.Fatal("tick 17: swing over; want it under way for 15 ticks besides the hitstop")
	}
	update(t, s, standFrame, 1)
	if s.player.Swinging() {
		t.Error("tick 18: swing still under way; want it over after 15 ticks besides the hitstop")
	}
}

func TestScene_AMissedSwingAndAHitOnTheCritterDoNotHoldTheWorld(t *testing.T) {
	tests := []struct {
		name    string
		objects string
		// until updates the scene up to and including the tick of the swing
		// or hit.
		until func(t *testing.T, s *Scene)
	}{
		{
			name: "a swing at nothing",
			until: func(t *testing.T, s *Scene) {
				update(t, s, pawFrame, 1)
				if !s.player.Swinging() {
					t.Fatal("no swing started")
				}
			},
		},
		{
			// The slime at (33,40) hops onto the critter on the spawn at
			// (24,40) and takes a petal.
			name:    "a hazard taking a petal",
			objects: `,` + enemyObject(2, 33, 40, "sulky_slime"),
			until: func(t *testing.T, s *Scene) {
				petals := s.health.Petals()
				for tick := 1; s.health.Petals() == petals; tick++ {
					if tick > 100 {
						t.Fatal("no petal taken in 100 ticks")
					}
					update(t, s, standFrame, 1)
				}
			},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := newFeedbackScene(t, tt.objects, false, nil)
			tt.until(t, s)

			for tick := 1; tick <= 3; tick++ {
				before := s.now()
				update(t, s, standFrame, 1)
				if got := s.now(); got <= before {
					t.Errorf("tick %d after: clock %v; want past %v", tick, got, before)
				}
			}
		})
	}
}

func TestScene_APawPressedDuringTheHitstopIsActedOnInTheFirstTickAfterIt(t *testing.T) {
	// Grandma stands 20 px in front of the critter, at (24,60). Tapping the
	// slime at (34,52), at (38,44) beside grandma's tap box, swings at it
	// and hits it on that tick; the paw pressed on the next tick, in the
	// hitstop, talks to grandma once the hitstop is over.
	s := newFeedbackScene(t, `,`+pointNPC(2, "grandma_hedgehog", 192, 480)+`,`+enemyObject(3, 34, 52, "sulky_slime"), true, nil)
	update(t, s, standFrame, 1)
	slime := s.enemies[0]

	run(t, s, pointFrame(true, geom.Vec{X: 38, Y: 44}.Sub(s.camera)))
	if !slime.Defeated() {
		t.Fatal("the tapped slime was not hit")
	}

	if got := run(t, s, pawFrame, standFrame, standFrame); got != 0 {
		t.Errorf("interactions in the hitstop = %d; want none", got)
	}
	if got := run(t, s, standFrame); got != 1 {
		t.Errorf("interactions on the first tick after the hitstop = %d; want the paw's one", got)
	}
}

func TestScene_NeitherBeingHitNorLandingASwingShakesTheCamera(t *testing.T) {
	// A 32 by 32 view on the 96 by 80 arena leaves the camera room to move
	// on both axes: following the critter's body at (24,32), above its feet
	// on the spawn at (24,40), it sits at (8,16), away from every edge.
	view := engine.View{Scale: 1, W: 32, H: 32}
	stand := engine.Frame{View: view, DT: 1.0 / 60}
	paw := engine.Frame{Input: engine.Input{Paw: true}, View: view, DT: 1.0 / 60}
	tests := []struct {
		name     string
		objects  string
		peaceful bool
		frame    engine.Frame
		// done reports whether the tick just run was the one of the hit.
		done func(s *Scene, petals int) bool
	}{
		{
			// The slime at (33,40) hops onto the critter standing on the
			// spawn and takes a petal.
			name:    "a hazard taking a petal from the critter standing still",
			objects: `,` + enemyObject(2, 33, 40, "sulky_slime"),
			frame:   stand,
			done:    func(s *Scene, petals int) bool { return s.health.Petals() < petals },
		},
		{
			// The beast sleeping at (24,56) is inside the swing down from
			// the spawn, which lands on the tick of the paw press.
			name:     "a swing landing on an enemy",
			objects:  `,` + enemyObject(2, 24, 56, "thistle_beast"),
			peaceful: true,
			frame:    paw,
			done:     func(s *Scene, petals int) bool { return len(s.fx.bursts) > 0 },
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := newFeedbackScene(t, tt.objects, tt.peaceful, nil)
			update(t, s, stand, 1)
			want := geom.Vec{X: 8, Y: 16}
			if s.camera != want {
				t.Fatalf("camera before the hit = %v; want %v", s.camera, want)
			}

			for tick := 1; ; tick++ {
				if tick > 100 {
					t.Fatal("no hit in 100 ticks")
				}
				petals := s.health.Petals()
				update(t, s, tt.frame, 1)
				if tt.done(s, petals) {
					break
				}
				if s.camera != want {
					t.Fatalf("tick %d, before the hit: camera %v; want %v", tick, s.camera, want)
				}
			}

			if s.camera != want {
				t.Errorf("camera on the tick of the hit = %v; want it still at %v", s.camera, want)
			}
		})
	}
}

// burstsStartedWhile updates s with f for as long as more reports true, and
// returns the kind and position of every burst started on those ticks, in
// the order they started. A burst starts with age 0 on its tick, as the
// bursts already under way are aged before anything new is added.
func burstsStartedWhile(t *testing.T, s *Scene, f engine.Frame, more func() bool) []burst {
	t.Helper()
	var got []burst
	for tick := 0; more(); tick++ {
		if tick == 600 {
			t.Fatal("still updating after 600 ticks")
		}
		if err := s.Update(f); err != nil {
			t.Fatalf("Update: %v", err)
		}
		for _, b := range s.fx.bursts {
			if b.age == 0 {
				got = append(got, burst{kind: b.kind, pos: b.pos})
			}
		}
	}
	return got
}

// forTicks returns a condition for burstsStartedWhile that holds n times.
func forTicks(n int) func() bool {
	return func() bool {
		n--
		return n >= 0
	}
}

func TestScene_PickingUpAnItemSparklesOnceWhereItLayAndAnItemNotPickedUpDoesNot(t *testing.T) {
	// The critter starts at (24,40) facing down and stands, or paws once, for
	// a second, longer than the half second a sparkle burst lasts.
	alwaysShown := WithItems(func(string, ItemSpawn) bool { return true }, func(string, ItemSpawn) {})
	tests := []struct {
		name  string
		item  string
		opts  []Option
		first engine.Frame
		want  []burst
	}{
		{
			// The sink keeps showing the berry, but it is taken for the visit.
			name:  "a berry underfoot, still shown after it is taken, sparkles once",
			item:  itemObject(5, 28, 40, "berry"),
			opts:  []Option{alwaysShown},
			first: standFrame,
			want:  []burst{{kind: burstSparkle, pos: geom.Vec{X: 28, Y: 40}}},
		},
		{
			name:  "a cookie pawed 20 px in front sparkles where it lay",
			item:  itemObject(5, 24, 60, "cookie"),
			opts:  []Option{alwaysShown},
			first: pawFrame,
			want:  []burst{{kind: burstSparkle, pos: geom.Vec{X: 24, Y: 60}}},
		},
		{
			name:  "a berry underfoot the sink does not show",
			item:  itemObject(5, 28, 40, "berry"),
			opts:  []Option{WithItems(func(string, ItemSpawn) bool { return false }, func(string, ItemSpawn) {})},
			first: standFrame,
		},
		{
			// 16 px east, twice entity.PickupReach.
			name:  "a berry out of reach",
			item:  itemObject(5, 40, 40, "berry"),
			opts:  []Option{alwaysShown},
			first: standFrame,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			load := mapsLoader(map[string][]byte{
				"arena": roomMap(6, 5, "arena", villageStart+`,`+tt.item, ``),
			})
			s, err := NewScene(nil, load, "arena", tt.opts...)
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}

			got := burstsStartedWhile(t, s, tt.first, forTicks(1))
			got = append(got, burstsStartedWhile(t, s, standFrame, forTicks(60))...)

			if !slices.Equal(got, tt.want) {
				t.Errorf("bursts started = %+v; want %+v", got, tt.want)
			}
		})
	}
}

func TestScene_AnItemALiftedPotLeftSparklesWhereItLayAndAHeartSendsUpHeartsInstead(t *testing.T) {
	// The middle of the pot's cell, where what it holds lies, is (56,24).
	// The critter walks over it to x 80 and back to x 44.
	tests := []struct {
		holds string
		want  []burst
	}{
		{"key", []burst{{kind: burstSparkle, pos: geom.Vec{X: 56, Y: 24}}}},
		{"heart", []burst{{kind: burstHearts, pos: geom.Vec{X: 56, Y: 24}}}},
	}
	for _, tt := range tests {
		t.Run(tt.holds, func(t *testing.T) {
			var rec pickupRecorder
			s, err := NewScene(nil, potRoom(tt.holds), "room", WithItems(rec.shown, rec.picked))
			if err != nil {
				t.Fatalf("NewScene: %v", err)
			}
			s.health.Hit(1)

			liftPot(t, s, geom.Vec{X: 1})
			got := burstsStartedWhile(t, s, walkFrame(geom.Vec{X: 1}), func() bool { return s.player.Pos.X < 80 })
			got = append(got, burstsStartedWhile(t, s, walkFrame(geom.Vec{X: -1}), func() bool { return s.player.Pos.X > 44 })...)

			if !slices.Equal(got, tt.want) {
				t.Errorf("bursts started walking over the %s and back = %+v; want %+v", tt.holds, got, tt.want)
			}
		})
	}
}

func TestScene_FeedingTheHungryBossSendsUpHeartsAndSparklesOnItOnce(t *testing.T) {
	// The critter spawns at (24,40), on top of the Grub at (28,40), hungry
	// in Peaceful mode. The Grub's sprite box is (12,8)-(44,40) and its
	// hurt-box shrinks it evenly, so both are centred on (28,24).
	load := mapsLoader(map[string][]byte{
		"arena": roomMap(8, 4, "arena", villageStart+`,`+bossObject(2, 28, 40, "grumbling_grub"), ``),
	})
	s, err := NewScene(nil, load, "arena", WithPeaceful())
	if err != nil {
		t.Fatalf("NewScene: %v", err)
	}

	fed := burstsStartedWhile(t, s, pawFrame, forTicks(1))
	// A second's more paw presses at the befriended Grub.
	var later []burst
	for range 30 {
		later = append(later, burstsStartedWhile(t, s, pawFrame, forTicks(1))...)
		later = append(later, burstsStartedWhile(t, s, standFrame, forTicks(1))...)
	}

	want := []burst{
		{kind: burstHearts, pos: geom.Vec{X: 28, Y: 24}},
		{kind: burstSparkle, pos: geom.Vec{X: 28, Y: 24}},
	}
	if !s.Boss().Friend() {
		t.Fatal("the Grub is not a friend after the paw")
	}
	if !slices.Equal(fed, want) {
		t.Errorf("bursts started on the paw that befriends the Grub = %+v; want %+v", fed, want)
	}
	if len(later) != 0 {
		t.Errorf("bursts started by paws at the befriended Grub = %+v; want none", later)
	}
}

func TestScene_APawBesideABossThatIsNotHungrySendsUpNoHeartsOrSparkles(t *testing.T) {
	s, _ := newGrubRoomScene(t)
	s.player.Place(s.Boss().Pos.Add(geom.Vec{Y: 16}))

	got := burstsStartedWhile(t, s, pawFrame, forTicks(1))

	if s.Boss().Friend() {
		t.Fatal("the Grub with all its stars became a friend")
	}
	for _, b := range got {
		if b.kind == burstHearts || b.kind == burstSparkle {
			t.Errorf("bursts started = %+v; want no hearts or sparkles beside a Grub that still has its stars", got)
			break
		}
	}
}
