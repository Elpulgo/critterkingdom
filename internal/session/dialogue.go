package session

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	"github.com/Elpulgo/critterkingdom/internal/dialogue"
	"github.com/Elpulgo/critterkingdom/internal/quest"
)

// The session is what villagers' dialogues ask about quests and what their
// choices change.
var (
	_ dialogue.Conditions = (*Session)(nil)
	_ dialogue.Actions    = (*Session)(nil)
)

// The values of a quest condition's "is".
const (
	isNotStarted = "not_started"
	isAvailable  = "available"
	isActive     = "active"
	isDone       = "done"
)

// sessionCondition is a dialogue condition the session answers: a quest
// condition such as {"quest": "missing_hat", "is": "active", "step": 2}, a
// companion condition such as {"companion": "firefly"}, or an item-count
// condition such as {"holds": "glow_seed", "count": 4}.
type sessionCondition struct {
	Quest     *string `json:"quest"`
	Is        *string `json:"is"`
	Step      *int    `json:"step"`
	Companion *string `json:"companion"`
	Holds     *string `json:"holds"`
	Count     *int    `json:"count"`
}

// startQuestAction is a dialogue action such as {"startQuest": "missing_hat"}.
type startQuestAction struct {
	StartQuest *string `json:"startQuest"`
}

// Holds reports whether the dialogue condition c holds now. A condition is
// one of three kinds.
//
// {"companion": id} holds while the critter species id is the companion
// following the player, and not with another companion or none. An empty
// id, or "companion" together with "quest", "is" or "step", is an error
// naming the condition's JSON.
//
// {"holds": id, "count": n} holds while the player's inventory has at least
// n of the item id, for example {"holds": "glow_seed", "count": 4}. An empty
// id, a "count" below 1, a missing "count", or "holds" together with
// "quest", "is", "step" or "companion", is an error naming the condition's
// JSON.
//
// {"quest": id, "is": s} asks about a quest, with s one of:
//
//   - "not_started": the quest has not been started
//   - "available": not started, and the quest log has room to start it
//   - "active": the quest is being worked on; with "step": n only while it is
//     on step n, counted from 0
//   - "done": the quest is finished
//
// An unknown key, a missing or unknown "is", "step" with any "is" but
// "active", a negative step, or a quest id not among the session's quest
// definitions is an error naming the condition's JSON.
func (s *Session) Holds(c dialogue.Condition) (bool, error) {
	var qc sessionCondition
	if err := decodeStrict(c, &qc); err != nil {
		return false, fmt.Errorf("condition %s: %w", c, err)
	}
	if qc.Companion != nil {
		return s.holdsCompanion(c, qc)
	}
	if qc.Holds != nil {
		return s.holdsItemCount(c, qc)
	}
	if qc.Quest == nil {
		return false, fmt.Errorf("condition %s: no \"quest\"", c)
	}
	id := *qc.Quest
	if !s.quests[id] {
		return false, fmt.Errorf("condition %s: unknown quest %q", c, id)
	}
	if qc.Is == nil {
		return false, fmt.Errorf("condition %s: no \"is\"", c)
	}
	if qc.Step != nil && *qc.Is != isActive {
		return false, fmt.Errorf("condition %s: \"step\" only goes with \"is\": %q", c, isActive)
	}
	status := s.log.Status(id)
	switch *qc.Is {
	case isNotStarted:
		return status == quest.NotStarted, nil
	case isAvailable:
		return status == quest.NotStarted && s.log.CanStart(id), nil
	case isDone:
		return status == quest.Done, nil
	case isActive:
		if qc.Step == nil {
			return status == quest.Active, nil
		}
		if *qc.Step < 0 {
			return false, fmt.Errorf("condition %s: negative step", c)
		}
		step, _, _, ok := s.log.Progress(id)
		return ok && step == *qc.Step, nil
	}
	return false, fmt.Errorf("condition %s: unknown \"is\" value %q", c, *qc.Is)
}

// holdsCompanion answers the companion condition qc, decoded from c.
func (s *Session) holdsCompanion(c dialogue.Condition, qc sessionCondition) (bool, error) {
	if qc.Quest != nil || qc.Is != nil || qc.Step != nil || qc.Holds != nil || qc.Count != nil {
		return false, fmt.Errorf("condition %s: \"companion\" goes with no other key", c)
	}
	if *qc.Companion == "" {
		return false, fmt.Errorf("condition %s: empty \"companion\"", c)
	}
	current, ok := s.inv.Companion()
	return ok && current == *qc.Companion, nil
}

// holdsItemCount answers the item-count condition qc, decoded from c.
func (s *Session) holdsItemCount(c dialogue.Condition, qc sessionCondition) (bool, error) {
	if qc.Quest != nil || qc.Is != nil || qc.Step != nil || qc.Companion != nil {
		return false, fmt.Errorf("condition %s: \"holds\" goes with no other key but \"count\"", c)
	}
	if *qc.Holds == "" {
		return false, fmt.Errorf("condition %s: empty \"holds\"", c)
	}
	if qc.Count == nil {
		return false, fmt.Errorf("condition %s: no \"count\"", c)
	}
	if *qc.Count < 1 {
		return false, fmt.Errorf("condition %s: \"count\" must be at least 1", c)
	}
	return s.inv.Has(*qc.Holds, *qc.Count), nil
}

// Do runs the dialogue action a. The one action is {"startQuest": id}, which
// starts the quest and then reaches a save point (see OnSavePoint). A quest
// whose first step is a collect step with count_held then counts the items
// already held (see quest.Log.StartHolding), and that move is handled like
// one the bus reports: told to the OnChange functions, with its own save
// point. When the quest log refuses (an unknown, active or done quest, or
// one whose kind is at its cap) the error from quest.Log.StartHolding is
// returned, wrapped, and nothing changes. An unknown key or a missing "startQuest" is an error.
// Every error names the action's JSON.
func (s *Session) Do(a dialogue.Action) error {
	var sq startQuestAction
	if err := decodeStrict(a, &sq); err != nil {
		return fmt.Errorf("action %s: %w", a, err)
	}
	if sq.StartQuest == nil {
		return fmt.Errorf("action %s: no \"startQuest\"", a)
	}
	changes, err := s.log.StartHolding(*sq.StartQuest, s.inv.Count)
	if err != nil {
		return fmt.Errorf("action %s: %w", a, err)
	}
	s.savePoint()
	for _, c := range changes {
		s.changed(c)
	}
	return nil
}

// decodeStrict decodes the JSON object data into v, rejecting keys v does
// not have and anything after the object.
func decodeStrict(data []byte, v any) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return err
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return errors.New("trailing data after the object")
	}
	return nil
}
