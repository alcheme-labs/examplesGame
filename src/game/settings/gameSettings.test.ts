import { describe, expect, it } from "vitest";

import {
  clampVolume,
  createDefaultSettings,
  parseStoredSettings,
  serializeSettings,
  updateSettings
} from "./gameSettings";

describe("gameSettings", () => {
  it("preserves the detected default locale", () => {
    expect(createDefaultSettings("zh")).toMatchObject({
      locale: "zh",
      masterVolume: 0.8,
      muted: false
    });
  });

  it("clamps volume to the supported range", () => {
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(0.45)).toBe(0.45);
    expect(clampVolume(2)).toBe(1);
    expect(clampVolume(Number.NaN)).toBe(0.8);
  });

  it("updates muted state without losing other settings", () => {
    const updated = updateSettings(createDefaultSettings("en"), { muted: true });

    expect(updated).toEqual({
      locale: "en",
      masterVolume: 0.8,
      muted: true
    });
  });

  it("round-trips through JSON storage", () => {
    const settings = updateSettings(createDefaultSettings("zh"), {
      masterVolume: 0.55,
      muted: true
    });

    expect(parseStoredSettings(serializeSettings(settings), "zh")).toEqual(settings);
  });

  it("keeps the already-resolved locale while restoring audio settings", () => {
    const stored = serializeSettings({
      locale: "zh",
      masterVolume: 0.55,
      muted: true
    });

    expect(parseStoredSettings(stored, "en")).toEqual({
      locale: "en",
      masterVolume: 0.55,
      muted: true
    });
  });
});
