export interface ArenaBounds {
  width: number;
  height: number;
  padding: number;
}

export interface PlayerState {
  x: number;
  y: number;
  speed: number;
  radius: number;
  hull: number;
  maxHull: number;
  heat: number;
  maxHeat: number;
}

export function createPlayerState(arena: ArenaBounds): PlayerState {
  return {
    x: arena.width / 2,
    y: arena.height / 2,
    speed: 220,
    radius: 16,
    hull: 100,
    maxHull: 100,
    heat: 0,
    maxHeat: 100
  };
}

export function movePlayer(
  player: PlayerState,
  input: { x: number; y: number },
  arena: ArenaBounds,
  deltaSeconds: number
): PlayerState {
  const length = Math.hypot(input.x, input.y);
  const normalized =
    length > 1
      ? {
          x: input.x / length,
          y: input.y / length
        }
      : input;

  const nextX = player.x + normalized.x * player.speed * deltaSeconds;
  const nextY = player.y + normalized.y * player.speed * deltaSeconds;
  const minX = arena.padding + player.radius;
  const maxX = arena.width - arena.padding - player.radius;
  const minY = arena.padding + player.radius;
  const maxY = arena.height - arena.padding - player.radius;

  return {
    ...player,
    x: Math.min(maxX, Math.max(minX, nextX)),
    y: Math.min(maxY, Math.max(minY, nextY))
  };
}
