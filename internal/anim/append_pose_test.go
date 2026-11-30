package anim_test

import (
	"reflect"
	"testing"

	"github.com/Elpulgo/critterkingdom/internal/anim"
)

func TestAppendPose_PosingIntoAReusedBufferGivesThePoseAndAllocatesNothing(t *testing.T) {
	a := newTestAnimator(t)
	for range 5 {
		a.Update(0.0625, true)
	}
	a.SetAction(anim.AnimSwing, 0.125)
	c := parseTwoView(t, `{"sprite": "test/two", "animations": {"idle": [],
		"walk": [{"motion": "bob", "size": 1, "period": 0.3}]}}`)
	down := c.Layout.View(anim.ViewDown)

	cases := []struct {
		name   string
		pose   func() []anim.PartPose
		append func(dst []anim.PartPose) []anim.PartPose
	}{
		{
			name:   "an animator mid-walk",
			pose:   func() []anim.PartPose { return a.Pose(anim.ViewDown) },
			append: func(dst []anim.PartPose) []anim.PartPose { return a.AppendPose(dst, anim.ViewDown) },
		},
		{
			name:   "one animation at a time",
			pose:   func() []anim.PartPose { return c.Walk.Pose(down, 0.15) },
			append: func(dst []anim.PartPose) []anim.PartPose { return c.Walk.AppendPose(dst, down, 0.15) },
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			buf := make([]anim.PartPose, 0, 8)
			want := tc.pose()
			if got := tc.append(buf[:0]); !reflect.DeepEqual(got, want) {
				t.Errorf("AppendPose = %+v, want Pose's %+v", got, want)
			}
			allocs := testing.AllocsPerRun(100, func() {
				buf = tc.append(buf[:0])
			})
			if allocs != 0 {
				t.Errorf("AppendPose into a buffer of capacity 8 allocated %v times per call, want 0", allocs)
			}
		})
	}
}

func TestAppendPose_ABufferThatHeldAnotherCharactersPosesCarriesNothingOver(t *testing.T) {
	// The first character walks mid-swing, and the drawing code mirrors and
	// flashes its poses in place, as the world does for a critter facing
	// left that was just hit.
	first := newTestAnimator(t)
	for range 5 {
		first.Update(0.0625, true)
	}
	buf := first.AppendPose(make([]anim.PartPose, 0, 8), anim.ViewDown)
	for i := range buf {
		buf[i].Mirrored = true
		buf[i].Flash = 1
	}

	second := parseTwoView(t, `{"sprite": "test/two", "animations": {"idle": [],
		"walk": [{"motion": "bob", "parts": ["eyes"], "size": 1, "period": 0.3}]}}`)
	down := second.Layout.View(anim.ViewDown)

	got := second.Walk.AppendPose(buf[:0], down, 0.15)
	want := second.Walk.Pose(down, 0.15)
	if !reflect.DeepEqual(got, want) {
		t.Errorf("posing the second character into the first's buffer = %+v, want %+v", got, want)
	}
}
