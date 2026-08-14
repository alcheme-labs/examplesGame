export interface WaveDefinition {
  id?: string;
  label: string;
  duration: number;
  spawnInterval: number;
  maxSpawns: number;
  enemyKinds: string[];
  bossKind?: string;
}

export function getWaveEnemyKind(wave: WaveDefinition, spawnIndex: number) {
  return wave.enemyKinds[spawnIndex % wave.enemyKinds.length];
}

export const WAVE_DEFINITIONS: WaveDefinition[] = [
  {
    id: "forge-warmup",
    label: "Forge Warmup",
    duration: 12,
    spawnInterval: 1,
    maxSpawns: 8,
    enemyKinds: ["scrapling"]
  },
  {
    id: "pressure-breach",
    label: "Pressure Breach",
    duration: 15,
    spawnInterval: 0.82,
    maxSpawns: 14,
    enemyKinds: ["scrapling", "rammer"]
  },
  {
    id: "crossfire-quarry",
    label: "Crossfire Quarry",
    duration: 18,
    spawnInterval: 0.92,
    maxSpawns: 15,
    enemyKinds: ["scrapling", "shard-caster", "crusher"]
  },
  {
    id: "warden-crucible",
    label: "Warden Crucible",
    duration: 24,
    spawnInterval: 1,
    maxSpawns: 12,
    enemyKinds: ["rammer", "shard-caster", "crusher"],
    bossKind: "forge-warden"
  }
];
