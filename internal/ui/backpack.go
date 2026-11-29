package ui

import (
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/quest"
)

// QuestPageRow is one started quest as the backpack's quest page shows it.
type QuestPageRow struct {
	// Quest is the quest's id.
	Quest string
	// Title is the quest's title in the page's language.
	Title string
	// Done is true on a finished quest; its row gets a checkmark.
	Done bool
	// Steps are the quest's steps, first to last, as pictures.
	Steps []QuestPageStep
}

// QuestPageStep is one step's picture on the quest page.
type QuestPageStep struct {
	// Icon is the step's icon name, such as "berry". The page draws a star
	// for a name it does not know.
	Icon string
	// Done is true on a finished step; its picture gets a checkmark.
	Done bool
}

// QuestPageRows returns one row per started quest in entries: active quests
// first, then done ones, each group in the order of entries (the quest log's
// definition order). Not-started quests get no row; a quest the player has
// not been given is not known to them yet. Titles are in lang, or the quest's
// id when its file has no title in lang.
func QuestPageRows(entries []quest.Entry, lang i18n.Lang) []QuestPageRow {
	rows := make([]QuestPageRow, 0, len(entries))
	for _, status := range []quest.Status{quest.Active, quest.Done} {
		for _, e := range entries {
			if e.Status != status {
				continue
			}
			d := e.Definition
			row := QuestPageRow{Quest: d.ID, Title: d.Title[string(lang)], Done: status == quest.Done}
			if row.Title == "" {
				row.Title = d.ID
			}
			row.Steps = make([]QuestPageStep, len(d.Steps))
			for i, s := range d.Steps {
				row.Steps[i] = QuestPageStep{Icon: s.Icon, Done: row.Done || i < e.Step}
			}
			rows = append(rows, row)
		}
	}
	return rows
}

// Backpack is the overlay that shows the backpack's quest page: a panel
// with the page title and one row per started quest, from QuestPageRows.
//
// Menu, a tap on the close button or a tap outside the panel closes it. A
// tap inside the panel does nothing, so a child tapping at a picture does not
// lose the page. Paw, Move and Pointing are ignored.
type Backpack struct {
	rows []QuestPageRow
	text func(key string) string
	// titleFace and rowFace draw the page title and the quest titles;
	// DrawUI sizes them to the unit.
	titleFace *text.GoTextFace
	rowFace   *text.GoTextFace
	done      bool
}

// A Backpack is an overlay on the scene stack.
var _ engine.Overlay = (*Backpack)(nil)

// NewBackpack returns the backpack overlay showing rows, from QuestPageRows.
// text looks up string-table keys, such as the page title
// "ui.backpack.quests", in the player's language. font is the game's font.
func NewBackpack(font *text.GoTextFaceSource, rows []QuestPageRow, text func(key string) string) *Backpack {
	return &Backpack{
		rows:      rows,
		text:      text,
		titleFace: engine.NewFace(font, backpackTitleSize, backpackTitleWeight),
		rowFace:   engine.NewFace(font, questTitleSize, questTitleWeight),
	}
}

// Title returns the page title.
func (b *Backpack) Title() string {
	return b.text("ui.backpack.quests")
}

// Rows returns the quest rows the page shows.
func (b *Backpack) Rows() []QuestPageRow {
	return b.rows
}

// Done reports whether the backpack has been closed.
func (b *Backpack) Done() bool {
	return b.done
}

// Update closes the backpack on Menu, or on a tap on the close button or
// outside the panel, placed as LayoutBackpack gives for this frame's screen.
func (b *Backpack) Update(f engine.Frame) error {
	if b.done {
		return nil
	}
	in := f.Input
	if in.Menu {
		b.done = true
		return nil
	}
	if in.Tap {
		l := LayoutBackpack(f.ScreenW, f.ScreenH, f.Unit, len(b.rows))
		if l.Close.Contains(in.TapAt) || !l.Panel.Contains(in.TapAt) {
			b.done = true
		}
	}
	return nil
}

// DrawWorld draws nothing; the backpack is all interface.
func (b *Backpack) DrawWorld(engine.Canvas) {}
