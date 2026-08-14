import {
  createAmbienceProfile,
  createSoundRecipe,
  type AmbienceMood,
  type SoundCueName
} from "./soundRecipes";

export class SoundDirector {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private activeMood: AmbienceMood | null = null;
  private ambienceBaseGain = 0.0001;
  private ambienceIntensity = 0;
  private ambienceVoices: Array<{ oscillator: OscillatorNode; gain: GainNode }> = [];
  private noiseBuffer: AudioBuffer | null = null;
  private requestedCueCounts = new Map<SoundCueName, number>();
  private playedCueCounts = new Map<SoundCueName, number>();
  private lastRequestedCue: SoundCueName | null = null;
  private lastPlayedCue: SoundCueName | null = null;
  private pendingCues: Array<{ cue: SoundCueName; gainScale: number }> = [];
  private masterVolume = 0.34;
  private muted = false;

  unlock() {
    if (typeof window === "undefined") {
      return;
    }

    const AudioContextClass =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextClass) {
      return;
    }

    if (!this.context) {
      this.context = new AudioContextClass();
      this.masterGain = this.context.createGain();
      this.applyMasterGain();
      this.masterGain.connect(this.context.destination);
      this.ambienceGain = this.context.createGain();
      this.ambienceGain.gain.value = 0.0001;
      this.ambienceGain.connect(this.masterGain);
    }

    if (this.context.state === "suspended") {
      void this.context.resume().then(() => this.flushPendingCues());
    } else {
      this.flushPendingCues();
    }
  }

  play(cue: SoundCueName, gainScale = 1) {
    this.recordCueRequest(cue);

    if (!this.context || !this.masterGain || this.context.state !== "running") {
      this.queuePendingCue(cue, gainScale);
      return;
    }

    this.playNow(cue, gainScale);
  }

  private playNow(cue: SoundCueName, gainScale = 1) {
    if (!this.context || !this.masterGain || this.context.state !== "running") {
      return;
    }

    const recipe = createSoundRecipe(cue);
    const now = this.context.currentTime;

    for (const voice of recipe.voices) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      const startAt = now + (voice.delay ?? 0);
      oscillator.type = voice.wave;
      oscillator.frequency.setValueAtTime(Math.max(20, voice.startHz), startAt);
      oscillator.detune.setValueAtTime(voice.detune ?? 0, startAt);
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(20, voice.endHz),
        startAt + voice.decay
      );

      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(voice.gain * gainScale, startAt + voice.attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + voice.decay);

      let voiceOutput: AudioNode = oscillator;
      if (voice.drive && voice.drive > 0) {
        const shaper = this.context.createWaveShaper();
        shaper.curve = this.createDriveCurve(voice.drive);
        shaper.oversample = "2x";
        voiceOutput.connect(shaper);
        voiceOutput = shaper;
      }

      if (voice.filterHz) {
        const filter = this.context.createBiquadFilter();
        filter.type = voice.filterType ?? "lowpass";
        filter.frequency.setValueAtTime(Math.max(20, voice.filterHz), startAt);
        filter.Q.setValueAtTime(voice.filterQ ?? (filter.type === "bandpass" ? 2.4 : 0.8), startAt);
        voiceOutput.connect(filter);
        voiceOutput = filter;
      }

      voiceOutput.connect(gain);
      gain.connect(this.masterGain);

      oscillator.start(startAt);
      oscillator.stop(startAt + voice.decay + 0.08);
    }

    for (const voice of recipe.noise ?? []) {
      const source = this.context.createBufferSource();
      const filter = this.context.createBiquadFilter();
      const gain = this.context.createGain();
      const startAt = now + (voice.delay ?? 0);

      source.buffer = this.getNoiseBuffer();
      filter.type = voice.filterType ?? "bandpass";
      filter.frequency.setValueAtTime(Math.max(20, voice.filterHz), startAt);
      if (voice.endFilterHz && voice.endFilterHz !== voice.filterHz) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(20, voice.endFilterHz), startAt + voice.decay);
      }
      filter.Q.setValueAtTime(voice.filterQ ?? (filter.type === "bandpass" ? 2.6 : 0.8), startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(voice.gain * gainScale, startAt + voice.attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + voice.decay);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      source.start(startAt);
      source.stop(startAt + voice.decay + 0.06);
    }

    if (recipe.duckAmbience && this.ambienceGain) {
      this.duckAmbience(recipe.duckAmbience, recipe.duration);
    }

    this.recordCuePlayed(cue);
  }

  setAmbience(mood: AmbienceMood) {
    if (!this.context || !this.masterGain || !this.ambienceGain || this.context.state !== "running") {
      return;
    }

    if (this.activeMood === mood) {
      return;
    }

    const now = this.context.currentTime;
    const profile = createAmbienceProfile(mood);
    this.ambienceBaseGain = profile.masterGain;

    this.ambienceGain.gain.cancelScheduledValues(now);
    this.ambienceGain.gain.setValueAtTime(Math.max(0.0001, this.ambienceGain.gain.value), now);
    this.ambienceGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    for (const voice of this.ambienceVoices) {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
      voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      voice.oscillator.stop(now + 0.22);
    }
    this.ambienceVoices = [];

    this.activeMood = mood;

    for (const voice of profile.voices) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = voice.wave;
      oscillator.frequency.setValueAtTime(Math.max(1, voice.hz), now);
      oscillator.detune.setValueAtTime(voice.detune ?? 0, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(voice.gain, now + 0.22);
      oscillator.connect(gain);
      gain.connect(this.ambienceGain);
      oscillator.start(now);
      this.ambienceVoices.push({ oscillator, gain });
    }

    this.ambienceGain.gain.setValueAtTime(0.0001, now);
    this.ambienceGain.gain.linearRampToValueAtTime(this.getAmbienceTargetGain(), now + 0.24);
  }

  setIntensity(intensity: number) {
    this.ambienceIntensity = Math.max(0, Math.min(1, intensity));

    if (!this.context || !this.ambienceGain || this.context.state !== "running") {
      return;
    }

    const now = this.context.currentTime;
    this.ambienceGain.gain.cancelScheduledValues(now);
    this.ambienceGain.gain.setTargetAtTime(this.getAmbienceTargetGain(), now, 0.22);
  }

  setMasterVolume(value: number) {
    this.masterVolume = Math.max(0, Math.min(1, value)) * 0.42;
    this.applyMasterGain();
  }

  setMuted(isMuted: boolean) {
    this.muted = isMuted;
    this.applyMasterGain();
  }

  getDebugState() {
    return {
      unlocked: this.context?.state === "running",
      activeMood: this.activeMood,
      ambienceIntensity: Number(this.ambienceIntensity.toFixed(2)),
      ambienceVoices: this.ambienceVoices.length,
      masterVolume: Number((this.masterVolume / 0.42).toFixed(2)),
      muted: this.muted,
      lastRequestedCue: this.lastRequestedCue,
      lastPlayedCue: this.lastPlayedCue,
      pendingCues: this.pendingCues.length,
      requestedCueCounts: Object.fromEntries(this.requestedCueCounts),
      playedCueCounts: Object.fromEntries(this.playedCueCounts)
    };
  }

  private applyMasterGain() {
    if (!this.masterGain) {
      return;
    }

    this.masterGain.gain.value = this.muted ? 0.0001 : this.masterVolume;
  }

  private queuePendingCue(cue: SoundCueName, gainScale: number) {
    const lastPending = this.pendingCues[this.pendingCues.length - 1];

    if (lastPending?.cue === cue) {
      lastPending.gainScale = Math.max(lastPending.gainScale, gainScale);
      return;
    }

    this.pendingCues.push({ cue, gainScale });

    if (this.pendingCues.length > 12) {
      this.pendingCues.shift();
    }
  }

  private flushPendingCues() {
    if (!this.context || this.context.state !== "running" || this.pendingCues.length === 0) {
      return;
    }

    const pending = this.pendingCues.splice(0, this.pendingCues.length);

    for (const { cue, gainScale } of pending) {
      this.playNow(cue, gainScale);
    }
  }

  private recordCueRequest(cue: SoundCueName) {
    this.lastRequestedCue = cue;
    this.requestedCueCounts.set(cue, (this.requestedCueCounts.get(cue) ?? 0) + 1);
  }

  private recordCuePlayed(cue: SoundCueName) {
    this.lastPlayedCue = cue;
    this.playedCueCounts.set(cue, (this.playedCueCounts.get(cue) ?? 0) + 1);
  }

  private getAmbienceTargetGain() {
    return Math.max(0.0001, this.ambienceBaseGain * (1 + this.ambienceIntensity * 0.72));
  }

  private createDriveCurve(amount: number) {
    const samples = 256;
    const curve = new Float32Array(samples);
    const k = Math.max(0, Math.min(1, amount)) * 34;

    for (let index = 0; index < samples; index += 1) {
      const x = (index * 2) / samples - 1;
      curve[index] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }

    return curve;
  }

  private duckAmbience(amount: number, duration: number) {
    if (!this.context || !this.ambienceGain) {
      return;
    }

    const now = this.context.currentTime;
    const target = this.getAmbienceTargetGain();
    const ducked = Math.max(0.0001, target * (1 - Math.max(0, Math.min(0.8, amount))));

    this.ambienceGain.gain.cancelScheduledValues(now);
    this.ambienceGain.gain.setValueAtTime(Math.max(0.0001, this.ambienceGain.gain.value), now);
    this.ambienceGain.gain.linearRampToValueAtTime(ducked, now + 0.025);
    this.ambienceGain.gain.setTargetAtTime(target, now + Math.min(0.18, duration * 0.45), 0.16);
  }

  private getNoiseBuffer() {
    if (!this.context) {
      throw new Error("Audio context is unavailable");
    }

    if (this.noiseBuffer) {
      return this.noiseBuffer;
    }

    const sampleRate = this.context.sampleRate;
    const frameCount = Math.round(sampleRate * 1.2);
    const buffer = this.context.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);

    for (let index = 0; index < frameCount; index += 1) {
      data[index] = Math.random() * 2 - 1;
    }

    this.noiseBuffer = buffer;
    return buffer;
  }
}
