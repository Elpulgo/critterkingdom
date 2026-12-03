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
// Given a sticker book with WithStickers, it also has a sticker page and a
// hat page, and three tabs in the header switch between the pages; it always
// opens on the quest page. The hat page shows the hats given with WithHats,
// as HatEntry describes.
//
// On the sticker page a tap on a sticker opens its view. A befriended
// critter's detail view shows its sticker, name, habitat, favourite snack and
// fun fact, and reads the name and the fact aloud through the Speaker given
// with WithSpeaker; a silhouette's hint view shows the dark sticker, the
// ui.sticker.unknown string for the name, the habitat and the snack's icon,
// and reads nothing. Menu or the back button returns from either view to the
// grid. Given a chooser with WithChooser, a detail view also has the
// companion button: on the current companion it reports choose("") and
// otherwise choose with the critter's id; a hint view has no button. The
// grid marks the companion's sticker with a heart.
//
// On the hat page a tap on a hat wears it and a tap on the worn hat takes it
// off, as WithHats describes; the backpack stays open.
//
// Menu on a page, a tap on the close button or a tap outside the panel
// closes it. A tap on a tab shows its page's start; any other tap inside the
// panel does nothing, so a child tapping at a picture does not lose the page.
// Paw, Move and Pointing are ignored.
type Backpack struct {
	rows []QuestPageRow
	text func(key string) string
	// book is the sticker page's content, and stickers its images by
	// species id; without a book there is no sticker page and no tabs.
	book     *StickerBook
	stickers map[string]*ebiten.Image
	// speaker reads a befriended sticker's name and fact aloud; nil is
	// silent.
	speaker Speaker
	// choose is told the species id of a newly chosen companion, or "" when
	// the companion is sent home; nil shows no companion button.
	choose func(speciesID string)
	// hats are the hat page's hats, the worn one marked, and hatImages
	// their images by item id; wear is told a newly worn hat's id, or ""
	// when the hat is taken off, and nil makes a tap on a hat do nothing.
	hats      []HatEntry
	hatImages map[string]*ebiten.Image
	wear      func(itemID string)
	// page is the page shown.
	page backpackPage
	// detail is the sticker view shown on the sticker page, as Detail
	// returns it, while viewing is true; the grid is shown otherwise.
	detail  StickerEntry
	viewing bool
	// titleFace and rowFace draw the page title and the quest titles, and
	// factFace a sticker's fun fact; DrawUI sizes them to the unit.
	titleFace *text.GoTextFace
	rowFace   *text.GoTextFace
	factFace  *text.GoTextFace
	done      bool
}

// backpackPage is one of the backpack's pages.
type backpackPage int

const (
	questPage backpackPage = iota
	stickerPage
	hatPage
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
		factFace:  engine.NewFace(font, stickerFactSize, stickerFactWeight),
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

// WithSpeaker gives the backpack the speaker that reads a befriended
// sticker's name and fact aloud when its detail view opens, in the book's
// language. A nil speaker is silent. It returns b.
func (b *Backpack) WithSpeaker(s Speaker) *Backpack {
	b.speaker = s
	return b
}

// WithChooser gives a befriended sticker's detail view the companion
// button, which calls choose with the critter's species id to make it the
// companion, or with "" on the current companion to send it home. The
// backpack then shows the new choice: the button's label changes and the
// heart in the grid moves. A nil choose shows no button. It returns b.
func (b *Backpack) WithChooser(choose func(speciesID string)) *Backpack {
	b.choose = choose
	return b
}

// CompanionButton returns the label of the companion button of the sticker
// view shown and true: the ui.sticker.stay string on the current companion
// and the ui.sticker.follow string on any other befriended critter. It
// returns false when no button is shown: on the grid, on another page, in a
// silhouette's hint view, and without a chooser.
func (b *Backpack) CompanionButton() (string, bool) {
	if !b.viewing || !b.detail.Unlocked || b.choose == nil {
		return "", false
	}
	if b.detail.Companion {
		return b.text("ui.sticker.stay"), true
	}
	return b.text("ui.sticker.follow"), true
}

// Detail returns the sticker view shown and true, or false while the
// sticker page shows its grid or another page is shown. For a befriended
// critter it is its book entry; for a silhouette it is the entry with the
// ui.sticker.unknown string as the name and no fact and no snack name.
func (b *Backpack) Detail() (StickerEntry, bool) {
	if !b.viewing {
		return StickerEntry{}, false
	}
	return b.detail, true
}

// Book returns the sticker page's book, and nil when the backpack has no
// sticker page.
func (b *Backpack) Book() *StickerBook {
	return b.book
}

// Title returns the title of the page shown.
func (b *Backpack) Title() string {
	switch b.page {
	case stickerPage:
		return b.text("ui.backpack.stickers")
	case hatPage:
		return b.text("ui.backpack.hats")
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
// outside the panel, and with a sticker book shows the page of a tapped tab.
// On the sticker page a tap on a sticker opens its view, and Menu or a tap on
// the back button returns from it to the grid; a tap on the companion button
// of a detail view chooses or sends home its critter. On the hat page a tap
// on a hat wears it or takes it off. All are placed as layout,
// LayoutStickerGrid, LayoutStickerDetail and LayoutHatGrid give for this
// frame's screen.
func (b *Backpack) Update(f engine.Frame) error {
	if b.done {
		return nil
	}
	in := f.Input
	if in.Menu {
		if b.viewing {
			b.viewing = false
			return nil
		}
		b.done = true
		return nil
	}
	if !in.Tap {
		return nil
	}
	l := b.layout(f.ScreenW, f.ScreenH, f.Unit)
	if b.book != nil {
		for i, page := range []backpackPage{questPage, stickerPage, hatPage} {
			if l.Tabs[i].Contains(in.TapAt) {
				b.page = page
				b.viewing = false
				return nil
			}
		}
	}
	if l.Close.Contains(in.TapAt) || !l.Panel.Contains(in.TapAt) {
		b.done = true
		return nil
	}
	if b.page == hatPage {
		for i, cell := range LayoutHatGrid(f.ScreenW, f.ScreenH, f.Unit, len(b.hats)) {
			if cell.Contains(in.TapAt) {
				b.tapHat(i)
				return nil
			}
		}
		return nil
	}
	if b.page != stickerPage {
		return nil
	}
	if b.viewing {
		d := LayoutStickerDetail(f.ScreenW, f.ScreenH, f.Unit)
		switch {
		case d.Back.Contains(in.TapAt):
			b.viewing = false
		case d.Companion.Contains(in.TapAt):
			b.toggleCompanion()
		}
		return nil
	}
	entries := b.book.Entries()
	for i, cell := range LayoutStickerGrid(f.ScreenW, f.ScreenH, f.Unit, len(entries)) {
		if cell.Contains(in.TapAt) {
			b.open(entries[i])
			return nil
		}
	}
	return nil
}

// open shows the view of e: its detail view, read aloud, when it is
// unlocked, and its silent hint view when it is a silhouette.
func (b *Backpack) open(e StickerEntry) {
	b.viewing = true
	if !e.Unlocked {
		b.detail = e.hint(b.text("ui.sticker.unknown"))
		return
	}
	b.detail = e
	if b.speaker != nil {
		b.speaker.Speak(b.book.Lang(), e.speech())
	}
}

// toggleCompanion is a tap on the companion button: it sends the critter
// shown home when it is the companion and chooses it otherwise, tells
// choose, and shows the new choice. It does nothing while no button is
// shown.
func (b *Backpack) toggleCompanion() {
	if _, ok := b.CompanionButton(); !ok {
		return
	}
	id := b.detail.ID
	if b.detail.Companion {
		id = ""
	}
	b.choose(id)
	b.book.setCompanion(id)
	b.detail.Companion = id != ""
}

// DrawWorld draws nothing; the backpack is all interface.
func (b *Backpack) DrawWorld(engine.Canvas) {}
