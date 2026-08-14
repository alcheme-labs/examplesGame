import { COOP_SNAPSHOT_HZ } from "./coopConfig";
import {
  createInputBuffer,
  pushInputAction,
  readLatestInputForPeer,
  type InputBuffer
} from "./inputBuffer";
import type { CoopInputAction } from "./protocol";

export interface StateSyncController {
  receiveInput(action: CoopInputAction): void;
  getInputBuffer(): InputBuffer;
  getLatestInput(peerId: string): CoopInputAction | null;
  maybePublishSnapshot(nowMs: number): boolean;
}

export function createStateSyncController(input: {
  role: "host" | "player";
  localPeerId: string;
  onSnapshotDue: (nowMs: number) => void;
  snapshotHz?: number;
}): StateSyncController {
  let inputBuffer = createInputBuffer(16);
  let lastSnapshotAt = 0;
  const snapshotHz = input.snapshotHz ?? COOP_SNAPSHOT_HZ;

  return {
    receiveInput(action) {
      if (input.role !== "host") {
        return;
      }
      inputBuffer = pushInputAction(inputBuffer, action);
    },
    getInputBuffer() {
      return inputBuffer;
    },
    getLatestInput(peerId) {
      return readLatestInputForPeer(inputBuffer, peerId);
    },
    maybePublishSnapshot(nowMs) {
      if (input.role !== "host") {
        return false;
      }
      const minIntervalMs = 1000 / snapshotHz;
      if (nowMs - lastSnapshotAt < minIntervalMs) {
        return false;
      }
      lastSnapshotAt = nowMs;
      input.onSnapshotDue(nowMs);
      return true;
    }
  };
}
