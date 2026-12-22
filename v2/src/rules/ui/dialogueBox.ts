import type { Choice } from "../dialogue/dialogue";
import type { Runner } from "../dialogue/runner";
import { Typewriter } from "./typewriter";

/** What the player does to the dialogue box during one tick. */
export interface DialogueInput {
  /** Whether paw was pressed. */
  readonly paw: boolean;
  /** Whether the player tapped anywhere but on a choice button. */
  readonly tap: boolean;
  /** The way the player steers: below 0 is left, above 0 is right. */
  readonly moveX: number;
  /** The index of the choice button that was tapped, if any. */
  readonly pick?: number;
}

/**
 * The rules of the box that shows a conversation with a villager; drawing it is
 * up to the caller. It types out one line at a time. Paw or a tap shows the rest
 * of a line that is still typing, or moves on to the next one. On a question only
 * the buttons answer: a tap on one, or paw once left or right has highlighted
 * one. A tap beside them does nothing.
 */
export class DialogueBox {
  /** The villager's id, such as "mayor_owl". */
  readonly npc: string;
  private readonly runner: Runner;
  private readonly t: (key: string) => string;
  private typewriter: Typewriter;
  private highlight: number | undefined;

  /**
   * Shows the conversation that runner has started with the villager npc. t
   * looks up a line's text by its string-table key, in the player's language.
   */
  constructor(runner: Runner, npc: string, t: (key: string) => string) {
    this.runner = runner;
    this.npc = npc;
    this.t = t;
    this.typewriter = this.typeLine();
  }

  /** The string-table key of the villager's name. */
  nameKey(): string {
    return `npc.${this.npc}.name`;
  }

  /**
   * The portrait expression of the current line, such as "happy"; undefined once
   * the conversation is over.
   */
  face(): string | undefined {
    return this.runner.line()?.face;
  }

  /** The part of the current line typed so far, in the player's language. */
  text(): string {
    return this.typewriter.visible();
  }

  /**
   * The choice buttons to show, with string-table keys for their texts. It is
   * empty until a question has been typed out in full.
   */
  choices(): readonly Choice[] {
    return this.typewriter.done() ? this.runner.choices() : [];
  }

  /**
   * The index of the choice button that left or right has highlighted; undefined
   * when none is.
   */
  highlighted(): number | undefined {
    return this.highlight;
  }

  /** Whether the conversation is over. */
  done(): boolean {
    return this.runner.done();
  }

  /**
   * Turns one tick's input into the rest of the line, the next line or a choice,
   * then types the line on by dtSeconds. The input answers to what was shown
   * before this tick, so a pick without buttons showing does nothing. Passes on
   * the runner's error when choosing fails, and then stays on the question.
   */
  update(dtSeconds: number, input: DialogueInput): void {
    if (this.done()) {
      return;
    }
    this.handle(input);
    this.typewriter.update(dtSeconds);
  }

  private handle(input: DialogueInput): void {
    const choices = this.choices();
    const press = input.paw || input.tap;
    if (choices.length > 0) {
      this.answer(input, choices.length);
    } else if (press && !this.typewriter.done()) {
      this.typewriter.skip();
    } else if (press) {
      this.runner.advance();
      this.startLine();
    }
  }

  /** Handles the input on a question whose buttons are showing. */
  private answer({ paw, moveX, pick }: DialogueInput, count: number): void {
    if (moveX < 0) {
      this.highlight = 0;
    } else if (moveX > 0) {
      this.highlight = count - 1;
    }
    const picked = pick ?? (paw ? this.highlight : undefined);
    if (picked !== undefined) {
      this.runner.choose(picked);
      this.startLine();
    }
  }

  /** Begins the runner's current line, if any, with no button highlighted. */
  private startLine(): void {
    this.highlight = undefined;
    this.typewriter = this.typeLine();
  }

  private typeLine(): Typewriter {
    const line = this.runner.line();
    return new Typewriter(line ? this.t(line.text) : "");
  }
}
