package ui

import (
	"slices"
	"strconv"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/quest"
)

// TrackerRow is one active quest as the HUD tracker shows it: the current
// step's icon and, on a counted step, its counter.
type TrackerRow struct {
	// Quest is the quest's id.
	Quest string
	// Icon is the current step's icon name, such as "berry". DrawTracker
	// draws a star for a name it does not know.
	Icon string
	// Counter is "2/5" on a step that needs more than one, and empty
	// otherwise.
	Counter string
}

// TrackerRows returns one row per active quest in entries: main quests
// first, then the rest, each group in the order of entries (the quest log's
// definition order). Not-started and done quests get no row.
func TrackerRows(entries []quest.Entry) []TrackerRow {
	active := make([]quest.Entry, 0, len(entries))
	for _, e := range entries {
		if e.Status == quest.Active && e.Step < len(e.Definition.Steps) {
			active = append(active, e)
		}
	}
	slices.SortStableFunc(active, func(a, b quest.Entry) int {
		switch {
		case a.Definition.Main == b.Definition.Main:
			return 0
		case a.Definition.Main:
			return -1
		}
		return 1
	})
	rows := make([]TrackerRow, len(active))
	for i, e := range active {
		rows[i] = TrackerRow{Quest: e.Definition.ID, Icon: e.Definition.Steps[e.Step].Icon}
		if e.Of > 1 {
			rows[i].Counter = strconv.Itoa(e.Count) + "/" + strconv.Itoa(e.Of)
		}
	}
	return rows
}

// Tracker sizes, in CSS pixels; they are multiplied by the unit.
const (
	// trackerTextSize and trackerTextWeight are the counter's text.
	trackerTextSize   = 28
	trackerTextWeight = 700
	// trackerMargin is the gap between the rows and the screen's top and
	// left edges, trackerGap the gap between two rows.
	trackerMargin = 12
	trackerGap    = 8
	// trackerHeight is a row's height, trackerIcon the icon's diameter and
	// trackerPadding the gap between the row's edge and its icon or text.
	trackerHeight  = 56
	trackerIcon    = 40
	trackerPadding = 8
	trackerRadius  = trackerHeight / 2
)

// NewTrackerFace returns the face DrawTracker draws counters with, from the
// game's font.
func NewTrackerFace(font *text.GoTextFaceSource) *text.GoTextFace {
	return engine.NewFace(font, trackerTextSize, trackerTextWeight)
}

// AppendTrackerLayout appends to dst the rectangle DrawTracker draws each
// of rows in, in order, on a screen whose top-left corner is origin, and
// returns the extended slice. face, from NewTrackerFace, is resized to the
// unit, as DrawTracker does.
func AppendTrackerLayout(dst []geom.Rect, origin geom.Vec, unit float64, face *text.GoTextFace, rows []TrackerRow) []geom.Rect {
	u := unit
	if u <= 0 {
		u = 1
	}
	face.Size = trackerTextSize * u
	for i, row := range rows {
		dst = append(dst, trackerRowRect(origin, u, face, i, row))
	}
	return dst
}

// trackerRowRect returns the rectangle of row, the i-th row of the tracker,
// on a screen whose top-left corner is origin. face is already sized for u.
func trackerRowRect(origin geom.Vec, u float64, face *text.GoTextFace, i int, row TrackerRow) geom.Rect {
	left := origin.X + trackerMargin*u
	top := origin.Y + trackerMargin*u + float64(i)*(trackerHeight+trackerGap)*u
	w := (trackerPadding*2 + trackerIcon) * u
	if row.Counter != "" {
		w += trackerPadding*u + text.Advance(row.Counter, face)
	}
	return geom.Rect{Min: geom.Vec{X: left, Y: top}, Max: geom.Vec{X: left + w, Y: top + trackerHeight*u}}
}

// DrawTracker draws rows down the top-left corner of the screen, the first
// at the top, in the rectangles AppendTrackerLayout gives: each a cream pill
// with the step's icon and, when it has one, the counter beside it. face,
// from NewTrackerFace, is resized to the unit.
func DrawTracker(screen *ebiten.Image, ui engine.UI, face *text.GoTextFace, rows []TrackerRow) {
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	face.Size = trackerTextSize * u
	b := screen.Bounds()
	origin := geom.Vec{X: float64(b.Min.X), Y: float64(b.Min.Y)}
	for i, row := range rows {
		r := trackerRowRect(origin, u, face, i, row)
		left, top := r.Min.X, r.Min.Y
		fillRoundRect(screen, offset(r, shadowDrop*u), trackerRadius*u, dropShadow)
		fillRoundRect(screen, r, trackerRadius*u, panelCream)
		strokeRoundRect(screen, r, trackerRadius*u, cardOutline*u, warmTaupe)

		cy := top + trackerHeight*u/2
		iconX := left + (trackerPadding+trackerIcon/2)*u
		DrawIcon(screen, row.Icon, iconX, cy, trackerIcon*u/2, u)
		if row.Counter != "" {
			x := left + (trackerPadding*2+trackerIcon)*u
			engine.DrawText(screen, row.Counter, face, x, cy-engine.LineHeight(face)/2, text.AlignStart, cocoa)
		}
	}
}
