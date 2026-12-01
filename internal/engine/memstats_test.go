package engine

import (
	"testing"
	"time"
)

func TestMemSampler_AllocationsPerFrameAreTheMallocsBetweenSamplesOverTheFramesDrawn(t *testing.T) {
	start := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	tests := []struct {
		name    string
		frames  int
		mallocs uint64
		want    float64
	}{
		{"600 more mallocs over 60 frames read as 10 per frame", 60, 600, 10},
		{"no frame drawn since the last sample reads as 0, not a division by zero", 0, 600, 0},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var m memSampler
			m.add(start, 0, 0, 5000)
			for i := range tc.frames {
				m.frame(start.Add(time.Duration(i+1) * time.Second / 60))
			}

			m.add(start.Add(time.Second), 0, 0, 5000+tc.mallocs)

			if got := m.reading.allocsPerFrame; got != tc.want {
				t.Errorf("allocs per frame = %v, want %v", got, tc.want)
			}
		})
	}
}
