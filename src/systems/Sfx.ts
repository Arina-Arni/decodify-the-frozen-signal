/**
 * Synth sound effects and a tiny chiptune loop, generated with the Web Audio
 * API. No audio files, so no licensing questions and nothing to download.
 *
 * Everything is guarded: if Web Audio is missing or blocked, every call is a
 * silent no-op and the game plays on. `M` toggles mute (persisted).
 */

export type SfxName =
  | 'jump'
  | 'coin'
  | 'shard'
  | 'stomp'
  | 'hurt'
  | 'death'
  | 'flip0'
  | 'flip1'
  | 'deny'
  | 'checkpoint'
  | 'spring'
  | 'laser'
  | 'teleport'
  | 'win'
  | 'decoded'
  | 'blip'
  | 'oracle'
  | 'slam'
  | 'bossHit'
  | 'shield'
  | 'combo'
  | 'unlock'
  | 'terminal'
  | 'firewall'
  | 'orb';

const MUTE_KEY = 'decodify.muted.v1';

type Wave = OscillatorType;

interface Tone {
  wave: Wave;
  from: number;
  to?: number;
  start?: number;
  duration: number;
  volume?: number;
}

/** Music: one bar per chord, eight steps per bar. Frequencies in Hz. */
const BASS = [110, 87.31, 130.81, 98];
const ARP = [
  [440, 523.25, 659.25, 523.25],
  [349.23, 440, 523.25, 440],
  [523.25, 659.25, 783.99, 659.25],
  [392, 493.88, 587.33, 493.88],
];

class SfxEngine {
  private ctx?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private musicTimer?: ReturnType<typeof setInterval>;
  private musicStep = 0;
  private nextNoteAt = 0;
  /** Music follows the world bit: bit 1 plays a fifth higher on a softer wave. */
  private musicBit: 0 | 1 = 0;
  private stepLen = 0.19;
  /** Music toggle from the settings menu (separate from the M mute). */
  musicOn = true;
  muted = false;

  constructor() {
    try {
      this.muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // private mode: the choice just will not persist
    }
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** Lazily create the context. Browsers only allow it after a user gesture. */
  private ready(): AudioContext | undefined {
    try {
      if (!this.ctx) {
        const Ctor =
          typeof window !== 'undefined'
            ? (window.AudioContext ??
              (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext)
            : undefined;
        if (!Ctor) return undefined;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      return undefined;
    }
  }

  private tone(ctx: AudioContext, t: Tone, at: number, out: AudioNode): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = at + (t.start ?? 0);
    const end = start + t.duration;
    osc.type = t.wave;
    osc.frequency.setValueAtTime(t.from, start);
    if (t.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, t.to), end);
    gain.gain.setValueAtTime(t.volume ?? 0.2, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(end + 0.02);
  }

  private burst(
    ctx: AudioContext,
    at: number,
    duration: number,
    volume: number,
    freq = 1200,
  ): void {
    if (!this.noise) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    src
      .connect(filter)
      .connect(gain)
      .connect(this.master as GainNode);
    src.start(at);
    src.stop(at + duration + 0.02);
  }

  play(name: SfxName): void {
    if (this.muted) return;
    const ctx = this.ready();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const out = this.master;
    const t = (tone: Tone) => this.tone(ctx, tone, now, out);

    try {
      switch (name) {
        case 'jump':
          t({ wave: 'square', from: 280, to: 620, duration: 0.12, volume: 0.08 });
          break;
        case 'coin':
          t({ wave: 'triangle', from: 988, duration: 0.07, volume: 0.16 });
          t({ wave: 'triangle', from: 1319, start: 0.06, duration: 0.16, volume: 0.16 });
          break;
        case 'shard':
          [660, 880, 1108, 1320, 1760].forEach((f, i) =>
            t({ wave: 'triangle', from: f, start: i * 0.055, duration: 0.18, volume: 0.13 }),
          );
          t({ wave: 'sine', from: 2640, start: 0.25, duration: 0.3, volume: 0.05 });
          break;
        case 'stomp':
          this.burst(ctx, now, 0.12, 0.25, 500);
          t({ wave: 'square', from: 220, to: 70, duration: 0.14, volume: 0.12 });
          break;
        case 'hurt':
          t({ wave: 'sawtooth', from: 320, to: 110, duration: 0.22, volume: 0.12 });
          break;
        case 'death':
          t({ wave: 'square', from: 520, to: 90, duration: 0.5, volume: 0.13 });
          this.burst(ctx, now + 0.05, 0.3, 0.12, 300);
          break;
        case 'flip0':
          t({ wave: 'square', from: 620, to: 240, duration: 0.14, volume: 0.09 });
          this.burst(ctx, now, 0.08, 0.1, 3000);
          break;
        case 'flip1':
          t({ wave: 'square', from: 240, to: 620, duration: 0.14, volume: 0.09 });
          this.burst(ctx, now, 0.08, 0.1, 3000);
          break;
        case 'deny':
          t({ wave: 'square', from: 130, duration: 0.08, volume: 0.12 });
          t({ wave: 'square', from: 130, start: 0.11, duration: 0.1, volume: 0.12 });
          break;
        case 'checkpoint':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
            t({ wave: 'triangle', from: f, start: i * 0.07, duration: 0.22, volume: 0.13 }),
          );
          break;
        case 'spring':
          t({ wave: 'sine', from: 180, to: 940, duration: 0.22, volume: 0.16 });
          break;
        case 'laser':
          t({ wave: 'sawtooth', from: 1400, to: 300, duration: 0.18, volume: 0.035 });
          break;
        case 'teleport':
          [900, 300, 1200, 500].forEach((f, i) =>
            t({ wave: 'square', from: f, start: i * 0.03, duration: 0.04, volume: 0.05 }),
          );
          break;
        case 'win':
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
            t({ wave: 'square', from: f, start: i * 0.09, duration: 0.25, volume: 0.08 }),
          );
          t({ wave: 'triangle', from: 261.63, start: 0.45, duration: 0.6, volume: 0.12 });
          break;
        case 'decoded':
          [784, 988, 1175, 1568].forEach((f, i) =>
            t({ wave: 'triangle', from: f, start: 0.5 + i * 0.08, duration: 0.3, volume: 0.1 }),
          );
          break;
        case 'blip':
          t({ wave: 'square', from: 660, duration: 0.05, volume: 0.06 });
          break;
        case 'slam':
          this.burst(ctx, now, 0.35, 0.35, 160);
          t({ wave: 'sine', from: 120, to: 40, duration: 0.4, volume: 0.3 });
          break;
        case 'bossHit':
          t({ wave: 'square', from: 900, to: 120, duration: 0.3, volume: 0.14 });
          this.burst(ctx, now, 0.2, 0.2, 2200);
          break;
        case 'shield':
          t({ wave: 'triangle', from: 1500, duration: 0.06, volume: 0.1 });
          t({ wave: 'triangle', from: 1500, start: 0.08, duration: 0.06, volume: 0.08 });
          break;
        case 'combo':
          t({ wave: 'square', from: 880, to: 1760, duration: 0.12, volume: 0.07 });
          break;
        case 'unlock':
          [523.25, 783.99, 1046.5, 1567.98, 2093].forEach((f, i) =>
            t({ wave: 'triangle', from: f, start: i * 0.1, duration: 0.35, volume: 0.12 }),
          );
          break;
        case 'terminal':
          [1200, 900, 1400, 1100, 1600].forEach((f, i) =>
            t({ wave: 'square', from: f, start: i * 0.05, duration: 0.04, volume: 0.05 }),
          );
          [523.25, 783.99].forEach((f, i) =>
            t({ wave: 'triangle', from: f, start: 0.3 + i * 0.08, duration: 0.25, volume: 0.12 }),
          );
          break;
        case 'firewall':
          t({ wave: 'sawtooth', from: 600, to: 60, duration: 0.6, volume: 0.08 });
          this.burst(ctx, now, 0.5, 0.15, 900);
          break;
        case 'orb':
          t({ wave: 'sine', from: 400, to: 1600, duration: 0.18, volume: 0.14 });
          break;
        case 'oracle':
          t({ wave: 'sine', from: 880, to: 1320, duration: 0.25, volume: 0.07 });
          t({ wave: 'sine', from: 1320, to: 880, start: 0.12, duration: 0.25, volume: 0.05 });
          break;
      }
    } catch {
      // Audio is decoration; never let it break the game.
    }
  }

  /** Bit-reactive soundtrack: call on every Bit Flip (and 0 on level start). */
  setMusicBit(bit: 0 | 1): void {
    this.musicBit = bit;
  }

  /** Faster loop for boss fights. */
  setTempo(fast: boolean): void {
    this.stepLen = fast ? 0.14 : 0.19;
  }

  /** Start the background loop (no-op if unsupported or already running). */
  startMusic(): void {
    if (this.musicTimer) return;
    const ctx = this.ready();
    if (!ctx || !this.master) return;
    this.nextNoteAt = ctx.currentTime + 0.05;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 60);
  }

  stopMusic(): void {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = undefined;
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const stepLen = this.stepLen;
    // Never try to catch up after a backgrounded tab.
    if (this.nextNoteAt < ctx.currentTime - 0.5) this.nextNoteAt = ctx.currentTime;
    const shift = this.musicBit === 1 ? 1.5 : 1;
    const arpWave: Wave = this.musicBit === 1 ? 'triangle' : 'square';
    while (this.nextNoteAt < ctx.currentTime + 0.25) {
      if (!this.muted && this.musicOn) {
        const bar = Math.floor(this.musicStep / 8) % BASS.length;
        const step = this.musicStep % 8;
        const at = this.nextNoteAt;
        if (step % 4 === 0) {
          this.tone(
            ctx,
            { wave: 'triangle', from: BASS[bar] * shift, duration: stepLen * 3.5, volume: 0.07 },
            at,
            this.master,
          );
        }
        const note = ARP[bar][step % 4] * shift;
        this.tone(
          ctx,
          {
            wave: arpWave,
            from: note,
            duration: stepLen * 0.8,
            volume: arpWave === 'square' ? 0.018 : 0.035,
          },
          at,
          this.master,
        );
      }
      this.nextNoteAt += stepLen;
      this.musicStep += 1;
    }
  }
}

export const sfx = new SfxEngine();
