import { NpcDef } from '../types';

export type SfxKind = 'pickup' | 'splash' | 'bite' | 'craft' | 'place' | 'sigil' | 'thunder' | 'net' | 'plop' | 'bigsplash' | 'scare' | 'fanfare' | 'choir' | 'vault' | 'land' | 'climb' | 'dig' | 'chop' | 'thud' | 'coin';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private surfGain: GainNode | null = null;
  private surfFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private surfTide = 1;
  private tuneBus: GainNode | null = null;
  private tuneEndsAt = 0;
  private muted = false;
  private started = false;
  private lastCreakAt = 0;
  private lastFoghornAt = 0;

  public unlock(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.45;
    this.masterGain.connect(this.ctx.destination);

    this.initAmbientBed();
    this.started = true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private initAmbientBed(): void {
    if (!this.ctx || !this.masterGain) return;

    // Ocean surf filtered noise buffer
    const len = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const surfSrc = this.ctx.createBufferSource();
    surfSrc.buffer = buf;
    surfSrc.loop = true;

    this.surfFilter = this.ctx.createBiquadFilter();
    this.surfFilter.type = 'lowpass';
    this.surfFilter.frequency.value = 340;

    this.surfGain = this.ctx.createGain();
    this.surfGain.gain.value = 0.14;

    // LFO for wave swell
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(this.surfFilter.frequency);
    lfo.start();

    surfSrc.connect(this.surfFilter);
    this.surfFilter.connect(this.surfGain);
    this.surfGain.connect(this.masterGain);
    surfSrc.start();

    // Sub-bass Dread drone (41Hz + 43.2Hz beating)
    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sine';
    this.droneOsc2.type = 'triangle';
    this.droneOsc1.frequency.value = 41;
    this.droneOsc2.frequency.value = 43.2;

    const droneLP = this.ctx.createBiquadFilter();
    droneLP.type = 'lowpass';
    droneLP.frequency.value = 135;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.04;

    this.droneOsc1.connect(droneLP);
    this.droneOsc2.connect(droneLP);
    droneLP.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);
    this.droneOsc1.start();
    this.droneOsc2.start();
  }

  /** Weather ambience: rain hiss, wind howl and a tide-driven surf level. Called every frame; all moves are eased. */
  public updateWeather(kind: 'clear' | 'fog' | 'rain' | 'storm', tideHeight: number): void {
    if (!this.ctx || this.muted) return;
    this.ensureWeatherBed();
    if (!this.rainGain || !this.windGain || !this.windFilter || !this.surfGain) return;
    const now = this.ctx.currentTime;
    const rain = kind === 'rain' ? 0.075 : kind === 'storm' ? 0.15 : 0;
    const wind = kind === 'storm' ? 0.2 : kind === 'rain' ? 0.08 : kind === 'fog' ? 0.045 : 0.02;
    this.rainGain.gain.setTargetAtTime(rain, now, 1.2);
    this.windGain.gain.setTargetAtTime(wind, now, 1.5);
    this.windFilter.frequency.setTargetAtTime(kind === 'storm' ? 520 : 300, now, 1.5);
    // surf: louder as the tide comes in, roughest in a storm
    this.surfTide = 0.8 + tideHeight * 0.55 + (kind === 'storm' ? 0.6 : kind === 'rain' ? 0.2 : 0);
  }

  private ensureWeatherBed(): void {
    if (!this.ctx || !this.masterGain || this.rainGain) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const mk = (): AudioBufferSourceNode => { const src = this.ctx!.createBufferSource(); src.buffer = buf; src.loop = true; return src; };
    const rainSrc = mk();
    const rainHP = this.ctx.createBiquadFilter();
    rainHP.type = 'highpass';
    rainHP.frequency.value = 1500;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainHP); rainHP.connect(this.rainGain); this.rainGain.connect(this.masterGain);
    rainSrc.start();
    const windSrc = mk();
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 300;
    this.windFilter.Q.value = 0.9;
    const gust = this.ctx.createOscillator();
    gust.frequency.value = 0.11;
    const gustG = this.ctx.createGain();
    gustG.gain.value = 140;
    gust.connect(gustG); gustG.connect(this.windFilter.frequency);
    gust.start();
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.masterGain);
    windSrc.start();
  }

  public updateAmbience(dread: number, nowSec: number): void {
    if (!this.ctx || !this.droneGain || !this.surfGain || this.muted) return;
    const dNorm = Math.max(0, Math.min(1, dread / 100));
    this.droneGain.gain.setTargetAtTime(0.03 + dNorm * 0.24, this.ctx.currentTime, 0.35);
    if (this.droneOsc2) {
      this.droneOsc2.frequency.setTargetAtTime(42.5 + dNorm * 3.2, this.ctx.currentTime, 0.4);
    }
    this.surfGain.gain.setTargetAtTime((0.11 + dNorm * 0.08) * this.surfTide, this.ctx.currentTime, 0.4);

    // Occasional distant foghorn & timber creak
    if (nowSec - this.lastFoghornAt > 26 + Math.random() * 14) {
      this.lastFoghornAt = nowSec;
      this.playFoghorn(dNorm);
    }
    if (nowSec - this.lastCreakAt > 11 + Math.random() * 9) {
      this.lastCreakAt = nowSec;
      this.playWoodCreak();
    }
  }

  private playFoghorn(dNorm: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc.frequency.setValueAtTime(73.4, t);
    osc2.frequency.setValueAtTime(73.4 * (1 + dNorm * 0.025), t);
    osc.frequency.linearRampToValueAtTime(69.2, t + 2.8);

    filt.type = 'lowpass';
    filt.frequency.value = 240;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.08 + dNorm * 0.05, t + 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.1);

    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + 3.2);
    osc2.stop(t + 3.2);
  }

  private playWoodCreak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 95 + Math.random() * 40;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.linearRampToValueAtTime(base * 1.24, t + 0.18);
    osc.frequency.linearRampToValueAtTime(base * 0.85, t + 0.42);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.035, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.48);
  }

  /** Animalese-style eldritch syllable blip during NPC typewriter text */
  public playSyllable(npc: NpcDef, char: string, dread: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (!/[a-zA-Z0-9]/.test(char)) return;
    const t = this.ctx.currentTime;
    const code = char.toLowerCase().charCodeAt(0);
    const pitchMod = 0.88 + ((code % 11) / 11) * 0.28;
    const dreadWarp = 1 + (Math.random() - 0.5) * (dread / 450);
    const freq = npc.voicePitch * pitchMod * dreadWarp;

    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = npc.voiceTimbre === 'choral' ? 'sine' : npc.voiceTimbre === 'sub' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * (npc.voiceTimbre === 'raspy' ? 0.84 : 1.08), t + 0.055);

    filt.type = 'bandpass';
    filt.frequency.value = npc.voiceTimbre === 'choral' ? freq * 2.2 : freq * 1.6;
    filt.Q.value = npc.voiceTimbre === 'raspy' ? 4.5 : 2.5;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);

    osc.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.075);
  }

  /** Soft water cues: a nibble plop, the bite's big splash, a fish bolting. */
  private playWater(kind: 'plop' | 'bigsplash' | 'scare', t: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const big = kind === 'bigsplash';
    osc.frequency.setValueAtTime(kind === 'plop' ? 520 : big ? 360 : 700, t);
    osc.frequency.exponentialRampToValueAtTime(kind === 'plop' ? 190 : big ? 70 : 260, t + (big ? 0.28 : 0.1));
    g.gain.setValueAtTime(big ? 0.2 : 0.1, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (big ? 0.34 : 0.13));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + (big ? 0.36 : 0.15));
    if (big) {
      // noise burst for the spray
      const len = Math.floor(this.ctx.sampleRate * 0.22);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      const ng = this.ctx.createGain();
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1800;
      src.buffer = buf;
      ng.gain.setValueAtTime(0.16, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      src.connect(filt);
      filt.connect(ng);
      ng.connect(this.masterGain);
      src.start(t);
    }
  }

  /** ACNH-style catch jingle; the horror 'choir' is a held, slightly wrong chord. */
  private playFanfare(kind: 'fanfare' | 'choir', t: number): void {
    if (!this.ctx || !this.masterGain) return;
    const notes = kind === 'fanfare' ? [523.25, 659.25, 783.99, 1046.5] : [220, 233.08, 311.13, 329.63];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = kind === 'fanfare' ? 'triangle' : 'sine';
      const start = t + (kind === 'fanfare' ? idx * 0.09 : idx * 0.18);
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(kind === 'fanfare' ? 0.13 : 0.09, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, start + (kind === 'fanfare' ? 0.5 : 1.8));
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + (kind === 'fanfare' ? 0.55 : 1.9));
    });
  }

  /** Stop whatever song is playing (gramophone Stop / Skip): fade the song bus out and drop it. */
  public stopTune(): void {
    if (!this.ctx || !this.tuneBus) { this.tuneBus = null; return; }
    const bus = this.tuneBus;
    this.tuneBus = null;
    bus.gain.cancelScheduledValues(this.ctx.currentTime);
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    window.setTimeout(() => bus.disconnect(), 400);
  }

  /** Seconds of the current song left (0 when nothing is playing). */
  public tuneRemaining(): number {
    if (!this.ctx || !this.tuneBus) return 0;
    return Math.max(0, this.tuneEndsAt - this.ctx.currentTime);
  }

  /** Pass 6: Lavinia's songbook. Plays a short melody (Hz list) as plucked triangle notes with a soft sine octave. */
  public playTune(notes: number[], tempo = 0.28, opts?: { bass?: number; stomp?: boolean }): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.stopTune(); // a new song replaces the old one instead of piling on top of it
    const t0 = this.ctx.currentTime;
    const bus = this.ctx.createGain();
    bus.connect(this.masterGain);
    this.tuneBus = bus;
    this.tuneEndsAt = t0 + notes.length * tempo + tempo * 2;
    // Pass 7: optional drone under every fourth note, and a soft boot-stomp on the beat for shanties
    if (opts?.bass || opts?.stomp) {
      for (let i = 0; i < notes.length; i++) {
        const at = t0 + i * tempo;
        if (opts.bass && i % 4 === 0) {
          const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(opts.bass, at);
          g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.09, at + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, at + tempo * 4);
          o.connect(g); g.connect(bus); o.start(at); o.stop(at + tempo * 4.1);
        }
        if (opts.stomp && i % 2 === 0) {
          const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
          o.type = 'square'; o.frequency.setValueAtTime(70, at); o.frequency.exponentialRampToValueAtTime(40, at + 0.08);
          g.gain.setValueAtTime(0.06, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
          o.connect(g); g.connect(bus); o.start(at); o.stop(at + 0.12);
        }
      }
    }
    notes.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const at = t0 + i * tempo;
      for (const [mul, vol, type] of [[1, 0.1, 'triangle'], [0.5, 0.05, 'sine']] as Array<[number, number, OscillatorType]>) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f * mul, at);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(vol, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, at + tempo * 1.9);
        osc.connect(g); g.connect(bus);
        osc.start(at); osc.stop(at + tempo * 2);
      }
    });
  }

  /** Pass 6: twin voices speak together (a fifth apart) and trade the lead every few syllables. */
  public playTwinSyllable(npc: NpcDef, char: string, dread: number, which: 0 | 1): void {
    this.playSyllable({ ...npc, voicePitch: npc.voicePitch * (which === 0 ? 1 : 1.5) }, char, dread);
  }

  public playStep(surface: 'cobble' | 'sand' | 'wood'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = surface === 'cobble' ? 'triangle' : 'sine';
    const base = surface === 'cobble' ? 160 : surface === 'wood' ? 115 : 85;
    osc.frequency.setValueAtTime(base + Math.random() * 24, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.05);
    g.gain.setValueAtTime(0.045, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  /** Pass 3 tool feedback: chunky GameCube-ish blips (oscillator sweeps, no samples). */
  private playToolSfx(kind: 'vault' | 'land' | 'climb' | 'dig' | 'chop' | 'thud', t: number): void {
    if (!this.ctx || !this.masterGain) return;
    const blip = (type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0): void => {
      if (!this.ctx || !this.masterGain) return;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t + at);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + at + dur);
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.linearRampToValueAtTime(vol, t + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      o.connect(g); g.connect(this.masterGain);
      o.start(t + at); o.stop(t + at + dur + 0.05);
    };
    switch (kind) {
      case 'vault': blip('triangle', 180, 560, 0.4, 0.16); blip('sawtooth', 90, 260, 0.35, 0.05, 0.03); break;
      case 'land': blip('sine', 130, 48, 0.22, 0.2); blip('square', 320, 120, 0.06, 0.05); break;
      case 'climb': blip('square', 320, 260, 0.07, 0.07); blip('square', 250, 200, 0.07, 0.06, 0.13); break;
      case 'dig': blip('sawtooth', 110, 60, 0.16, 0.12); blip('square', 480, 200, 0.04, 0.05, 0.02); break;
      case 'chop': blip('square', 240, 70, 0.1, 0.16); blip('triangle', 700, 300, 0.05, 0.06); break;
      case 'thud': blip('sine', 90, 28, 0.55, 0.26); blip('sawtooth', 160, 50, 0.3, 0.08, 0.05); break;
    }
  }

  public playSfx(kind: SfxKind): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;

    if (kind === 'plop' || kind === 'bigsplash' || kind === 'scare') {
      this.playWater(kind, t);
      return;
    }
    if (kind === 'vault' || kind === 'land' || kind === 'climb' || kind === 'dig' || kind === 'chop' || kind === 'thud') {
      this.playToolSfx(kind, t);
      return;
    }
    if (kind === 'coin') {
      // bright two-note coin chime (E6 -> B6 -> E7 sparkle)
      [1318.5, 1975.5, 2637].forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator(); const g = this.ctx.createGain();
        osc.type = 'square';
        const start = t + idx * 0.07;
        osc.frequency.setValueAtTime(f, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.07, start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(start); osc.stop(start + 0.4);
      });
      return;
    }
    if (kind === 'fanfare' || kind === 'choir') {
      this.playFanfare(kind, t);
      return;
    }

    if (kind === 'pickup' || kind === 'craft' || kind === 'sigil') {
      const notes =
        kind === 'sigil' ? [220, 277.18, 329.63, 440] : kind === 'craft' ? [196, 261.63, 311.13] : [330, 415.3];
      notes.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = kind === 'sigil' ? 'sine' : 'triangle';
        const start = t + idx * 0.06;
        osc.frequency.setValueAtTime(f, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.12, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, start + (kind === 'sigil' ? 0.55 : 0.22));
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 0.6);
      });
      return;
    }

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (kind === 'thunder') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(92, t);
      osc.frequency.exponentialRampToValueAtTime(28, t + 0.9);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.0);
    } else if (kind === 'bite') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.setValueAtTime(740, t + 0.05);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.16);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'place' ? 120 : 280, t);
      osc.frequency.exponentialRampToValueAtTime(kind === 'splash' ? 95 : 70, t + 0.14);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.18);
    }
  }
}

export const soundEngine = new SoundEngine();
