package main

import (
	"errors"
	"fmt"
	"log"
	"strconv"

	"github.com/Elpulgo/critterkingdom/internal/combat"
	"github.com/Elpulgo/critterkingdom/internal/geom"
	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
	"github.com/Elpulgo/critterkingdom/internal/save"
	"github.com/Elpulgo/critterkingdom/internal/session"
)

// bigPetal is the catalog id of the Big Petal, the key item that raises the
// critter's petal maximum by one for each held.
const bigPetal = "big_petal"

// brokenSuffix is added to a slot's key to name where an unreadable save in
// that slot is kept, such as "slot1-broken".
const brokenSuffix = "-broken"

// playthrough is what the game starts from: the session, the map and, when
// the game resumes a save, the critter's position on it.
type playthrough struct {
	session *session.Session
	// critter is the slot's critter, written back unchanged on every
	// autosave; the zero value for a new game.
	critter save.Critter
	// preset is the age preset saved in the slot, by its combat.Preset name,
	// as the save holds it; "" for an empty slot, an unusable save, or a save
	// in which no preset has been picked yet.
	preset string
	// startMap is the map the game starts on.
	startMap string
	// startAt is the saved feet position on startMap; it holds only when
	// resume is true.
	startAt geom.Vec
	resume  bool
	// autosave is false when writing to the slot could lose a save the game
	// could not keep a copy of, or when there is no store.
	autosave bool
}

// startSlot returns the save slot the game starts in when the title is
// skipped: the slot -slot or ?slot= names, through slotOption, or slot 1
// when neither is given. With the title shown the title picks the slot, so
// it returns 0, and when -slot or ?slot= was given anyway also an error
// naming it as ignored, for one log line.
func startSlot(opts options) (int, error) {
	if opts.title {
		if opts.slotGiven {
			return 0, fmt.Errorf("slot %q: ignored, as the title screen picks the slot; -title=false or ?title=0 starts in it", opts.slot)
		}
		return 0, nil
	}
	if !opts.slotGiven {
		return 1, nil
	}
	return slotOption(opts.slot), nil
}

// slotOption returns the save slot named by raw, the -slot flag or the
// ?slot= query value. An empty value is slot 1; a value that is not a slot
// number in 1..save.SlotCount is logged and gives slot 1.
func slotOption(raw string) int {
	if raw == "" {
		return 1
	}
	n, err := strconv.Atoi(raw)
	if err == nil {
		_, err = save.SlotKey(n)
	}
	if err != nil {
		log.Printf("slot %q: not a save slot 1..%d; using slot 1", raw, save.SlotCount)
		return 1
	}
	return n
}

// loadPlaythrough reads the save under key in store and builds the
// playthrough from it over the quest definitions quests and the item
// catalog items. mapFlag is the -map option, "" when not given; when given,
// the game starts on that map's default spawn even if the save names another.
//
// An empty slot, or a save with no progress yet, gives a new session with
// autosave on. A save that cannot be read or that the game data refuses is
// copied byte-for-byte to key+"-broken" before a new game starts; when that
// copy fails autosave is off, so the save is never overwritten. A save from a
// newer game, any other read error, or a nil store gives a new game with
// autosave off. Every failure is logged; none stops the game.
func loadPlaythrough(store save.Store, key, mapFlag string, quests []quest.Definition, items *inventory.Catalog) playthrough {
	p := readSlot(store, key, quests, items)
	if p.session == nil {
		p.session = session.New(quests, items)
	}
	logQuestChanges(p.session)
	if mapFlag != "" {
		p.startMap, p.startAt, p.resume = mapFlag, geom.Vec{}, false
	}
	return p
}

// readSlot is loadPlaythrough without its last steps: the session it
// returns is nil for a new game, and the -map option is not applied.
func readSlot(store save.Store, key string, quests []quest.Definition, items *inventory.Catalog) playthrough {
	p := playthrough{startMap: defaultStartMap}
	if store == nil {
		log.Printf("save %s: no save store; playing without saving", key)
		return p
	}
	data, err := store.Load(key)
	if errors.Is(err, save.ErrNotFound) {
		p.autosave = true
		return p
	}
	if err != nil {
		log.Printf("save %s: %v; playing without saving", key, err)
		return p
	}
	sg, err := save.Decode(data)
	if errors.Is(err, save.ErrNewerVersion) {
		log.Printf("save %s: %v; playing without saving so it is kept", key, err)
		return p
	}
	if err != nil {
		p.autosave = keepBroken(store, key, data, err)
		return p
	}
	if sg.Progress == nil {
		p.critter = sg.Critter
		p.preset = sg.Preset
		p.autosave = true
		return p
	}
	play, err := session.Restore(quests, items, sg.Progress.Session)
	if err != nil {
		p.autosave = keepBroken(store, key, data, err)
		return p
	}
	p.session = play
	p.critter = sg.Critter
	p.preset = sg.Preset
	p.startMap = sg.Progress.Map
	p.startAt = geom.Vec{X: sg.Progress.X, Y: sg.Progress.Y}
	p.resume = true
	p.autosave = true
	return p
}

// startPetals returns the petal maximum the critter of play starts with:
// combat.StartPetals plus one for each Big Petal in its inventory. The
// maximum is not saved on its own; it follows from the saved inventory.
// world.WithMaxPetals caps it at combat.MaxPetals.
func startPetals(play *session.Session) int {
	return combat.StartPetals + play.Inventory().Count(bigPetal)
}

// keepBroken logs why the save data under key could not be used and copies
// it unchanged to key+"-broken". It reports whether the copy was made, and
// so whether the slot may be written over.
func keepBroken(store save.Store, key string, data []byte, why error) bool {
	broken := key + brokenSuffix
	if err := store.Save(broken, data); err != nil {
		log.Printf("save %s: %v; keeping it under %s failed: %v; playing without saving", key, why, broken, err)
		return false
	}
	log.Printf("save %s: %v; kept it under %s and started a new game", key, why, broken)
	return true
}

// logQuestChanges logs every way a quest of play moves until the quest HUD
// shows it.
func logQuestChanges(play *session.Session) {
	play.OnChange(func(c quest.Change) {
		switch c.Kind {
		case quest.Progressed:
			log.Printf("quest %s: step %d at %d/%d", c.Quest, c.Step, c.Count, c.Of)
		case quest.StepAdvanced:
			log.Printf("quest %s: on step %d", c.Quest, c.Step)
		case quest.Completed:
			log.Printf("quest %s: completed, reward sticker %q item %q", c.Quest, c.Reward.Sticker, c.Reward.Item)
		default:
			log.Printf("quest %s: change %+v", c.Quest, c)
		}
	})
}
