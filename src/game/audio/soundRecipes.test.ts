import { describe, expect, it } from "vitest";

import { createAmbienceProfile, createSoundRecipe, type SoundCueName } from "./soundRecipes";

describe("createSoundRecipe", () => {
  it("builds a layered boss spawn cue with a long tail", () => {
    const recipe = createSoundRecipe("boss-spawn");

    expect(recipe.voices.length).toBeGreaterThan(1);
    expect(recipe.duration).toBeGreaterThan(0.8);
  });

  it("keeps pickup sounds short and bright", () => {
    const recipe = createSoundRecipe("scrap-pickup");

    expect(recipe.duration).toBeLessThan(0.25);
    expect(recipe.voices[0]?.wave).toBe("triangle");
  });

  it("gives weapon families distinct procedural signatures", () => {
    const pulse = createSoundRecipe("pulse-shot");
    const arc = createSoundRecipe("arc-shot");
    const flare = createSoundRecipe("flare-shot");

    expect(pulse.noise?.length).toBeGreaterThan(createSoundRecipe("player-shot").noise?.length ?? 0);
    expect(arc.noise?.some((voice) => voice.filterType === "bandpass")).toBe(true);
    expect(flare.duckAmbience).toBeGreaterThan(0);
  });

  it("keeps starter weapons out of thin biu-biu territory", () => {
    const pulse = createSoundRecipe("pulse-shot");
    const fan = createSoundRecipe("fan-shot");
    const pulseNoiseGain = pulse.noise?.reduce((sum, voice) => sum + voice.gain, 0) ?? 0;
    const pulseVoiceGain = pulse.voices.reduce((sum, voice) => sum + voice.gain, 0);
    const fanNoiseGain = fan.noise?.reduce((sum, voice) => sum + voice.gain, 0) ?? 0;
    const fanVoiceGain = fan.voices.reduce((sum, voice) => sum + voice.gain, 0);

    expect(pulse.duration).toBeGreaterThan(0.3);
    expect(pulse.voices.some((voice) => voice.startHz < 170 && voice.gain >= 0.04)).toBe(true);
    expect(pulse.noise?.length).toBeGreaterThanOrEqual(4);
    expect(pulseNoiseGain).toBeGreaterThan(pulseVoiceGain);

    expect(fan.duration).toBeGreaterThan(0.3);
    expect(fan.noise?.filter((voice) => (voice.delay ?? 0) > 0).length).toBeGreaterThanOrEqual(2);
    expect(fan.noise?.length).toBeGreaterThanOrEqual(4);
    expect(fanNoiseGain).toBeGreaterThan(fanVoiceGain);
  });

  it("adds charge and damage cues with noise layers for combat pressure", () => {
    const bossCharge = createSoundRecipe("boss-charge");
    const playerHurt = createSoundRecipe("player-hurt");

    expect(bossCharge.duration).toBeGreaterThan(0.6);
    expect(bossCharge.noise?.length).toBeGreaterThan(0);
    expect(playerHurt.duckAmbience).toBeGreaterThan(0);
  });

  it("keeps every declared cue schedulable", () => {
    const cues = [
      "ui-confirm",
      "launch-start",
      "player-shot",
      "pulse-shot",
      "arc-shot",
      "flare-shot",
      "fan-shot",
      "heavy-shot",
      "shield-shot",
      "enemy-shot",
      "enemy-charge",
      "boss-charge",
      "hit",
      "player-hurt",
      "enemy-destroyed",
      "scrap-pickup",
      "core-pickup",
      "draft-select",
      "stage-clear",
      "boss-spawn",
      "jam"
    ] satisfies SoundCueName[];

    for (const cue of cues) {
      const recipe = createSoundRecipe(cue);

      expect(recipe.duration).toBeGreaterThan(0);
      expect(recipe.voices.length + (recipe.noise?.length ?? 0)).toBeGreaterThan(0);
    }
  });

  it("defines a higher-energy ignition ambience than the ruin state", () => {
    const ruin = createAmbienceProfile("ruin");
    const ignition = createAmbienceProfile("ignition");

    expect(ignition.voices.length).toBeGreaterThanOrEqual(ruin.voices.length);
    expect(ignition.masterGain).toBeGreaterThan(ruin.masterGain);
  });
});
