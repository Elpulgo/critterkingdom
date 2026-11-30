package quest

import (
	"errors"
	"fmt"
)

// How many quests of each kind may be active at the same time.
const (
	MaxActiveMain = 1
	MaxActiveSide = 2
)

// ErrTooManyActive is wrapped by the error Start returns when the quest log
// already holds as many active quests of the quest's kind (main or side) as
// it may.
var ErrTooManyActive = errors.New("too many active quests")

// Status is where a quest stands for the player.
type Status int

// The statuses a quest moves through, in order.
const (
	// NotStarted: nobody has handed the quest to the player yet.
	NotStarted Status = iota
	// Active: the player is working on one of the quest's steps.
	Active
	// Done: every step is finished and the reward was handed out.
	Done
)

// ChangeKind says how a quest moved on an event.
type ChangeKind int

// The ways a quest can move on one event.
const (
	// Progressed: the counter of a counted step went up, the step is not
	// finished yet.
	Progressed ChangeKind = iota + 1
	// StepAdvanced: a step was finished and the quest is now on the next one.
	StepAdvanced
	// Completed: the last step was finished; the change carries the reward.
	Completed
)

// Change is how one quest moved on one event.
type Change struct {
	Quest string
	Kind  ChangeKind
	// Step is the index of the step the quest is on after the event (the last
	// step for Completed).
	Step int
	// Count and Of are that step's counter and how many it needs.
	Count, Of int
	// Reward is the quest's reward on a Completed change, empty otherwise.
	Reward Reward
}

// progress is the runtime state of one quest.
type progress struct {
	status Status
	step   int
	count  int
}

// Log is the player's quest log: a fixed set of quest definitions and where
// each of them stands. Feed it events with Handle and it reports how the
// quests moved.
type Log struct {
	defs  []Definition
	state []progress
	index map[string]int
}

// NewLog returns a Log over defs with every quest not started. The ids in
// defs are expected to be unique, as LoadDir returns them; a later definition
// with an id seen before is ignored.
func NewLog(defs []Definition) *Log {
	l := &Log{index: make(map[string]int, len(defs))}
	for _, d := range defs {
		if _, ok := l.index[d.ID]; ok {
			continue
		}
		l.index[d.ID] = len(l.defs)
		l.defs = append(l.defs, d)
	}
	l.state = make([]progress, len(l.defs))
	return l
}

// Start makes a not-started quest active on its first step with its counter
// at 0. An unknown id, a quest that is already active or done, or a quest
// whose kind is at its cap of active quests (MaxActiveMain main or
// MaxActiveSide side quests, the latter error wrapping ErrTooManyActive) is
// an error and changes nothing.
func (l *Log) Start(id string) error {
	i, err := l.startable(id)
	if err != nil {
		return err
	}
	l.state[i] = progress{status: Active}
	return nil
}

// StartHolding starts quest id as Start does. When its first step is a
// collect step with CountHeld, that step then counts what the player already
// holds: held(item) is added to its counter, capped at the step's count, and
// the quest moves on as an ItemCollected of that many would move it. The
// returned changes hold that one move, and are empty when nothing is held or
// the first step does not count held items. held is asked once, at the
// accept, so an item collected afterwards is counted by its own
// ItemCollected and never twice. On an error nothing changes and held is not
// asked.
func (l *Log) StartHolding(id string, held func(item string) int) ([]Change, error) {
	if err := l.Start(id); err != nil {
		return nil, err
	}
	i := l.index[id]
	first := l.defs[i].Steps[0]
	if first.Type != Collect || !first.CountHeld {
		return nil, nil
	}
	n := held(first.Item)
	if n <= 0 {
		return nil, nil
	}
	return []Change{l.count(i, n)}, nil
}

// CanStart reports whether Start(id) would succeed now.
func (l *Log) CanStart(id string) bool {
	_, err := l.startable(id)
	return err == nil
}

// startable returns the index of quest id if Start may make it active, and
// otherwise the error Start returns.
func (l *Log) startable(id string) (int, error) {
	i, ok := l.index[id]
	if !ok {
		return 0, fmt.Errorf("quest %q: unknown quest", id)
	}
	switch l.state[i].status {
	case Active:
		return 0, fmt.Errorf("quest %q: already active", id)
	case Done:
		return 0, fmt.Errorf("quest %q: already done", id)
	}
	main := l.defs[i].Main
	active := 0
	for j, d := range l.defs {
		if l.state[j].status == Active && d.Main == main {
			active++
		}
	}
	kind, limit := "side", MaxActiveSide
	if main {
		kind, limit = "main", MaxActiveMain
	}
	if active >= limit {
		return 0, fmt.Errorf("quest %q: %d %s quests already active: %w", id, active, kind, ErrTooManyActive)
	}
	return i, nil
}

// Handle feeds one event to the current step of every active quest and
// returns, in definition order, one Change per quest that moved. A quest
// moves at most one step per event; not-started and done quests, and steps
// other than the current one, ignore the event.
func (l *Log) Handle(e Event) []Change {
	var changes []Change
	for i, d := range l.defs {
		p := &l.state[i]
		if p.status != Active {
			continue
		}
		if !d.Steps[p.step].matches(e) {
			continue
		}
		changes = append(changes, l.count(i, e.amount()))
	}
	return changes
}

// count adds amount to the counter of the current step of the active quest
// at index i, capped at what the step needs, and moves the quest on when the
// step is full. It returns how the quest moved.
func (l *Log) count(i, amount int) Change {
	d, p := l.defs[i], &l.state[i]
	step := d.Steps[p.step]
	need := step.need()
	p.count = min(p.count+amount, need)
	switch {
	case p.count < need:
		return Change{Quest: d.ID, Kind: Progressed, Step: p.step, Count: p.count, Of: need}
	case p.step+1 < len(d.Steps):
		p.step++
		p.count = 0
		return Change{Quest: d.ID, Kind: StepAdvanced, Step: p.step, Count: 0, Of: d.Steps[p.step].need()}
	default:
		p.status = Done
		return Change{Quest: d.ID, Kind: Completed, Step: p.step, Count: need, Of: need, Reward: d.Reward}
	}
}

// Status reports where quest id stands. An unknown id is NotStarted.
func (l *Log) Status(id string) Status {
	i, ok := l.index[id]
	if !ok {
		return NotStarted
	}
	return l.state[i].status
}

// Progress reports the current step of an active quest, its counter and how
// many the step needs (1 on a step that is not counted). ok is false when the
// quest is unknown or not active.
func (l *Log) Progress(id string) (step, count, of int, ok bool) {
	i, found := l.index[id]
	if !found || l.state[i].status != Active {
		return 0, 0, 0, false
	}
	p := l.state[i]
	return p.step, p.count, l.defs[i].Steps[p.step].need(), true
}

// Active lists the ids of the active quests in definition order.
func (l *Log) Active() []string {
	var ids []string
	for i, d := range l.defs {
		if l.state[i].status == Active {
			ids = append(ids, d.ID)
		}
	}
	return ids
}

// Entry is where one quest of the log stands, for presentation.
type Entry struct {
	// Definition is the quest's definition. Its Steps slice is shared with
	// the log and must not be modified.
	Definition Definition
	Status     Status
	// Step is the index of the current step: 0 for a not-started quest, the
	// last step for a done one.
	Step int
	// Count and Of are that step's counter and how many it needs (1 on a step
	// that is not counted). A done quest has its last step full (Count == Of).
	Count, Of int
}

// Entries lists every quest of the log in definition order, whatever its
// status. The returned slice is new on every call. A definition without
// steps, which Parse never returns, lists with Of 0.
func (l *Log) Entries() []Entry {
	return l.AppendEntries(make([]Entry, 0, len(l.defs)))
}

// AppendEntries appends the entries Entries lists to dst and returns the
// extended slice, so a caller reading them every frame can reuse one buffer.
func (l *Log) AppendEntries(dst []Entry) []Entry {
	for i, d := range l.defs {
		p := l.state[i]
		e := Entry{Definition: d, Status: p.status, Step: p.step, Count: p.count}
		if len(d.Steps) > 0 {
			if p.status == Done {
				e.Step = len(d.Steps) - 1
			}
			e.Of = d.Steps[e.Step].need()
			if p.status == Done {
				e.Count = e.Of
			}
		}
		dst = append(dst, e)
	}
	return dst
}

// Definition returns the definition of quest id, and false when the log has
// no quest with that id. Its Steps slice is shared with the log and must not
// be modified.
func (l *Log) Definition(id string) (Definition, bool) {
	i, ok := l.index[id]
	if !ok {
		return Definition{}, false
	}
	return l.defs[i], true
}

// Listen subscribes the log to bus: every published event goes through
// Handle, and each Change it reports is passed to onChange in the order
// Handle returns them. onChange may be nil when nobody needs the changes.
func (l *Log) Listen(bus *Bus, onChange func(Change)) {
	bus.Subscribe(func(e Event) {
		for _, c := range l.Handle(e) {
			if onChange != nil {
				onChange(c)
			}
		}
	})
}
