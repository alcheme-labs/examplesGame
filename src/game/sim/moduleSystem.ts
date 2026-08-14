export type LoadoutLayout = Array<string | null>;

export function createEmptyLoadout(slotCount: number): LoadoutLayout {
  return Array.from({ length: slotCount }, () => null);
}

export function installModule(layout: LoadoutLayout, moduleId: string) {
  const slotIndex = layout.findIndex((slot) => slot === null);

  if (slotIndex === -1) {
    return {
      layout: [...layout],
      slotIndex: null
    };
  }

  const nextLayout = [...layout];
  nextLayout[slotIndex] = moduleId;

  return {
    layout: nextLayout,
    slotIndex
  };
}

export function getSlotWorldPosition(
  center: { x: number; y: number },
  config: {
    slotIndex: number;
    slotCount: number;
    radius: number;
    rotation: number;
  }
) {
  const angle = (Math.PI * 2 * config.slotIndex) / config.slotCount - Math.PI / 2 + config.rotation;

  return {
    x: center.x + Math.cos(angle) * config.radius,
    y: center.y + Math.sin(angle) * config.radius
  };
}
