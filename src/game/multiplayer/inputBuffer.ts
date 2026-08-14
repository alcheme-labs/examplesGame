import type { CoopInputAction } from "./protocol";

export interface InputBuffer {
  capacity: number;
  actionsByPeer: Record<string, CoopInputAction[]>;
}

export function createInputBuffer(capacity = 16): InputBuffer {
  return {
    capacity: Math.max(1, Math.floor(capacity)),
    actionsByPeer: {}
  };
}

export function pushInputAction(buffer: InputBuffer, action: CoopInputAction): InputBuffer {
  const existing = buffer.actionsByPeer[action.playerId] ?? [];
  const latest = existing[existing.length - 1];

  if (latest && action.sequence <= latest.sequence) {
    return buffer;
  }

  const nextActions = [...existing, action].slice(-buffer.capacity);
  return {
    ...buffer,
    actionsByPeer: {
      ...buffer.actionsByPeer,
      [action.playerId]: nextActions
    }
  };
}

export function readLatestInputForPeer(buffer: InputBuffer, peerId: string) {
  const actions = buffer.actionsByPeer[peerId] ?? [];
  return actions[actions.length - 1] ?? null;
}
