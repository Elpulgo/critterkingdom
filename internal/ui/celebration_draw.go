package ui

import (
	"math"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"
	"github.com/hajimehoshi/ebiten/v2/vector"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/geom"
)

// Sizes of the celebration's drawing, in CSS pixels; they are multiplied by
// the unit.
const (
	// celebrationHeadingSize and celebrationHeadingWeight are the "Well
	// done!" heading.
	celebrationHeadingSize   = 36
	celebrationHeadingWeight = 700
	// celebrationMargin is the least gap between the panel and the screen's
	// edges, and celebrationMaxWidth and celebrationMaxHeight the panel's
	// largest size.
	celebrationMargin    = 12
	celebrationMaxWidth  = 520
	celebrationMaxHeight = 320
	// celebrationPadding is the gap inside the panel around its contents.
	celebrationPadding = 16
	// celebrationHeading and celebrationTitle are the heights of the
	// heading's and the quest title's rows, celebrationGap the gap between
	// the title and the portrait and rewards under it.
	celebrationHeading = 48
	celebrationTitle   = 32
	celebrationGap     = 8
	// celebrationPortrait is the portrait card's largest side and
	// celebrationName the row under it for the giver's name.
	celebrationPortrait = 120
	celebrationName     = 30
	// rewardIcon is a reward picture's diameter, on a white disc
	// rewardDisc across, and rewardGap the gap between two discs.
	rewardIcon = 60
	rewardDisc = 80
	rewardGap  = 16
)

// celebrationLayout is where the parts of the celebration go, in screen
// pixels.
type celebrationLayout struct {
	panel    geom.Rect
	heading  geom.Rect
	title    geom.Rect
	portrait geom.Rect
	name     geom.Rect
	// rewards are the centres of the reward discs, left to right.
	rewards []geom.Vec
}

// layoutCelebration places the celebration's panel, centred on a screen
// screenW by screenH screen pixels, with unit screen pixels per CSS pixel
// and room for rewards reward pictures. The portrait and its name fill the
// left half of the space under the title, the rewards the right half.
func layoutCelebration(screenW, screenH, u float64, rewards int) celebrationLayout {
	w := math.Min(screenW-2*celebrationMargin*u, celebrationMaxWidth*u)
	h := math.Min(screenH-2*celebrationMargin*u, celebrationMaxHeight*u)
	panel := geom.Rect{Min: geom.Vec{X: (screenW - w) / 2, Y: (screenH - h) / 2}}
	panel.Max = geom.Vec{X: panel.Min.X + w, Y: panel.Min.Y + h}
	inner := panel.Inset(celebrationPadding * u)

	l := celebrationLayout{panel: panel}
	l.heading = geom.Rect{Min: inner.Min, Max: geom.Vec{X: inner.Max.X, Y: inner.Min.Y + celebrationHeading*u}}
	l.title = geom.Rect{
		Min: geom.Vec{X: inner.Min.X, Y: l.heading.Max.Y},
		Max: geom.Vec{X: inner.Max.X, Y: l.heading.Max.Y + celebrationTitle*u},
	}
	body := geom.Rect{Min: geom.Vec{X: inner.Min.X, Y: l.title.Max.Y + celebrationGap*u}, Max: inner.Max}
	midX := (body.Min.X + body.Max.X) / 2
	midY := (body.Min.Y + body.Max.Y) / 2

	side := math.Max(0, math.Min(celebrationPortrait*u, body.Max.Y-body.Min.Y-celebrationName*u))
	portraitX := (body.Min.X + midX) / 2
	top := midY - (side+celebrationName*u)/2
	l.portrait = geom.Rect{
		Min: geom.Vec{X: portraitX - side/2, Y: top},
		Max: geom.Vec{X: portraitX + side/2, Y: top + side},
	}
	l.name = geom.Rect{
		Min: geom.Vec{X: body.Min.X, Y: l.portrait.Max.Y},
		Max: geom.Vec{X: midX, Y: l.portrait.Max.Y + celebrationName*u},
	}

	rewardsX := (midX + body.Max.X) / 2
	span := float64(rewards)*rewardDisc*u + float64(max(rewards-1, 0))*rewardGap*u
	x := rewardsX - span/2 + rewardDisc*u/2
	for range rewards {
		l.rewards = append(l.rewards, geom.Vec{X: x, Y: (l.portrait.Min.Y + l.portrait.Max.Y) / 2})
		x += (rewardDisc + rewardGap) * u
	}
	return l
}

// DrawUI draws the celebration at the places layoutCelebration gives: the
// world dimmed, the panel with the heading, the quest's title, the giver's
// happy portrait and name, and a white disc with each reward's picture, and
// the confetti falling over it all.
func (c *Celebration) DrawUI(screen *ebiten.Image, ui engine.UI) {
	if c.done {
		return
	}
	u := ui.Unit
	if u <= 0 {
		u = 1
	}
	sb := screen.Bounds()
	l := layoutCelebration(float64(sb.Dx()), float64(sb.Dy()), u, len(c.rewards))

	vector.FillRect(screen, float32(sb.Min.X), float32(sb.Min.Y), float32(sb.Dx()), float32(sb.Dy()), backdrop, false)
	fillRoundRect(screen, offset(l.panel, shadowDrop*u), panelRadius*u, dropShadow)
	fillRoundRect(screen, l.panel, panelRadius*u, panelCream)
	strokeRoundRect(screen, l.panel, panelRadius*u, panelOutline*u, warmTaupe)

	c.headingFace.Size = celebrationHeadingSize * u
	drawCentred(screen, c.Heading(), c.headingFace, l.heading)
	c.titleFace.Size = questTitleSize * u
	drawCentred(screen, c.Title(), c.titleFace, l.title)

	fillRoundRect(screen, l.portrait, cardRadius*u, portraitPeach)
	strokeRoundRect(screen, l.portrait, cardRadius*u, cardOutline*u, warmTaupe)
	drawHead(screen, l.portrait, c.Face())
	c.nameFace.Size = nameSize * u
	drawCentred(screen, c.Name(), c.nameFace, l.name)

	for i, p := range l.rewards {
		vector.FillCircle(screen, float32(p.X), float32(p.Y+shadowDrop*u), float32(rewardDisc*u/2), dropShadow, true)
		vector.FillCircle(screen, float32(p.X), float32(p.Y), float32(rewardDisc*u/2), white, true)
		vector.StrokeCircle(screen, float32(p.X), float32(p.Y), float32((rewardDisc-cardOutline)*u/2), float32(cardOutline*u), warmTaupe, true)
		DrawIcon(screen, c.rewards[i], p.X, p.Y, rewardIcon*u/2, u)
	}

	c.confetti.draw(screen, u)
}

// drawCentred draws s in face centred in r, shrunk to fit when it is wider
// than r. It changes face's size for that.
func drawCentred(screen *ebiten.Image, s string, face *text.GoTextFace, r geom.Rect) {
	width := r.Max.X - r.Min.X
	if w := text.Advance(s, face); w > width && width > 0 {
		face.Size *= width / w
	}
	top := r.Min.Y + (r.Max.Y-r.Min.Y-engine.LineHeight(face))/2
	engine.DrawText(screen, s, face, (r.Min.X+r.Max.X)/2, top, text.AlignCenter, cocoa)
}
