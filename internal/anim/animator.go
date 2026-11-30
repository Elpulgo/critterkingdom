package anim

import "math"

// BlendTime is how many seconds the animator takes to blend fully from idle
// to walk or back, so starting and stopping are soft.
const BlendTime = 0.1

// blendSnap is how close the walk weight must come to 0 or 1 to be taken as
// there, so floating-point steps like 1/60 s end the blend exactly.
const blendSnap = 1e-9

// Animator plays one character's idle and walk animations from frame times,
// and on top of them at most one action (swing, hurt or nap) whose time the
// caller sets. It reads no clock: the same sequence of Update and SetAction
// calls always gives the same poses.
type Animator struct {
	character  Character
	idleTime   float64 // seconds of idle played
	walkTime   float64 // seconds of walking played
	weight     float64 // walk's share of the pose, from 0 (idle) to 1 (walk)
	action     string  // the action animation's name, or "" for none
	actionTime float64 // seconds into the action
}

// NewAnimator returns an animator for the character, standing still at the
// start of its idle animation.
func NewAnimator(c Character) *Animator {
	return &Animator{character: c}
}

// Update advances the animations by dt seconds. Idle time always advances,
// walk time only while walking, and walk's weight moves linearly toward 1
// while walking and toward 0 while standing, taking BlendTime to cross.
func (a *Animator) Update(dt float64, walking bool) {
	a.idleTime += dt
	target := 0.0
	step := -dt / BlendTime
	if walking {
		a.walkTime += dt
		target = 1
		step = dt / BlendTime
	}
	a.weight = math.Min(1, math.Max(0, a.weight+step))
	if math.Abs(a.weight-target) < blendSnap {
		a.weight = target
	}
}

// SetAction makes Pose add the named action animation (AnimSwing, AnimHurt or
// AnimNap) at t seconds into it, until the next SetAction. The caller owns the
// action's timing: Update does not advance t. An empty name clears the
// action, and a name the character has no animation for adds nothing.
func (a *Animator) SetAction(name string, t float64) {
	a.action = name
	a.actionTime = t
}

// Pose returns where every part of the named view sits now, in drawing order
// (a view the character lacks falls back to down). Idle motions are scaled by
// 1 minus walk's weight and walk motions by walk's weight; each blink plays
// only while its animation's weight is at least half. The action set by
// SetAction, if any, is added on top at full weight. Mirroring is left to the
// caller. The poses are a new slice; see AppendPose to reuse one.
func (a *Animator) Pose(view string) []PartPose {
	v := a.character.Layout.View(view)
	return a.AppendPose(make([]PartPose, 0, len(v.Parts)), view)
}

// AppendPose appends the poses Pose returns for the named view to dst and
// returns the extended slice, as the strconv Append functions do. Each pose
// appended is written in full, so whatever dst's backing array held before
// carries nothing over. With enough spare capacity in dst it allocates
// nothing, so a caller that poses every frame can pass the same buffer back
// as buf[:0].
func (a *Animator) AppendPose(dst []PartPose, view string) []PartPose {
	start := len(dst)
	dst = appendRestPoses(dst, a.character.Layout.View(view))
	poses := dst[start:]
	a.character.Idle.addTo(poses, a.idleTime, 1-a.weight)
	a.character.Walk.addTo(poses, a.walkTime, a.weight)
	a.character.action(a.action).addTo(poses, a.actionTime, 1)
	return dst
}
