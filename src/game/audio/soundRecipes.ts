export type SoundCueName =
  | "ui-confirm"
  | "launch-start"
  | "player-shot"
  | "pulse-shot"
  | "arc-shot"
  | "flare-shot"
  | "fan-shot"
  | "heavy-shot"
  | "shield-shot"
  | "enemy-shot"
  | "enemy-charge"
  | "boss-charge"
  | "hit"
  | "player-hurt"
  | "enemy-destroyed"
  | "scrap-pickup"
  | "core-pickup"
  | "draft-select"
  | "stage-clear"
  | "boss-spawn"
  | "jam";

export type AmbienceMood = "ruin" | "pressure" | "ignition" | "afterglow";

export interface SoundVoiceRecipe {
  wave: OscillatorType;
  startHz: number;
  endHz: number;
  gain: number;
  attack: number;
  decay: number;
  delay?: number;
  detune?: number;
  drive?: number;
  filterHz?: number;
  filterType?: BiquadFilterType;
  filterQ?: number;
}

export interface NoiseVoiceRecipe {
  gain: number;
  attack: number;
  decay: number;
  filterHz: number;
  endFilterHz?: number;
  filterType?: BiquadFilterType;
  filterQ?: number;
  delay?: number;
}

export interface SoundRecipe {
  duration: number;
  voices: SoundVoiceRecipe[];
  noise?: NoiseVoiceRecipe[];
  duckAmbience?: number;
}

export interface AmbienceVoiceRecipe {
  wave: OscillatorType;
  hz: number;
  gain: number;
  detune?: number;
}

export interface AmbienceProfile {
  masterGain: number;
  voices: AmbienceVoiceRecipe[];
}

export function createSoundRecipe(cue: SoundCueName): SoundRecipe {
  switch (cue) {
    case "player-shot":
      return {
        duration: 0.24,
        voices: [
          { wave: "triangle", startHz: 88, endHz: 62, gain: 0.038, attack: 0.001, decay: 0.16, filterHz: 180, filterType: "lowpass" }
        ],
        noise: [
          { gain: 0.064, attack: 0.001, decay: 0.028, filterHz: 6200, filterType: "highpass", filterQ: 0.7 },
          { gain: 0.042, attack: 0.001, decay: 0.07, filterHz: 1700, endFilterHz: 820, filterType: "bandpass", filterQ: 2.1 },
          { gain: 0.035, attack: 0.001, decay: 0.16, filterHz: 210, filterType: "lowpass", filterQ: 0.85 }
        ],
        duckAmbience: 0.1
      };
    case "ui-confirm":
      return {
        duration: 0.2,
        voices: [
          { wave: "triangle", startHz: 520, endHz: 780, gain: 0.058, attack: 0.002, decay: 0.14 },
          { wave: "sine", startHz: 1040, endHz: 1320, gain: 0.026, attack: 0.008, decay: 0.19, delay: 0.028 }
        ]
      };
    case "launch-start":
      return {
        duration: 0.66,
        voices: [
          { wave: "sawtooth", startHz: 76, endHz: 138, gain: 0.074, attack: 0.015, decay: 0.58 },
          { wave: "triangle", startHz: 152, endHz: 304, gain: 0.05, attack: 0.025, decay: 0.48 },
          { wave: "sine", startHz: 608, endHz: 912, gain: 0.032, attack: 0.04, decay: 0.58, delay: 0.08 }
        ],
        noise: [{ gain: 0.035, attack: 0.01, decay: 0.24, filterHz: 860, filterType: "lowpass" }],
        duckAmbience: 0.18
      };
    case "pulse-shot":
      return {
        duration: 0.32,
        voices: [
          { wave: "triangle", startHz: 96, endHz: 56, gain: 0.052, attack: 0.001, decay: 0.18, filterHz: 190, filterType: "lowpass" },
          { wave: "sawtooth", startHz: 46, endHz: 39, gain: 0.032, attack: 0.004, decay: 0.28, delay: 0.012, drive: 0.54, filterHz: 140, filterType: "lowpass" }
        ],
        noise: [
          { gain: 0.095, attack: 0.001, decay: 0.026, filterHz: 6800, filterType: "highpass", filterQ: 0.72 },
          { gain: 0.078, attack: 0.001, decay: 0.055, filterHz: 2400, endFilterHz: 920, filterType: "bandpass", filterQ: 2.8 },
          { gain: 0.056, attack: 0.001, decay: 0.18, filterHz: 240, filterType: "lowpass", filterQ: 0.78 },
          { gain: 0.034, attack: 0.001, decay: 0.09, filterHz: 3800, endFilterHz: 1600, filterType: "bandpass", filterQ: 3.2, delay: 0.045 }
        ],
        duckAmbience: 0.18
      };
    case "arc-shot":
      return {
        duration: 0.28,
        voices: [
          { wave: "triangle", startHz: 82, endHz: 52, gain: 0.03, attack: 0.001, decay: 0.19, filterHz: 170, filterType: "lowpass" }
        ],
        noise: [
          { gain: 0.072, attack: 0.001, decay: 0.032, filterHz: 6200, filterType: "highpass", filterQ: 0.76 },
          { gain: 0.05, attack: 0.001, decay: 0.11, filterHz: 3600, endFilterHz: 1800, filterType: "bandpass", filterQ: 5.4 },
          { gain: 0.03, attack: 0.001, decay: 0.13, filterHz: 1500, endFilterHz: 700, filterType: "bandpass", filterQ: 3.4, delay: 0.052 }
        ],
        duckAmbience: 0.1
      };
    case "flare-shot":
      return {
        duration: 0.36,
        voices: [
          { wave: "triangle", startHz: 92, endHz: 44, gain: 0.054, attack: 0.002, decay: 0.3, filterHz: 180, filterType: "lowpass" },
          { wave: "sawtooth", startHz: 38, endHz: 34, gain: 0.035, attack: 0.006, decay: 0.34, drive: 0.7, filterHz: 140, filterType: "lowpass" }
        ],
        noise: [
          { gain: 0.086, attack: 0.001, decay: 0.05, filterHz: 5200, filterType: "highpass", filterQ: 0.7 },
          { gain: 0.076, attack: 0.001, decay: 0.22, filterHz: 620, endFilterHz: 280, filterType: "lowpass", filterQ: 0.86 },
          { gain: 0.03, attack: 0.001, decay: 0.08, filterHz: 3100, endFilterHz: 1300, filterType: "bandpass", filterQ: 2.4 }
        ],
        duckAmbience: 0.24
      };
    case "fan-shot":
      return {
        duration: 0.31,
        voices: [
          { wave: "triangle", startHz: 92, endHz: 62, gain: 0.036, attack: 0.001, decay: 0.2, filterHz: 180, filterType: "lowpass" }
        ],
        noise: [
          { gain: 0.056, attack: 0.001, decay: 0.03, filterHz: 5600, filterType: "highpass", filterQ: 0.72 },
          { gain: 0.048, attack: 0.001, decay: 0.042, filterHz: 4400, endFilterHz: 1800, filterType: "bandpass", filterQ: 2.6, delay: 0.05 },
          { gain: 0.044, attack: 0.001, decay: 0.05, filterHz: 3800, endFilterHz: 1500, filterType: "bandpass", filterQ: 2.6, delay: 0.1 },
          { gain: 0.032, attack: 0.001, decay: 0.17, filterHz: 260, filterType: "lowpass", filterQ: 0.82 }
        ],
        duckAmbience: 0.12
      };
    case "heavy-shot":
      return {
        duration: 0.42,
        voices: [
          { wave: "triangle", startHz: 72, endHz: 34, gain: 0.07, attack: 0.003, decay: 0.36, filterHz: 160, filterType: "lowpass" },
          { wave: "sawtooth", startHz: 34, endHz: 30, gain: 0.052, attack: 0.006, decay: 0.4, drive: 0.86, filterHz: 120, filterType: "lowpass" }
        ],
        noise: [
          { gain: 0.105, attack: 0.001, decay: 0.035, filterHz: 5200, filterType: "highpass", filterQ: 0.68 },
          { gain: 0.082, attack: 0.001, decay: 0.24, filterHz: 420, endFilterHz: 160, filterType: "lowpass", filterQ: 0.76 },
          { gain: 0.05, attack: 0.001, decay: 0.08, filterHz: 1800, endFilterHz: 700, filterType: "bandpass", filterQ: 2.2, delay: 0.028 }
        ],
        duckAmbience: 0.3
      };
    case "shield-shot":
      return {
        duration: 0.28,
        voices: [
          { wave: "sine", startHz: 235, endHz: 340, gain: 0.052, attack: 0.006, decay: 0.23, filterHz: 780, filterType: "lowpass" },
          { wave: "triangle", startHz: 470, endHz: 310, gain: 0.026, attack: 0.002, decay: 0.18, delay: 0.018 },
          { wave: "sine", startHz: 940, endHz: 700, gain: 0.015, attack: 0.006, decay: 0.24, delay: 0.034 }
        ],
        noise: [{ gain: 0.016, attack: 0.001, decay: 0.1, filterHz: 1800, filterType: "bandpass", filterQ: 1.8 }],
        duckAmbience: 0.06
      };
    case "enemy-shot":
      return {
        duration: 0.18,
        voices: [{ wave: "square", startHz: 420, endHz: 240, gain: 0.05, attack: 0.002, decay: 0.16 }],
        noise: [{ gain: 0.016, attack: 0.001, decay: 0.08, filterHz: 1800, filterType: "bandpass" }]
      };
    case "enemy-charge":
      return {
        duration: 0.48,
        voices: [
          { wave: "sawtooth", startHz: 130, endHz: 360, gain: 0.045, attack: 0.012, decay: 0.42 },
          { wave: "square", startHz: 65, endHz: 92, gain: 0.018, attack: 0.012, decay: 0.45 }
        ],
        noise: [{ gain: 0.012, attack: 0.01, decay: 0.36, filterHz: 1200, filterType: "bandpass" }]
      };
    case "boss-charge":
      return {
        duration: 0.74,
        voices: [
          { wave: "sawtooth", startHz: 64, endHz: 170, gain: 0.074, attack: 0.02, decay: 0.68 },
          { wave: "triangle", startHz: 128, endHz: 260, gain: 0.04, attack: 0.03, decay: 0.62 },
          { wave: "square", startHz: 32, endHz: 42, gain: 0.018, attack: 0.02, decay: 0.72 }
        ],
        noise: [{ gain: 0.026, attack: 0.012, decay: 0.54, filterHz: 520, filterType: "lowpass" }],
        duckAmbience: 0.16
      };
    case "hit":
      return {
        duration: 0.18,
        voices: [{ wave: "sawtooth", startHz: 180, endHz: 90, gain: 0.055, attack: 0.001, decay: 0.13 }],
        noise: [{ gain: 0.035, attack: 0.001, decay: 0.06, filterHz: 1600, filterType: "bandpass" }]
      };
    case "player-hurt":
      return {
        duration: 0.34,
        voices: [
          { wave: "sawtooth", startHz: 170, endHz: 64, gain: 0.082, attack: 0.001, decay: 0.3 },
          { wave: "square", startHz: 84, endHz: 42, gain: 0.025, attack: 0.001, decay: 0.26 }
        ],
        noise: [{ gain: 0.032, attack: 0.001, decay: 0.12, filterHz: 720, filterType: "lowpass" }],
        duckAmbience: 0.2
      };
    case "enemy-destroyed":
      return {
        duration: 0.34,
        voices: [
          { wave: "sawtooth", startHz: 260, endHz: 62, gain: 0.082, attack: 0.002, decay: 0.26 },
          { wave: "triangle", startHz: 140, endHz: 42, gain: 0.042, attack: 0.002, decay: 0.32 }
        ],
        noise: [{ gain: 0.045, attack: 0.001, decay: 0.18, filterHz: 760, filterType: "lowpass" }],
        duckAmbience: 0.12
      };
    case "scrap-pickup":
      return {
        duration: 0.12,
        voices: [{ wave: "triangle", startHz: 820, endHz: 1040, gain: 0.05, attack: 0.001, decay: 0.1 }]
      };
    case "core-pickup":
      return {
        duration: 0.34,
        voices: [
          { wave: "triangle", startHz: 360, endHz: 720, gain: 0.046, attack: 0.003, decay: 0.24 },
          { wave: "sine", startHz: 720, endHz: 1080, gain: 0.028, attack: 0.018, decay: 0.32 }
        ]
      };
    case "draft-select":
      return {
        duration: 0.22,
        voices: [
          { wave: "triangle", startHz: 420, endHz: 660, gain: 0.05, attack: 0.002, decay: 0.18 },
          { wave: "sine", startHz: 630, endHz: 880, gain: 0.04, attack: 0.002, decay: 0.22 }
        ]
      };
    case "stage-clear":
      return {
        duration: 0.72,
        voices: [
          { wave: "triangle", startHz: 220, endHz: 440, gain: 0.048, attack: 0.006, decay: 0.34 },
          { wave: "sine", startHz: 330, endHz: 660, gain: 0.04, attack: 0.03, decay: 0.52, delay: 0.08 },
          { wave: "triangle", startHz: 660, endHz: 990, gain: 0.024, attack: 0.04, decay: 0.58, delay: 0.16 }
        ],
        duckAmbience: 0.1
      };
    case "boss-spawn":
      return {
        duration: 1.05,
        voices: [
          { wave: "sawtooth", startHz: 110, endHz: 55, gain: 0.09, attack: 0.01, decay: 1.02 },
          { wave: "triangle", startHz: 220, endHz: 110, gain: 0.05, attack: 0.02, decay: 0.88 }
        ],
        noise: [{ gain: 0.035, attack: 0.02, decay: 0.72, filterHz: 480, filterType: "lowpass" }],
        duckAmbience: 0.24
      };
    case "jam":
      return {
        duration: 0.44,
        voices: [
          { wave: "square", startHz: 190, endHz: 95, gain: 0.08, attack: 0.001, decay: 0.38 },
          { wave: "sawtooth", startHz: 130, endHz: 70, gain: 0.05, attack: 0.001, decay: 0.44 }
        ],
        noise: [{ gain: 0.042, attack: 0.001, decay: 0.16, filterHz: 540, filterType: "lowpass" }],
        duckAmbience: 0.28
      };
  }
}

export function createAmbienceProfile(mood: AmbienceMood): AmbienceProfile {
  switch (mood) {
    case "pressure":
      return {
        masterGain: 0.072,
        voices: [
          { wave: "triangle", hz: 64, gain: 0.035 },
          { wave: "sawtooth", hz: 128, gain: 0.018, detune: -7 },
          { wave: "square", hz: 6, gain: 0.005 }
        ]
      };
    case "ignition":
      return {
        masterGain: 0.11,
        voices: [
          { wave: "triangle", hz: 72, gain: 0.04 },
          { wave: "sawtooth", hz: 146, gain: 0.024, detune: 9 },
          { wave: "triangle", hz: 292, gain: 0.013, detune: -4 },
          { wave: "square", hz: 8, gain: 0.006 }
        ]
      };
    case "afterglow":
      return {
        masterGain: 0.058,
        voices: [
          { wave: "triangle", hz: 82, gain: 0.026 },
          { wave: "sine", hz: 246, gain: 0.012, detune: 3 }
        ]
      };
    case "ruin":
    default:
      return {
        masterGain: 0.042,
        voices: [
          { wave: "triangle", hz: 52, gain: 0.024 },
          { wave: "sine", hz: 104, gain: 0.01, detune: -5 }
        ]
      };
  }
}
