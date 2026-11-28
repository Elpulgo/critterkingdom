package main

import (
	"encoding/json"
	"fmt"
	"log"

	"github.com/hajimehoshi/ebiten/v2"
	"github.com/hajimehoshi/ebiten/v2/text/v2"

	"github.com/Elpulgo/critterkingdom/internal/critter"
	"github.com/Elpulgo/critterkingdom/internal/dialogue"
	"github.com/Elpulgo/critterkingdom/internal/engine"
	"github.com/Elpulgo/critterkingdom/internal/i18n"
	"github.com/Elpulgo/critterkingdom/internal/session"
	"github.com/Elpulgo/critterkingdom/internal/ui"
	"github.com/Elpulgo/critterkingdom/internal/world"
)

// talker opens a villager's dialogue as an overlay on the scene stack when
// the critter starts an interaction with them, and tells the session the
// critter talked to them.
type talker struct {
	font      *text.GoTextFaceSource
	dialogues map[string]*dialogue.Dialogue
	session   *session.Session
	stack     *engine.Stack
	portraits map[string]map[string]*ebiten.Image
	images    map[string]*ebiten.Image
	// conditions answers the dialogues' `if` conditions; it is filled in
	// once the scene exists, like stack.
	conditions conditions
}

// interact is the world's interaction sink: it starts a conversation with
// the villager, with the session answering the dialogue's conditions and
// running its actions, and pushes its dialogue box. A villager without a
// dialogue file, or with nothing to say right now, is logged and opens
// nothing.
//
// Every interaction counts as talking to the villager, published once
// after the entry node was chosen: the conversation opens on the state
// before the talk, so a hand-in node is entered while its talk step is still
// current, and the quest is done when the conversation ends.
func (t *talker) interact(in world.Interaction) {
	defer t.session.TalkTo(in.NPC)
	d, ok := t.dialogues[in.NPC]
	if !ok {
		log.Printf("talk to %q: no dialogue file", in.NPC)
		return
	}
	r, err := dialogue.Start(d, t.conditions, t.session)
	if err != nil {
		log.Printf("talk to %q: %v", in.NPC, err)
		return
	}
	box := ui.NewDialogue(t.font, r, in.NPC, i18n.T)
	if err := box.SetPortraits(t.portraits[in.NPC]); err != nil {
		log.Printf("talk to %q: portraits: %v", in.NPC, err)
		return
	}
	if err := box.SetImages(t.images); err != nil {
		log.Printf("talk to %q: dialogue art: %v", in.NPC, err)
		return
	}
	t.stack.Push(box)
}

// conditions answers the dialogues' `if` conditions from the game's state.
// A {"time": "day"} or {"time": "night"} condition holds when it names the
// scene's time of day. Every other condition, such as a quest condition, is
// answered by quests.
type conditions struct {
	timeOfDay func() critter.TimeOfDay
	quests    dialogue.Conditions
}

// Holds reports whether c holds. A `time` condition naming anything but day
// or night is an error, so a typo fails loudly instead of never matching.
func (cs conditions) Holds(c dialogue.Condition) (bool, error) {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(c, &fields); err != nil {
		return cs.quests.Holds(c)
	}
	raw, ok := fields["time"]
	if !ok {
		return cs.quests.Holds(c)
	}
	var want critter.TimeOfDay
	if err := json.Unmarshal(raw, &want); err != nil {
		return false, fmt.Errorf("time condition %s: %w", raw, err)
	}
	if want != critter.Day && want != critter.Night {
		return false, fmt.Errorf("time condition: unknown time of day %q; want %q or %q", want, critter.Day, critter.Night)
	}
	return cs.timeOfDay() == want, nil
}

// talkConditions answers a conversation's `if` conditions: a condition with
// a `time` key from the scene's time of day, every other one, such as a
// quest condition, from the session.
type talkConditions struct {
	time    conditions
	session *session.Session
}

// Holds reports whether c holds.
func (tc talkConditions) Holds(c dialogue.Condition) (bool, error) {
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(c, &fields); err == nil {
		if _, ok := fields["time"]; ok {
			return tc.time.Holds(c)
		}
	}
	return tc.session.Holds(c)
}
