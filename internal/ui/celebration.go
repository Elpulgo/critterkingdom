package ui

import (
	"math/rand/v2"

	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
)

// celebrationLock is how long, in seconds, a new celebration ignores tap
// and paw, so a child still tapping through the villager's dialogue does
// not skip the fanfare before seeing it.
const celebrationLock = 0.6

// Celebration is the overlay shown when a quest is finished: a panel with
// "Well done!", the quest's title, the giver's happy face and name, and a
// picture of each part of the reward, under falling confetti.
//
// Tap or paw closes it, once it has been up for 0.6 seconds of ticks. Move,
// Menu and Pointing are ignored.
type Celebration struct {
	title   string
	giver   string
	rewards []string
	text    func(key string) string
	// headingFace, titleFace and nameFace draw the heading, the quest's
	// title and the giver's name; DrawUI sizes them to the unit.
	headingFace *text.GoTextFace
	titleFace   *text.GoTextFace
	nameFace    *text.GoTextFace
	confetti    *confetti
	// elapsed is the time it has been up, summed from Frame.DT.
	elapsed float64
	done    bool
}

// A Celebration is an overlay on the scene stack.
var _ engine.Overlay = (*Celebration)(nil)

// NewCelebration returns the celebration of the finished quest def. items
// is the item catalog, which gives the reward item's icon. The title is in
// lang, or the quest's id when its file has no title in lang. rng drives
// the confetti, so a seeded rng gives the same rain for the same ticks.
// text looks up string-table keys, such as the heading "ui.quest.done" and
// "npc.<giver>.name", in the player's language. font is the game's font.
func NewCelebration(font *text.GoTextFaceSource, def quest.Definition, items *inventory.Catalog, lang i18n.Lang, rng *rand.Rand, text func(key string) string) *Celebration {
	c := &Celebration{
		title:       def.Title[string(lang)],
		giver:       def.Giver,
		text:        text,
		headingFace: engine.NewFace(font, celebrationHeadingSize, celebrationHeadingWeight),
		titleFace:   engine.NewFace(font, questTitleSize, questTitleWeight),
		nameFace:    engine.NewFace(font, nameSize, nameWeight),
		confetti:    newConfetti(rng),
	}
	if c.title == "" {
		c.title = def.ID
	}
	// An item the catalog does not know is not handed out (the session
	// skips it), so it is not shown either.
	if id := def.Reward.Item; id != "" && items != nil {
		if it, ok := items.Item(id); ok {
			c.rewards = append(c.rewards, it.Icon)
		}
	}
	if def.Reward.Sticker != "" {
		c.rewards = append(c.rewards, "sticker")
	}
	return c
}

// Heading returns the heading over the panel, "Well done!" in English.
func (c *Celebration) Heading() string {
	return c.text("ui.quest.done")
}

// Title returns the finished quest's title.
func (c *Celebration) Title() string {
	return c.title
}

// Giver returns the id of the villager who gave the quest.
func (c *Celebration) Giver() string {
	return c.giver
}

// Name returns the giver's name.
func (c *Celebration) Name() string {
	return c.text("npc." + c.giver + ".name")
}

// Face returns the giver's portrait expression: always "happy".
func (c *Celebration) Face() string {
	return "happy"
}

// RewardIcons returns the icon names of the reward's parts, in the order
// they are drawn: the item's catalog icon, then "sticker", each only when
// the reward has that part.
func (c *Celebration) RewardIcons() []string {
	return c.rewards
}

// Done reports whether the celebration has been closed.
func (c *Celebration) Done() bool {
	return c.done
}

// Update closes the celebration on a tap or paw once it has been up for
// celebrationLock seconds, and moves the confetti on by the tick.
func (c *Celebration) Update(f engine.Frame) error {
	if c.done {
		return nil
	}
	if c.elapsed >= celebrationLock && (f.Input.Tap || f.Input.Paw) {
		c.done = true
		return nil
	}
	c.elapsed += f.DT
	c.confetti.update(f.DT)
	return nil
}

// DrawWorld draws nothing; the celebration is all interface.
func (c *Celebration) DrawWorld(engine.Canvas) {}
