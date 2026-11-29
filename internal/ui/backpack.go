package ui

import (
	"github.com/hajimehoshi/ebiten/v2"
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
// Given a sticker book with WithStickers, it also has a sticker page, and two
// tabs in the header switch between the pages; it always opens on the quest
// page.
//
// Menu, a tap on the close button or a tap outside the panel closes it. A
// tap on a tab shows its page; any other tap inside the panel does nothing,
// so a child tapping at a picture does not lose the page. Paw, Move and
// Pointing are ignored.
type Backpack struct {
	rows []QuestPageRow
	text func(key string) string
	// book is the sticker page's content, and stickers its images by
	// species id; without a book there is no sticker page and no tabs.
	book     *StickerBook
	stickers map[string]*ebiten.Image
	// page is the page shown.
	page backpackPage
	// titleFace and rowFace draw the page title and the quest titles;
	// DrawUI sizes them to the unit.
	titleFace *text.GoTextFace
	rowFace   *text.GoTextFace
	done      bool
}

// backpackPage is one of the backpack's pages.
type backpackPage int

const (
	questPage backpackPage = iota
	stickerPage
)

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

// WithStickers gives the backpack its sticker page, showing book with the
// sticker images, by species id, such as those of assets.LoadStickerImages.
// A nil book adds no page. It returns b.
func (b *Backpack) WithStickers(book *StickerBook, images map[string]*ebiten.Image) *Backpack {
	b.book = book
	b.stickers = images
	return b
}

// Book returns the sticker page's book, and nil when the backpack has no
// sticker page.
func (b *Backpack) Book() *StickerBook {
	return b.book
}

// Title returns the title of the page shown.
func (b *Backpack) Title() string {
	if b.page == stickerPage {
		return b.text("ui.backpack.stickers")
	}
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

// layout places the backpack on a screen screenW by screenH screen pixels
// with unit screen pixels per CSS pixel: as LayoutTabbedBackpack gives with
// a sticker book, and as LayoutBackpack gives without one. Update and DrawUI
// both use it, so what is hit is what is drawn.
func (b *Backpack) layout(screenW, screenH, unit float64) BackpackLayout {
	if b.book != nil {
		return LayoutTabbedBackpack(screenW, screenH, unit, len(b.rows))
	}
	return LayoutBackpack(screenW, screenH, unit, len(b.rows))
}

// Update closes the backpack on Menu, or on a tap on the close button or
// outside the panel, and with a sticker book shows the page of a tapped tab;
// all are placed as layout gives for this frame's screen.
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
		l := b.layout(f.ScreenW, f.ScreenH, f.Unit)
		if b.book != nil {
			for i, page := range []backpackPage{questPage, stickerPage} {
				if l.Tabs[i].Contains(in.TapAt) {
					b.page = page
					return nil
				}
			}
		}
		if l.Close.Contains(in.TapAt) || !l.Panel.Contains(in.TapAt) {
			b.done = true
		}
	}
	return nil
}

// DrawWorld draws nothing; the backpack is all interface.
func (b *Backpack) DrawWorld(engine.Canvas) {}
