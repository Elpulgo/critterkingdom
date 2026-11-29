package world

// transitionTime is how many seconds the old picture takes to fade out over
// the new one after a warp.
const transitionTime = 0.4

// transitionDone is how close to the end of the fade counts as the end, so
// that ticks whose lengths add up to transitionTime with a rounding error
// still finish it.
const transitionDone = 1e-9

// transition is the timing of a crossfade: how opaque the old picture drawn
// over the new world is. It is driven only by the time it is aged by.
type transition struct {
	left float64 // seconds of the fade left
}

// start starts the fade over, with the old picture fully opaque.
func (t *transition) start() {
	t.left = transitionTime
}

// update ages the fade by dt seconds.
func (t *transition) update(dt float64) {
	if dt <= 0 {
		return
	}
	t.left -= dt
	if t.left < transitionDone {
		t.left = 0
	}
}

// alpha returns how opaque the old picture is, from 1 on start to 0 once
// transitionTime has passed, eased with smoothstep so it leaves and lands
// softly. It is 0 before the first start.
func (t *transition) alpha() float64 {
	if t.left <= 0 {
		return 0
	}
	x := t.left / transitionTime
	return x * x * (3 - 2*x)
}
