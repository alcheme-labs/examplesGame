export type PatternEnemyKind =
  | "scrapling"
  | "rammer"
  | "sniper-drone"
  | "crusher"
  | "shard-caster"
  | "relay-leech"
  | "siege-priest"
  | "forge-warden";

export interface EnemyVectorState {
  x: number;
  y: number;
}

export interface EnemyAttackPlan {
  attackName: string;
  telegraphSeconds: number;
  cooldown: number;
  speed: number;
  damage: number;
  radius: number;
  color: number;
  shots: Array<{
    dx: number;
    dy: number;
  }>;
}

function normalize(x: number, y: number) {
  const length = Math.hypot(x, y) || 1;

  return {
    x: x / length,
    y: y / length
  };
}

export function computeEnemySteering(
  kind: PatternEnemyKind,
  enemy: EnemyVectorState,
  player: EnemyVectorState,
  clockMs: number,
  objectiveAnchor?: EnemyVectorState
) {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const distance = Math.hypot(dx, dy) || 1;

  if (kind === "shard-caster") {
    if (distance < 170) {
      return normalize(-dx, -dy);
    }

    if (distance > 255) {
      return normalize(dx, dy);
    }

    const clockwise = Math.floor(clockMs / 700) % 2 === 0 ? 1 : -1;
    const tangent = normalize((-dy / distance) * clockwise, (dx / distance) * clockwise);

    return normalize(tangent.x + dx / distance / 3, tangent.y + dy / distance / 3);
  }

  if (kind === "forge-warden") {
    return normalize(dx + Math.sin(clockMs / 380) * 160, dy);
  }

  if (kind === "relay-leech") {
    if (objectiveAnchor) {
      const anchorDx = objectiveAnchor.x - enemy.x;
      const anchorDy = objectiveAnchor.y - enemy.y;

      return normalize(anchorDx * 1.35, anchorDy * 1.35);
    }

    return normalize(dx, dy);
  }

  if (kind === "siege-priest") {
    if (distance < 220) {
      return normalize(-dx, -dy);
    }

    if (distance > 320) {
      return normalize(dx, dy);
    }

    const clockwise = Math.floor(clockMs / 900) % 2 === 0 ? 1 : -1;
    return normalize((-dy / distance) * clockwise, (dx / distance) * clockwise);
  }

  if (kind === "crusher" && distance > 150) {
    return normalize(dx * 1.25, dy * 1.25);
  }

  return normalize(dx, dy);
}

function createShotDirections(baseAngle: number, count: number, spreadAngle: number) {
  const centerIndex = (count - 1) / 2;

  return Array.from({ length: count }, (_, index) => {
    const angle = baseAngle + (index - centerIndex) * spreadAngle;

    return {
      dx: Math.cos(angle),
      dy: Math.sin(angle)
    };
  });
}

export function buildEnemyAttackPlan(
  kind: PatternEnemyKind,
  enemy: EnemyVectorState,
  player: EnemyVectorState,
  options?: {
    hpRatio?: number;
  }
): EnemyAttackPlan | null {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const distance = Math.hypot(dx, dy);

  if (kind === "shard-caster" && distance <= 340) {
    const shot = normalize(dx, dy);

    return {
      attackName: "Needle Line",
      telegraphSeconds: 0.34,
      cooldown: 1.65,
      speed: 260,
      damage: 12,
      radius: 5,
      color: 0x9ddfff,
      shots: [{ dx: shot.x, dy: shot.y }]
    };
  }

  if (kind === "forge-warden" && distance <= 440) {
    const hpRatio = options?.hpRatio ?? 1;
    const latePhase = hpRatio <= 0.4;

    return {
      attackName: latePhase ? "Breach Fan" : "Axis Salvo",
      telegraphSeconds: latePhase ? 0.42 : 0.55,
      cooldown: latePhase ? 1.1 : 1.9,
      speed: latePhase ? 300 : 240,
      damage: latePhase ? 17 : 14,
      radius: latePhase ? 7 : 6,
      color: latePhase ? 0xff8a80 : 0xffc36b,
      shots: createShotDirections(Math.atan2(dy, dx), latePhase ? 8 : 5, latePhase ? 0.14 : 0.18)
    };
  }

  if (kind === "siege-priest" && distance <= 460) {
    return {
      attackName: "Bombard Litany",
      telegraphSeconds: 0.72,
      cooldown: 2.1,
      speed: 240,
      damage: 18,
      radius: 8,
      color: 0xffa15d,
      shots: createShotDirections(Math.atan2(dy, dx), 3, 0.16)
    };
  }

  return null;
}
