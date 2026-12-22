import type { Vec } from "../geom/geom";
import { type Facing, toward } from "./facing";

/**
 * How far behind its leader a follower stands, measured along the path the
 * leader walked, in world units: about a step.
 */
export const FOLLOW_DISTANCE = 0.875;

/**
 * A companion that walks a step behind its leader. It records the leader's
 * positions and stands on that trail FOLLOW_DISTANCE behind the leader, so it
 * rounds corners where the leader did. It ignores walls: the leader walked the
 * trail, so the trail is clear.
 */
export class Follower {
  /** Where the follower's feet touch the ground, in world units. */
  pos: Vec;
  facing: Facing = "down";

  /**
   * The path from the follower to the leader's last recorded position, oldest
   * point first. The first point is always where the follower stands.
   */
  private trail: Vec[];

  constructor(pos: Vec) {
    this.pos = pos;
    this.trail = [pos];
  }

  /**
   * Puts the follower at pos and forgets the trail, as when it arrives on
   * another map. The facing is kept.
   */
  place(pos: Vec): void {
    this.pos = pos;
    this.trail = [pos];
  }

  /**
   * Records that the leader's feet are at leader and moves the follower to the
   * point on the trail FOLLOW_DISTANCE behind it. While the trail is shorter
   * than that, the follower stays where it is. A leader that has not moved since
   * the last update leaves the follower as it is.
   */
  update(leader: Vec): void {
    if (leader.sub(this.trail[this.trail.length - 1]).isZero()) {
      return;
    }
    this.trail.push(leader);

    let remaining = FOLLOW_DISTANCE;
    for (let i = this.trail.length - 1; i > 0; i--) {
      const segment = this.trail[i].sub(this.trail[i - 1]);
      const length = segment.len();
      if (length < remaining) {
        remaining -= length;
        continue;
      }
      const next = this.trail[i].sub(segment.scale(remaining / length));
      this.facing = toward(this.facing, next.sub(this.pos));
      this.pos = next;
      this.trail = [next, ...this.trail.slice(i)];
      return;
    }
  }
}
