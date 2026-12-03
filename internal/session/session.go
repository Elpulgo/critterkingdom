// Package session holds one playthrough: the quest log, the inventory, the
// map items already picked up, the puzzles solved, the key doors unlocked,
// the stickers put up on wall slots, and the event bus that carries what
// happens in the world to the quest log.
// It is pure Go, with no Ebitengine import, so a whole playthrough can be
// tested without a window.
package session

import (
	"cmp"
	"errors"
	"fmt"
	"slices"

	"github.com/Elpulgo/critterkingdom/internal/inventory"
	"github.com/Elpulgo/critterkingdom/internal/quest"
)

// ErrAlreadyPicked is wrapped by the error Collect returns for a map item
// that was already picked up this playthrough.
var ErrAlreadyPicked = errors.New("item already picked up")

// ErrUnknownSpecies is wrapped by the error SetCompanion returns for an id
// that is not one of the species SetSpecies registered, such as a quest or
// boss sticker.
var ErrUnknownSpecies = errors.New("not a critter species")

// ErrNotBefriended is wrapped by the error SetCompanion returns for a species
// whose sticker is not unlocked yet.
var ErrNotBefriended = errors.New("critter not befriended")

// ErrStickerLocked is wrapped by the error Decorate returns for a sticker
// that is not unlocked yet.
var ErrStickerLocked = errors.New("sticker not unlocked")

// ItemKey names one item object on one map: the map's name and the object's
// id in that map's objects layer.
type ItemKey struct {
	Map      string `json:"map"`
	ObjectID int    `json:"object"`
}

// PuzzleKey names one puzzle on one map: the map's name and the puzzle id its
// pieces share in that map's objects layer.
type PuzzleKey struct {
	Map string `json:"map"`
	ID  string `json:"id"`
}

// Decoration is one sticker put up on one wall slot: the slot's map and its
// object id in that map's objects layer, and the sticker's id.
type Decoration struct {
	Map      string `json:"map"`
	ObjectID int    `json:"object"`
	Sticker  string `json:"sticker"`
}

// KeyItem is the catalog id of the item UnlockDoor spends on a key door.
const KeyItem = "key"

// Session is one playthrough. It is not safe for concurrent use: the game
// updates it from one goroutine, one tick at a time.
type Session struct {
	log       *quest.Log
	quests    map[string]bool // ids of the quest definitions
	inv       *inventory.Inventory
	bus       *quest.Bus
	picked    map[ItemKey]bool
	solved    map[PuzzleKey]bool
	opened    map[ItemKey]bool   // key doors, by map and door object id
	cut       map[ItemKey]bool   // brambles, by map and bramble object id
	decor     map[ItemKey]string // sticker ids on wall slots, by map and slot object id
	species   map[string]bool    // ids of the critter species, from SetSpecies
	timeOfDay func() string      // the current time of day, from SetTimeOfDay
	onChanges []func(quest.Change)
	onSaves   []func()
}

// New returns a fresh playthrough over the quest definitions defs and the
// item catalog: every quest not started, an empty inventory, nothing picked
// up, no puzzle solved, no key door opened, no bramble cut, and the quest log
// listening on the session's bus.
func New(defs []quest.Definition, catalog *inventory.Catalog) *Session {
	return newSession(defs, quest.NewLog(defs), inventory.New(catalog), State{})
}

// newSession returns a session over the quest definitions defs holding log,
// inv and the picked map items, solved puzzles, opened key doors and cut
// brambles of state, with the quest log listening on a new bus.
func newSession(defs []quest.Definition, log *quest.Log, inv *inventory.Inventory, state State) *Session {
	s := &Session{
		log:    log,
		quests: make(map[string]bool, len(defs)),
		inv:    inv,
		bus:    quest.NewBus(),
		picked: make(map[ItemKey]bool, len(state.Picked)),
		solved: make(map[PuzzleKey]bool, len(state.Solved)),
		opened: make(map[ItemKey]bool, len(state.Opened)),
		cut:    make(map[ItemKey]bool, len(state.Cut)),
		decor:  make(map[ItemKey]string, len(state.Decor)),
	}
	for _, d := range defs {
		s.quests[d.ID] = true
	}
	for _, k := range state.Picked {
		s.picked[k] = true
	}
	for _, k := range state.Solved {
		s.solved[k] = true
	}
	for _, k := range state.Opened {
		s.opened[k] = true
	}
	for _, k := range state.Cut {
		s.cut[k] = true
	}
	for _, d := range state.Decor {
		key := ItemKey{Map: d.Map, ObjectID: d.ObjectID}
		if d.Sticker == "" {
			delete(s.decor, key)
			continue
		}
		s.decor[key] = d.Sticker
	}
	s.log.Listen(s.bus, s.changed)
	return s
}

// changed handles one way a quest moved: on Completed it hands out the
// reward, then it tells every OnChange function and reaches a save point.
func (s *Session) changed(c quest.Change) {
	if c.Kind == quest.Completed {
		s.giveReward(c.Reward)
	}
	for _, fn := range s.onChanges {
		fn(c)
	}
	s.savePoint()
}

// giveReward puts a finished quest's reward into the inventory: 1 of the
// reward item and the reward sticker, each skipped when empty. An item not in
// the catalog is skipped too (content lint rejects such a quest file), so the
// sticker and the completion are never lost.
func (s *Session) giveReward(r quest.Reward) {
	if r.Item != "" {
		_ = s.inv.Add(r.Item, 1)
	}
	if r.Sticker != "" {
		s.inv.UnlockSticker(r.Sticker)
	}
}

// Log returns the playthrough's quest log.
func (s *Session) Log() *quest.Log { return s.log }

// Inventory returns what the player carries.
func (s *Session) Inventory() *inventory.Inventory { return s.inv }

// Bus returns the bus the quest log listens on.
func (s *Session) Bus() *quest.Bus { return s.bus }

// OnChange adds fn to the functions told about every quest.Change the log
// reports from now on, after the ones added before it. On a Completed change
// the quest's reward is already in the inventory when fn runs.
func (s *Session) OnChange(fn func(quest.Change)) {
	s.onChanges = append(s.onChanges, fn)
}

// OnSavePoint adds fn to the functions called at every save point from now
// on, after the ones added before it. A save point is reached once per
// quest.Change the log reports (after the OnChange functions), once per quest
// started through Do, once per sticker UnlockSticker newly unlocks, once per
// weapon GrantWeapon newly grants, once per item Give hands over (after any
// quest.Change it causes), once per sticker Befriend newly unlocks
// together with its rewards (after any quest.Change they cause), once per
// bramble CutBramble newly cuts, once per change of companion through
// SetCompanion or ClearCompanion, once per change of worn hat through
// WearHat or TakeOffHat, and once per change of a wall slot's sticker
// through Decorate; each
// time after the change is in place, so a Snapshot taken in fn shows it.
func (s *Session) OnSavePoint(fn func()) {
	s.onSaves = append(s.onSaves, fn)
}

// savePoint calls the OnSavePoint functions in the order they were added.
func (s *Session) savePoint() {
	for _, fn := range s.onSaves {
		fn()
	}
}

// UnlockSticker adds the sticker id to the sticker book. It returns true and
// reaches a save point only when the sticker is new; one already unlocked
// changes nothing.
func (s *Session) UnlockSticker(id string) bool {
	if !s.inv.UnlockSticker(id) {
		return false
	}
	s.savePoint()
	return true
}

// Collect picks up the map item key, an itemID: it adds 1 of the item to the
// inventory, remembers key as picked, and publishes ItemCollected. A key
// already picked (wrapping ErrAlreadyPicked) or an item id not in the catalog
// (wrapping inventory.ErrUnknownItem) is an error and changes nothing.
func (s *Session) Collect(key ItemKey, itemID string) error {
	if s.picked[key] {
		return fmt.Errorf("collect %q from map %q object %d: %w", itemID, key.Map, key.ObjectID, ErrAlreadyPicked)
	}
	if err := s.inv.Add(itemID, 1); err != nil {
		return fmt.Errorf("collect from map %q object %d: %w", key.Map, key.ObjectID, err)
	}
	s.picked[key] = true
	s.bus.Publish(quest.Event{Kind: quest.ItemCollected, ID: itemID, N: 1})
	return nil
}

// Give hands the player 1 of the catalog item itemID that comes from no map
// object, such as a boss reward: it adds the item to the inventory, publishes
// ItemCollected so an active collect step for it moves on, and reaches a save
// point. An item id not in the catalog (wrapping inventory.ErrUnknownItem) is
// an error and changes nothing.
func (s *Session) Give(itemID string) error {
	if err := s.inv.Add(itemID, 1); err != nil {
		return fmt.Errorf("give: %w", err)
	}
	s.bus.Publish(quest.Event{Kind: quest.ItemCollected, ID: itemID, N: 1})
	s.savePoint()
	return nil
}

// CollectDrop picks up an item that an enemy or pot left on the ground: it
// adds 1 of itemID to the inventory and publishes ItemCollected, so it counts
// toward an active collect step like a map item does. A drop has no map
// object, so nothing is remembered as picked. An item id not in the catalog
// (wrapping inventory.ErrUnknownItem) is an error and changes nothing.
func (s *Session) CollectDrop(itemID string) error {
	if err := s.inv.Add(itemID, 1); err != nil {
		return fmt.Errorf("collect drop: %w", err)
	}
	s.bus.Publish(quest.Event{Kind: quest.ItemCollected, ID: itemID, N: 1})
	return nil
}

// ItemShown reports whether the map item key belongs in the world: not when
// it was picked up, and not when questID is set and that quest is not
// active, since a collect step only counts pickups made while it is current.
func (s *Session) ItemShown(key ItemKey, questID string) bool {
	if s.picked[key] {
		return false
	}
	return questID == "" || s.log.Status(questID) == quest.Active
}

// SolvePuzzle remembers the puzzle key as solved for the playthrough and, the
// first time only, publishes PuzzleSolved with the puzzle's id. Solving it
// again changes nothing.
func (s *Session) SolvePuzzle(key PuzzleKey) {
	if s.solved[key] {
		return
	}
	s.solved[key] = true
	s.bus.Publish(quest.Event{Kind: quest.PuzzleSolved, ID: key.ID})
}

// PuzzleSolved reports whether the puzzle key was solved this playthrough.
func (s *Session) PuzzleSolved(key PuzzleKey) bool {
	return s.solved[key]
}

// UnlockDoor opens the key door key: it takes one KeyItem out of the
// inventory, remembers the door as open for the playthrough, and returns
// true. A door already open returns true without spending a key. Without a
// key it returns false and changes nothing, so a key is never spent on a door
// that stays locked.
func (s *Session) UnlockDoor(key ItemKey) bool {
	if s.opened[key] {
		return true
	}
	if err := s.inv.Remove(KeyItem, 1); err != nil {
		return false
	}
	s.opened[key] = true
	return true
}

// DoorOpened reports whether the key door key was unlocked this playthrough.
func (s *Session) DoorOpened(key ItemKey) bool {
	return s.opened[key]
}

// CutBramble remembers the bramble key as cut for the playthrough and, the
// first time only, reaches a save point. Cutting it again changes nothing.
func (s *Session) CutBramble(key ItemKey) {
	if s.cut[key] {
		return
	}
	s.cut[key] = true
	s.savePoint()
}

// BrambleCut reports whether the bramble key was cut this playthrough.
func (s *Session) BrambleCut(key ItemKey) bool {
	return s.cut[key]
}

// Decorate puts the unlocked sticker stickerID up on the wall slot key,
// replacing any sticker there before; stickerID "" takes the slot's sticker
// down. The same sticker may hang in several slots. A sticker that is not
// unlocked (wrapping ErrStickerLocked) is an error and changes nothing. It
// reaches a save point only when the slot's sticker changes; putting up the
// sticker already there, or taking down from an empty slot, changes nothing.
func (s *Session) Decorate(key ItemKey, stickerID string) error {
	if stickerID != "" && !s.inv.HasSticker(stickerID) {
		return fmt.Errorf("decorate map %q object %d with %q: %w", key.Map, key.ObjectID, stickerID, ErrStickerLocked)
	}
	if s.decor[key] == stickerID {
		return nil
	}
	if stickerID == "" {
		delete(s.decor, key)
	} else {
		s.decor[key] = stickerID
	}
	s.savePoint()
	return nil
}

// Decoration returns the id of the sticker on the wall slot key, and false
// when the slot is empty.
func (s *Session) Decoration(key ItemKey) (string, bool) {
	id, ok := s.decor[key]
	return id, ok
}

// Spend takes one of the item itemID out of the inventory and returns true.
// When the player holds none, or itemID is not in the catalog, it returns
// false and changes nothing. Spending reaches no save point of its own.
func (s *Session) Spend(itemID string) bool {
	return s.inv.Remove(itemID, 1) == nil
}

// GrantWeapon gives the player the weapon id. A weapon not owned yet is added
// and reaches a save point; a weapon already owned changes nothing and reaches
// none. The weapon in use is the newest owned in combat's weapon order
// (combat.WeaponInUse), so no grant ever swaps back to an older weapon.
func (s *Session) GrantWeapon(id string) {
	if s.inv.HasWeapon(id) {
		return
	}
	s.inv.GrantWeapon(id)
	s.savePoint()
}

// EnterArea publishes that the player arrived in area id.
func (s *Session) EnterArea(id string) {
	s.bus.Publish(quest.Event{Kind: quest.EnteredArea, ID: id})
}

// TalkTo publishes that the player talked to the NPC npc. First it hands
// over what npc is waiting for: for each active quest, in definition order,
// whose current step is a deliver to npc, it takes the step's count of the
// item out of the inventory and publishes ItemDelivered with that count, so
// the step is done. Holding fewer than the count hands over nothing for that
// step and leaves it where it was. TalkedTo goes out last, on every call; it
// carries the current companion's species id (empty when there is none) and
// the time of day from the source set with SetTimeOfDay (empty when none is
// set), so a talk step needing a companion or a time can check them.
func (s *Session) TalkTo(npc string) {
	for _, id := range s.log.Active() {
		item, n, ok := s.deliveryFor(id, npc)
		if !ok || s.inv.Remove(item, n) != nil {
			continue
		}
		s.bus.Publish(quest.Event{Kind: quest.ItemDelivered, ID: item, To: npc, N: n})
	}
	companion, _ := s.inv.Companion()
	var timeOfDay string
	if s.timeOfDay != nil {
		timeOfDay = s.timeOfDay()
	}
	s.bus.Publish(quest.Event{Kind: quest.TalkedTo, ID: npc, Companion: companion, Time: timeOfDay})
}

// SetTimeOfDay sets where TalkTo reads the current time of day from: source
// returns "day" or "night". The time of day is not part of the saved state;
// the scene owns it and hands it over here.
func (s *Session) SetTimeOfDay(source func() string) {
	s.timeOfDay = source
}

// DefeatEnemy publishes that the player calmed one grumpy of kind enemyID.
// Nothing is remembered: only a defeat step current at the time counts it.
func (s *Session) DefeatEnemy(enemyID string) {
	s.bus.Publish(quest.Event{Kind: quest.EnemyDefeated, ID: enemyID, N: 1})
}

// ClearRoom publishes that the player cleared room roomID of grumpies.
// Nothing is remembered: only a clear step current at the time counts it.
func (s *Session) ClearRoom(roomID string) {
	s.bus.Publish(quest.Event{Kind: quest.RoomCleared, ID: roomID})
}

// deliveryFor returns the item and how many of it npc is waiting for when
// the current step of quest id is a deliver to npc, and false when the quest
// is not active or its current step is anything else.
func (s *Session) deliveryFor(id, npc string) (item string, n int, ok bool) {
	i, _, of, ok := s.log.Progress(id)
	if !ok {
		return "", 0, false
	}
	d, _ := s.log.Definition(id)
	step := d.Steps[i]
	if step.Type != quest.Deliver || step.NPC != npc {
		return "", 0, false
	}
	return step.Item, of, true
}

// Befriend records that the player befriended the critter whose sticker id
// is sticker, a critter species (the sticker id is the species id) or a
// boss, and hands over what befriending it gives with the sticker: 1 of each
// catalog item in items, and weapon when not empty. Only when the sticker is
// new does it return true, put the sticker, the items and the weapon in
// place together and reach exactly one save point, so a save never holds the
// sticker without the rewards; a sticker already unlocked adds nothing and
// reaches no save point, so the rewards come once. Each item publishes
// ItemCollected, so an active collect step counts it, before that save point
// (a quest.Change it causes reaches its own, with every reward already in
// place). An item not in the catalog is skipped, so the sticker and the
// other rewards are never lost. A weapon not owned yet is added; one already
// owned changes nothing, as with GrantWeapon.
//
// Befriended is published on every call, after that save point, so a
// befriend step started after the first befriending can still move on. A
// befriend step names a critter species, so for a boss the event moves no
// quest.
func (s *Session) Befriend(sticker string, items []string, weapon string) (newSticker bool) {
	if s.inv.UnlockSticker(sticker) {
		newSticker = true
		var given []string
		for _, id := range items {
			if s.inv.Add(id, 1) == nil {
				given = append(given, id)
			}
		}
		if weapon != "" {
			s.inv.GrantWeapon(weapon)
		}
		for _, id := range given {
			s.bus.Publish(quest.Event{Kind: quest.ItemCollected, ID: id, N: 1})
		}
		s.savePoint()
	}
	s.bus.Publish(quest.Event{Kind: quest.Befriended, ID: sticker})
	return newSticker
}

// SetSpecies registers ids as the critter species of the game, replacing any
// earlier list. Only a registered species can become the companion; a
// session never told any species refuses every companion.
func (s *Session) SetSpecies(ids []string) {
	s.species = make(map[string]bool, len(ids))
	for _, id := range ids {
		s.species[id] = true
	}
}

// SetCompanion makes the befriended species speciesID the companion. An id
// that is not a registered species (wrapping ErrUnknownSpecies) or a species
// whose sticker is not unlocked (wrapping ErrNotBefriended) is an error and
// changes nothing. It reaches a save point only when the companion changes;
// choosing the current companion again changes nothing.
func (s *Session) SetCompanion(speciesID string) error {
	if !s.species[speciesID] {
		return fmt.Errorf("companion %q: %w", speciesID, ErrUnknownSpecies)
	}
	if !s.inv.HasSticker(speciesID) {
		return fmt.Errorf("companion %q: %w", speciesID, ErrNotBefriended)
	}
	if current, _ := s.inv.Companion(); current == speciesID {
		return nil
	}
	s.inv.SetCompanion(speciesID)
	s.savePoint()
	return nil
}

// ClearCompanion sends the companion home, leaving the player without one.
// It reaches a save point only when there was a companion.
func (s *Session) ClearCompanion() {
	if _, ok := s.inv.Companion(); !ok {
		return
	}
	s.inv.ClearCompanion()
	s.savePoint()
}

// Companion returns the companion's species id, and false when there is
// none. A restored save's companion is reported as saved, even when it is no
// registered species.
func (s *Session) Companion() (string, bool) {
	return s.inv.Companion()
}

// WearHat puts the held hat itemID on the critter, replacing any hat worn
// before. An item that is not a hat (wrapping inventory.ErrNotAHat) or a hat
// the player holds none of (wrapping inventory.ErrNotEnough) is an error and
// changes nothing. It reaches a save point only when the worn hat changes;
// wearing the hat already worn changes nothing.
func (s *Session) WearHat(itemID string) error {
	if s.inv.Hat() == itemID && itemID != "" {
		return nil
	}
	if err := s.inv.Wear(itemID); err != nil {
		return fmt.Errorf("wear hat: %w", err)
	}
	s.savePoint()
	return nil
}

// TakeOffHat leaves the critter bare-headed; the hat stays held. It reaches
// a save point only when a hat was worn.
func (s *Session) TakeOffHat() {
	if s.inv.Hat() == "" {
		return
	}
	s.inv.TakeOffHat()
	s.savePoint()
}

// Hat returns the item id of the worn hat; "" when the critter wears none.
func (s *Session) Hat() string {
	return s.inv.Hat()
}

// Picked returns the keys of the map items picked up this playthrough,
// sorted by map name and then object id.
func (s *Session) Picked() []ItemKey {
	return sortedItemKeys(s.picked)
}

// sortedItemKeys returns the keys of set sorted by map name and then object
// id.
func sortedItemKeys(set map[ItemKey]bool) []ItemKey {
	keys := make([]ItemKey, 0, len(set))
	for k := range set {
		keys = append(keys, k)
	}
	slices.SortFunc(keys, func(a, b ItemKey) int {
		return cmp.Or(cmp.Compare(a.Map, b.Map), cmp.Compare(a.ObjectID, b.ObjectID))
	})
	return keys
}

// solvedKeys returns the puzzles solved this playthrough, sorted by map name
// and then puzzle id, or nil when none is.
func (s *Session) solvedKeys() []PuzzleKey {
	if len(s.solved) == 0 {
		return nil
	}
	keys := make([]PuzzleKey, 0, len(s.solved))
	for k := range s.solved {
		keys = append(keys, k)
	}
	slices.SortFunc(keys, func(a, b PuzzleKey) int {
		return cmp.Or(cmp.Compare(a.Map, b.Map), cmp.Compare(a.ID, b.ID))
	})
	return keys
}

// openedKeys returns the key doors unlocked this playthrough, sorted by map
// name and then door object id, or nil when none is.
func (s *Session) openedKeys() []ItemKey {
	if len(s.opened) == 0 {
		return nil
	}
	return sortedItemKeys(s.opened)
}

// cutKeys returns the brambles cut this playthrough, sorted by map name and
// then bramble object id, or nil when none is.
func (s *Session) cutKeys() []ItemKey {
	if len(s.cut) == 0 {
		return nil
	}
	return sortedItemKeys(s.cut)
}

// decorations returns the stickers on wall slots, sorted by map name and
// then slot object id, or nil when no slot holds one.
func (s *Session) decorations() []Decoration {
	if len(s.decor) == 0 {
		return nil
	}
	ds := make([]Decoration, 0, len(s.decor))
	for k, id := range s.decor {
		ds = append(ds, Decoration{Map: k.Map, ObjectID: k.ObjectID, Sticker: id})
	}
	slices.SortFunc(ds, func(a, b Decoration) int {
		return cmp.Or(cmp.Compare(a.Map, b.Map), cmp.Compare(a.ObjectID, b.ObjectID))
	})
	return ds
}
