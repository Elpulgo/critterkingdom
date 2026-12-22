import type { TimeOfDay } from "../rules/critter/species";
import type { Dialogue } from "../rules/dialogue/dialogue";
import { DialogueError, startDialogue } from "../rules/dialogue/runner";
import type { Commands } from "../rules/input/commands";
import { talkRules } from "../rules/session/talkRules";
import type { TalkState } from "../rules/session/talkState";
import { DialogueBox } from "../rules/ui/dialogueBox";
import type { DialogueView } from "../ui/dialogueView";
import type { Screens } from "../ui/screens";

export interface TalkerOptions {
  /** By villager id; a villager who has nothing to say is not in it. */
  dialogues: ReadonlyMap<string, Dialogue>;
  /** What the dialogues ask about and change. */
  state: TalkState;
  /** Tells the time of day that the dialogues ask about. */
  timeOfDay: () => TimeOfDay;
  /**
   * Hears of every talk once, also with a villager who has nothing to say. It is
   * called after the conversation has picked where it starts, so a quest that the
   * talk finishes still gets the lines for handing it in.
   */
  onTalked?: (npcId: string) => void;
  /** Looks up a text by its string-table key, in the player's language. */
  t: (key: string) => string;
  /** Where the conversation opens. */
  screens: Screens;
  /** Shows the conversation; its taps go to press and pick. */
  view: DialogueView;
}

/** Runs the player's conversations with villagers, one at a time. */
export interface Talker {
  /**
   * Opens a conversation with a villager. With one who has nothing to say now it
   * opens nothing, and says so in the console.
   */
  talkTo(npcId: string): void;
  /** Takes a tap on the box, beside its choice buttons, for the next update. */
  press(): void;
  /** Takes a tap on the choice button at index for the next update. */
  pick(index: number): void;
  /**
   * Runs one tick of the open conversation, if any, with the taps since the last
   * one and what the player asks for on this tick. Closes the screen at the end
   * of the conversation. Call it before talkTo in a tick, so that the press that
   * opens a conversation does not also skip its first line.
   */
  update(dtSeconds: number, commands: Pick<Commands, "move" | "paw">): void;
  /** The villager in the open conversation; undefined when there is none. */
  speaker(): string | undefined;
}

/** Makes the talker, with no conversation open. */
export function createTalker({
  dialogues,
  state,
  timeOfDay,
  onTalked,
  t,
  screens,
  view,
}: TalkerOptions): Talker {
  const rules = talkRules(state, timeOfDay);
  let box: DialogueBox | undefined;
  let tapped = false;
  let picked: number | undefined;

  function close() {
    box = undefined;
    screens.hide();
  }

  /** Opens the conversation, if the villager has something to say now. */
  function open(npcId: string) {
    const dialogue = dialogues.get(npcId);
    if (!dialogue) {
      console.warn(`Cannot talk to "${npcId}": it has no dialogue`);
      return;
    }
    try {
      const opened = new DialogueBox(
        startDialogue(dialogue, rules, rules),
        npcId,
        t,
      );
      view.show(opened);
      screens.show(view);
      box = opened;
    } catch (error) {
      if (error instanceof DialogueError && error.reason === "no_entry") {
        console.warn(`Cannot talk to "${npcId}": ${error.message}`);
      } else {
        console.error(error);
      }
    }
  }

  return {
    talkTo(npcId) {
      open(npcId);
      onTalked?.(npcId);
    },
    press() {
      tapped = true;
    },
    pick(index) {
      picked = index;
    },
    update(dtSeconds, { move, paw }) {
      if (!box) {
        return;
      }
      const input = { paw, tap: tapped, moveX: move.x, pick: picked };
      tapped = false;
      picked = undefined;
      try {
        box.update(dtSeconds, input);
        if (box.done()) {
          close();
        } else {
          view.show(box);
        }
      } catch (error) {
        // A broken dialogue must not keep the player from the rest of the game.
        console.error(error);
        close();
      }
    },
    speaker: () => box?.npc,
  };
}
