import type { CampaignStage } from "../model/campaign";
import type { ArenaBounds } from "./player";

export interface CoverZone {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function createZone(id: string, x: number, y: number, width: number, height: number): CoverZone {
  return { id, x, y, width, height };
}

export function buildStageCoverZones(stage: CampaignStage): CoverZone[] {
  const protectedTargets =
    stage.objective.kind === "single-node" || stage.objective.kind === "hold-zone"
      ? [stage.objective.target]
      : stage.objective.kind === "dual-balance"
        ? [stage.objective.left, stage.objective.right]
        : stage.objective.kind === "pickup-deliver"
          ? [stage.objective.pickup, stage.objective.deliver]
          : stage.objective.kind === "sequential-nodes"
            ? stage.objective.targets
            : [];
  const derived = stage.landmarks
    .filter((landmark) => landmark.kind === "shelves" || landmark.kind === "reactor")
    .filter(
      (landmark) =>
        !protectedTargets.some(
          (target) =>
            target.x >= landmark.x - landmark.width / 2 &&
            target.x <= landmark.x + landmark.width / 2 &&
            target.y >= landmark.y - landmark.height / 2 &&
            target.y <= landmark.y + landmark.height / 2
        )
    )
    .map((landmark) =>
      createZone(
        `landmark-${landmark.id}`,
        landmark.x,
        landmark.y,
        Math.max(36, landmark.width * 0.78),
        Math.max(36, landmark.height * 0.78)
      )
    );

  if (stage.id === "stabilize-gates") {
    derived.push(createZone("gate-left-bulkhead", 336, 272, 92, 188));
    derived.push(createZone("gate-right-bulkhead", 624, 272, 92, 188));
  } else if (stage.id === "ignite-tower") {
    derived.push(createZone("tower-left-furnace", 254, 222, 94, 214));
    derived.push(createZone("tower-right-furnace", 706, 222, 94, 214));
  } else if (stage.id === "warden-blockade") {
    derived.push(createZone("blockade-left-pylon", 286, 248, 110, 220));
    derived.push(createZone("blockade-right-pylon", 674, 248, 110, 220));
  } else if (stage.id === "final-ignition") {
    derived.push(createZone("axis-left-clamp", 250, 190, 92, 180));
    derived.push(createZone("axis-right-clamp", 710, 190, 92, 180));
    derived.push(createZone("axis-center-clamp", 480, 344, 170, 88));
  }

  return derived;
}

export function resolveCircleAgainstCoverZones(
  position: { x: number; y: number },
  radius: number,
  zones: CoverZone[],
  arena: ArenaBounds
) {
  let x = position.x;
  let y = position.y;

  const minX = arena.padding + radius;
  const maxX = arena.width - arena.padding - radius;
  const minY = arena.padding + radius;
  const maxY = arena.height - arena.padding - radius;

  x = Math.min(maxX, Math.max(minX, x));
  y = Math.min(maxY, Math.max(minY, y));

  for (const zone of zones) {
    const left = zone.x - zone.width / 2 - radius;
    const right = zone.x + zone.width / 2 + radius;
    const top = zone.y - zone.height / 2 - radius;
    const bottom = zone.y + zone.height / 2 + radius;

    if (x <= left || x >= right || y <= top || y >= bottom) {
      continue;
    }

    const pushLeft = Math.abs(x - left);
    const pushRight = Math.abs(right - x);
    const pushTop = Math.abs(y - top);
    const pushBottom = Math.abs(bottom - y);
    const smallest = Math.min(pushLeft, pushRight, pushTop, pushBottom);

    if (smallest === pushLeft) {
      x = left;
    } else if (smallest === pushRight) {
      x = right;
    } else if (smallest === pushTop) {
      y = top;
    } else {
      y = bottom;
    }
  }

  return {
    x: Math.min(maxX, Math.max(minX, x)),
    y: Math.min(maxY, Math.max(minY, y))
  };
}

export function resolveEntityAgainstCoverZones<T extends { x: number; y: number }>(
  entity: T,
  zones: CoverZone[],
  arena: ArenaBounds,
  radius: number
) {
  const resolved = resolveCircleAgainstCoverZones(entity, radius, zones, arena);

  return {
    ...entity,
    x: resolved.x,
    y: resolved.y
  };
}
