package engine

import (
	"fmt"
	"time"
)

// memSampleEvery is how often the debug overlay reads the runtime's memory
// statistics. Reading them stops the world, so it must not happen every frame.
const memSampleEvery = time.Second

// bytesPerMB turns bytes into the megabytes the overlay shows. It is a
// decimal megabyte, like the size budget of the browser bundle.
const bytesPerMB = 1e6

// memSample is the runtime's memory statistics at one moment, with the
// number of frames drawn by then.
type memSample struct {
	at        time.Time
	frames    uint64 // frames drawn so far
	heapInuse uint64 // bytes in heap spans in use
	sys       uint64 // bytes obtained from the system
	mallocs   uint64 // heap objects allocated so far
}

// memReading is what the debug overlay shows about memory.
type memReading struct {
	heapMB, sysMB float64
	// allocsPerFrame is the mean number of heap allocations per frame drawn
	// between the last two samples. It is 0 when no frame was drawn.
	allocsPerFrame float64
	// perFrameKnown is false until there are two samples to compare.
	perFrameKnown bool
}

// String gives the reading as one line of the debug overlay.
func (r memReading) String() string {
	if !r.perFrameKnown {
		return fmt.Sprintf("heap %.1f MB  sys %.1f MB  allocs/frame -", r.heapMB, r.sysMB)
	}
	return fmt.Sprintf("heap %.1f MB  sys %.1f MB  allocs/frame %.1f", r.heapMB, r.sysMB, r.allocsPerFrame)
}

// memSampler counts the frames drawn and turns samples of the runtime's
// memory statistics, taken once per second, into the overlay's memory line.
type memSampler struct {
	frames  uint64
	last    memSample
	sampled bool
	reading memReading
	// line is the reading as text, made again only when a sample is added,
	// so drawing the overlay does not format it every frame.
	line string
}

// frame counts one drawn frame at now and reports whether a new sample is
// due: none was taken yet, or a second has passed since the last one.
func (m *memSampler) frame(now time.Time) bool {
	m.frames++
	return !m.sampled || now.Sub(m.last.at) >= memSampleEvery
}

// add records the runtime's statistics read at now and refreshes the
// reading against the previous sample.
func (m *memSampler) add(now time.Time, heapInuse, sys, mallocs uint64) {
	s := memSample{at: now, frames: m.frames, heapInuse: heapInuse, sys: sys, mallocs: mallocs}
	r := memReading{
		heapMB: float64(heapInuse) / bytesPerMB,
		sysMB:  float64(sys) / bytesPerMB,
	}
	if m.sampled {
		r.perFrameKnown = true
		if frames := s.frames - m.last.frames; frames > 0 {
			r.allocsPerFrame = float64(s.mallocs-m.last.mallocs) / float64(frames)
		}
	}
	m.last, m.sampled, m.reading = s, true, r
	m.line = r.String()
}
