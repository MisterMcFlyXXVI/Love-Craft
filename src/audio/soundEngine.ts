import { NpcDef } from '../types';

export type SfxKind = 'pickup' | 'splash' | 'bite' | 'craft' | 'place' | 'sigil' | 'thunder' | 'net' | 'plop' | 'bigsplash' | 'scare' | 'fanfare' | 'choir' | 'vault' | 'land' | 'climb' | 'dig' | 'chop' | 'thud' | 'coin';
/** Ground surface for footsteps and skids (Pass 21). `cobble` is kept as an alias for stone. */
export type StepSurface = 'grass' | 'stone' | 'wood' | 'wet' | 'sand' | 'cobble' | 'rug';
/** Pass 22: where the listener is. Outdoors the breeze/surf beds are open; indoors they muffle and a room tail + tone appear. */
export type SoundSpace = 'outdoor' | 'sanctum' | 'reliquary' | 'grotto';
const SPACES: Record<SoundSpace, { bed: number; lp: number; wet: number; delay: number; fb: number; tone: number; toneHz: number }> = {
  outdoor: { bed: 1, lp: 16000, wet: 0, delay: 0.05, fb: 0.2, tone: 0, toneHz: 110 },
  sanctum: { bed: 0.22, lp: 700, wet: 0.16, delay: 0.07, fb: 0.32, tone: 0.011, toneHz: 110 },
  reliquary: { bed: 0.14, lp: 480, wet: 0.3, delay: 0.115, fb: 0.5, tone: 0.014, toneHz: 55 },
  grotto: { bed: 0.4, lp: 360, wet: 0.38, delay: 0.17, fb: 0.56, tone: 0.016, toneHz: 41 },
};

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
  private noiseBuf: AudioBuffer | null = null;
  private lastCreakAt = 0;
  private lastFoghornAt = 0;
  // Pass 22 acoustic depth
  private bedBus: GainNode | null = null;
  private bedLP: BiquadFilterNode | null = null;
  private roomIn: GainNode | null = null;
  private roomWet: GainNode | null = null;
  private roomDelay: DelayNode | null = null;
  private roomFb: GainNode | null = null;
  private toneGain: GainNode | null = null;
  private toneOsc: OscillatorNode | null = null;
  private toneOsc2: OscillatorNode | null = null;
  private space: SoundSpace = 'outdoor';
  private dread01 = 0;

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

    this.initSpace();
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

  /** Pass 22: an outdoor-bed bus (muffled indoors), a short feedback-delay room tail for foley and chimes, and a quiet room tone. */
  private initSpace(): void {
    if (!this.ctx || !this.masterGain) return;
    const c = this.ctx;
    this.bedLP = c.createBiquadFilter(); this.bedLP.type = 'lowpass'; this.bedLP.frequency.value = SPACES.outdoor.lp;
    this.bedBus = c.createGain(); this.bedBus.gain.value = 1;
    this.bedLP.connect(this.bedBus); this.bedBus.connect(this.masterGain);
    this.roomIn = c.createGain(); this.roomIn.gain.value = 1;
    this.roomDelay = c.createDelay(0.5); this.roomDelay.delayTime.value = SPACES.outdoor.delay;
    this.roomFb = c.createGain(); this.roomFb.gain.value = SPACES.outdoor.fb;
    const damp = c.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 2600;
    this.roomWet = c.createGain(); this.roomWet.gain.value = 0;
    this.roomIn.connect(this.roomDelay); this.roomDelay.connect(damp); damp.connect(this.roomFb); this.roomFb.connect(this.roomDelay);
    damp.connect(this.roomWet); this.roomWet.connect(this.masterGain);
    this.toneGain = c.createGain(); this.toneGain.gain.value = 0;
    const toneLP = c.createBiquadFilter(); toneLP.type = 'lowpass'; toneLP.frequency.value = 420;
    this.toneOsc = c.createOscillator(); this.toneOsc2 = c.createOscillator();
    this.toneOsc.type = 'sine'; this.toneOsc2.type = 'triangle';
    this.toneOsc.frequency.value = 110; this.toneOsc2.frequency.value = 165.4;
    this.toneOsc.connect(toneLP); this.toneOsc2.connect(toneLP); toneLP.connect(this.toneGain); this.toneGain.connect(this.masterGain);
    this.toneOsc.start(); this.toneOsc2.start();
  }

  /** Pass 22: call each frame. Eases the beds, room tail and room tone toward the current space; Dread stretches the tail and warbles the tone. */
  public setSpace(space: SoundSpace, dread: number): void {
    this.dread01 = Math.max(0, Math.min(1, dread / 100));
    this.space = space;
    if (!this.ctx || !this.bedBus || !this.bedLP || !this.roomWet || !this.roomDelay || !this.roomFb || !this.toneGain || !this.toneOsc || !this.toneOsc2) return;
    const sp = SPACES[space], d = this.dread01, now = this.ctx.currentTime;
    this.bedBus.gain.setTargetAtTime(sp.bed, now, 0.35);
    this.bedLP.frequency.setTargetAtTime(sp.lp, now, 0.35);
    this.roomWet.gain.setTargetAtTime(sp.wet * (1 + d * 0.5), now, 0.3);
    this.roomDelay.delayTime.setTargetAtTime(sp.delay * (1 + d * 0.35), now, 0.4);
    this.roomFb.gain.setTargetAtTime(Math.min(0.72, sp.fb + d * 0.12), now, 0.4);
    this.toneGain.gain.setTargetAtTime(this.muted ? 0 : sp.tone * (1 + d * 0.8), now, 0.5);
    this.toneOsc.frequency.setTargetAtTime(sp.toneHz, now, 0.5);
    this.toneOsc2.frequency.setTargetAtTime(sp.toneHz * (1.5 + d * 0.035), now, 0.5); // a fifth that sours toward a tritone-ish beat with Dread
  }

  /** Route a foley/chime node to the master and (quietly) to the room tail so enclosed spaces ring a little. */
  private out(node: AudioNode, send = 1): void {
    if (!this.masterGain) return;
    node.connect(this.masterGain);
    if (this.roomIn && this.space !== 'outdoor' && send > 0) {
      if (send === 1) node.connect(this.roomIn);
      else { const g = this.ctx!.createGain(); g.gain.value = send; node.connect(g); g.connect(this.roomIn); }
    }
  }

  /** Dread bends pitch down and wide: 1 at Dread 0, about 0.94 at 100, with random wobble that grows with Dread. */
  private dreadPitch(): number {
    return 1 - this.dread01 * 0.06 + (Math.random() - 0.5) * this.dread01 * 0.025;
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
    this.surfGain.connect(this.bedLP!);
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
    rainSrc.connect(rainHP); rainHP.connect(this.rainGain); this.rainGain.connect(this.bedLP!);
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
    windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.bedLP!);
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
    const dreadWarp = (1 + (Math.random() - 0.5) * (dread / 450)) * (1 - Math.min(1, dread / 100) * 0.05); // Dread drags voices a touch flat as well as shaky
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
    this.out(g, 0.35);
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

  /** Shared half-second white-noise buffer for scuffs, splashes and skid foley. */
  private noiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.noiseBuf) {
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    return this.noiseBuf;
  }

  /** One burst of filtered noise (scuff / splash layer): `freq` sweeps to `to` with a quick attack and decay. */
  private noisePuff(type: BiquadFilterType, freq: number, to: number, q: number, vol: number, dur: number, t: number): void {
    if (!this.ctx || !this.masterGain) return;
    const buf = this.noiseBuffer();
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.014, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    this.out(g, 0.5);
    src.start(t, Math.random() * 0.2);
    src.stop(t + dur + 0.02);
  }

  /** Pass 21: surface footsteps synced to ground speed. Grass rustles, stone ticks, wood knocks, wet squelches, sand sighs. */
  public playStep(surface: StepSurface, power = 1): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const s = surface === 'cobble' ? 'stone' : surface;
    const p = Math.max(0.35, Math.min(1.25, power));
    const prof: Record<'grass' | 'stone' | 'wood' | 'wet' | 'sand' | 'rug', { type: OscillatorType; base: number; end: number; dur: number; vol: number }> = {
      grass: { type: 'sine', base: 96, end: 52, dur: 0.07, vol: 0.038 },
      stone: { type: 'triangle', base: 164, end: 45, dur: 0.055, vol: 0.045 },
      wood: { type: 'sine', base: 118, end: 58, dur: 0.065, vol: 0.05 },
      wet: { type: 'sine', base: 128, end: 250, dur: 0.09, vol: 0.036 },
      sand: { type: 'sine', base: 86, end: 42, dur: 0.07, vol: 0.038 },
      rug: { type: 'sine', base: 78, end: 46, dur: 0.06, vol: 0.026 },
    };
    const pr = prof[s];
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = pr.type;
    const dp = this.dreadPitch();
    osc.frequency.setValueAtTime((pr.base + Math.random() * 22) * dp, t);
    osc.frequency.exponentialRampToValueAtTime(pr.end * dp, t + pr.dur);
    g.gain.setValueAtTime(pr.vol * p, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + pr.dur + 0.01);
    osc.connect(g);
    this.out(g, 0.5);
    osc.start(t);
    osc.stop(t + pr.dur + 0.02);
    // scuff / texture layer: dry hiss on grass and sand, crisp tick on stone, hollow knock on wood, splash on wet ground
    if (s === 'grass') this.noisePuff('highpass', 1100, 1800, 0.8, 0.014 * p, 0.09, t + 0.005);
    else if (s === 'sand') this.noisePuff('bandpass', 760, 520, 0.9, 0.02 * p, 0.1, t + 0.005);
    else if (s === 'stone') this.noisePuff('bandpass', 2400, 1700, 1.4, 0.016 * p, 0.045, t);
    else if (s === 'wood') this.noisePuff('bandpass', 900, 640, 1.2, 0.016 * p, 0.06, t);
    else if (s === 'rug') this.noisePuff('lowpass', 600, 380, 0.7, 0.014 * p, 0.07, t);
    else this.noisePuff('highpass', 1900, 3200, 0.8, 0.022 * p, 0.12, t + 0.004);
  }

  /** Pass 21: skid / braking foley. A short scraping slide whose filter sweeps down as the feet slow, wetter on tidepools and wet sand. */
  public playSkid(surface: StepSurface, power = 1): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const s = surface === 'cobble' ? 'stone' : surface === 'rug' ? 'sand' : surface;
    const p = Math.max(0.4, Math.min(1.2, power));
    if (s === 'wet') {
      this.noisePuff('highpass', 2400, 5200, 0.7, 0.05 * p, 0.30, t);
      this.noisePuff('bandpass', 900, 380, 1.0, 0.04 * p, 0.26, t + 0.01);
    } else if (s === 'grass' || s === 'sand') {
      this.noisePuff('bandpass', s === 'grass' ? 1500 : 800, s === 'grass' ? 700 : 420, 0.8, 0.055 * p, 0.30, t);
    } else if (s === 'stone') {
      this.noisePuff('bandpass', 2800, 900, 1.1, 0.06 * p, 0.28, t);
      this.noisePuff('bandpass', 1300, 500, 0.9, 0.03 * p, 0.24, t + 0.02);
    } else {
      this.noisePuff('bandpass', 1100, 420, 1.3, 0.06 * p, 0.30, t);
      this.noisePuff('lowpass', 700, 300, 0.7, 0.035 * p, 0.22, t + 0.02);
    }
    // low scuff under the slide
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = s === 'stone' || s === 'wood' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(s === 'stone' ? 150 : 110, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.24);
    g.gain.setValueAtTime(0.05 * p, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(g);
    this.out(g, 0.5);
    osc.start(t);
    osc.stop(t + 0.28);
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
      const dp = this.dreadPitch();
      [1318.5, 1975.5, 2637].forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator(); const g = this.ctx.createGain();
        osc.type = 'square';
        const start = t + idx * 0.07;
        osc.frequency.setValueAtTime(f * dp, start);
        if (this.dread01 > 0.3) osc.detune.setValueAtTime(this.dread01 * 14 * (idx % 2 ? 1 : -1), start); // sour, beating partials as Dread climbs
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.07, start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
        osc.connect(g); this.out(g, 0.6);
        osc.start(start); osc.stop(start + 0.4);
      });
      return;
    }
    if (kind === 'fanfare' || kind === 'choir') {
      this.playFanfare(kind, t);
      return;
    }

    if (kind === 'pickup' || kind === 'craft' || kind === 'sigil') {
      const dp = this.dreadPitch();
      const notes =
        kind === 'sigil' ? [220, 277.18, 329.63, 440] : kind === 'craft' ? [196, 261.63, 311.13] : [330, 415.3];
      notes.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = kind === 'sigil' ? 'sine' : 'triangle';
        const start = t + idx * 0.06;
        osc.frequency.setValueAtTime(f * dp, start);
        if (this.dread01 > 0.3) osc.detune.setValueAtTime(this.dread01 * 12 * (idx % 2 ? 1 : -1), start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.12, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, start + (kind === 'sigil' ? 0.55 : 0.22));
        osc.connect(g);
        this.out(g, 0.6);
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
