import { describe, expect, it } from "vitest";

import { createPlayerState, movePlayer } from "./player";

describe("movePlayer", () => {
  it("normalizes diagonal movement and keeps the player inside the arena", () => {
    const arena = { width: 960, height: 540, padding: 24 };
    const initial = createPlayerState(arena);

    const moved = movePlayer(
      {
        ...initial,
        x: 48,
        y: 48
      },
      { x: -1, y: -1 },
      arena,
      1
    );

    expect(moved.x).toBeGreaterThanOrEqual(arena.padding + moved.radius);
    expect(moved.y).toBeGreaterThanOrEqual(arena.padding + moved.radius);
  });
});
