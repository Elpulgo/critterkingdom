package world

import "testing"

func TestBossStarRow_FiveEqualStarsSitSideBySideCentredAtTheTopOfTheView(t *testing.T) {
	// 240 view pixels is the narrowest view the engine shows; 480 the widest.
	// Five 14 px stars 4 px apart make a row 86 px wide.
	cases := []struct {
		name  string
		viewW float64
		left  float64 // where the first star starts: (viewW - 86) / 2
	}{
		{"narrowest view", 240, 77},
		{"widest view", 480, 197},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			row := bossStarRow(tc.viewW, 5)
			if len(row) != 5 {
				t.Fatalf("bossStarRow(%v, 5) has %d stars; want 5", tc.viewW, len(row))
			}
			if row[0].Min.X != tc.left || row[4].Max.X != tc.viewW-tc.left {
				t.Errorf("row spans X %v..%v; want %v..%v, centred in a view %v wide",
					row[0].Min.X, row[4].Max.X, tc.left, tc.viewW-tc.left, tc.viewW)
			}
			for i, r := range row {
				if size := r.Max.Sub(r.Min); size.X != 14 || size.Y != 14 {
					t.Errorf("star %d is %vx%v; want 14x14", i, size.X, size.Y)
				}
				if r.Min.Y != 4 {
					t.Errorf("star %d top = %v; want 4, at the top of the view", i, r.Min.Y)
				}
				if r.Min.X < 0 || r.Max.X > tc.viewW {
					t.Errorf("star %d spans X %v..%v; want it inside the view 0..%v", i, r.Min.X, r.Max.X, tc.viewW)
				}
				if i > 0 && r.Min.X < row[i-1].Max.X {
					t.Errorf("star %d starts at X %v, over star %d ending at %v", i, r.Min.X, i-1, row[i-1].Max.X)
				}
			}
		})
	}
}
