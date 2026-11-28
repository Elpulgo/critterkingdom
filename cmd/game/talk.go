package main

import (
	"log"

	"github.com/hajimehoshi/ebiten/v2/text/v2"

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
	r, err := dialogue.Start(d, t.session, t.session)
	if err != nil {
		log.Printf("talk to %q: %v", in.NPC, err)
		return
	}
	t.stack.Push(ui.NewDialogue(t.font, r, in.NPC, i18n.T))
}
