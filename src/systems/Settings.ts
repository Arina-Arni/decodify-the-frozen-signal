/**
 * Player settings and assist options, persisted to localStorage.
 *
 * Assist options exist so more people can finish the game: slower game speed,
 * infinite lives, and reduced motion (no screen shake or flashes). They never
 * change level data, only how forgiving the run is.
 */

export type GameSpeed = 1 | 0.85 | 0.7;

export interface SettingsData {
  /** Game speed multiplier (assist). */
  speed: GameSpeed;
  /** Lives never run out (assist). */
  infiniteLives: boolean;
  /** No camera shake or full-screen flashes. */
  reduceMotion: boolean;
  /** Show the Echo ghost of your best run. */
  echo: boolean;
  /** Background music on/off (sound effects follow the M mute key). */
  music: boolean;
  /** CRT scanlines + vignette over the whole game. */
  crt: boolean;
  /** Golden Byte skin unlocked (codebook passphrase). */
  goldenUnlocked: boolean;
  /** Golden Byte skin enabled. */
  golden: boolean;
}

const KEY = 'decodify.settings.v1';
const SPEEDS: GameSpeed[] = [1, 0.85, 0.7];

function defaults(): SettingsData {
  return {
    speed: 1,
    infiniteLives: false,
    reduceMotion: false,
    echo: true,
    music: true,
    crt: true,
    goldenUnlocked: false,
    golden: false,
  };
}

class Settings {
  data: SettingsData = defaults();

  constructor() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const stored = JSON.parse(raw) as Partial<SettingsData>;
      const base = defaults();
      this.data = {
        speed: SPEEDS.includes(stored.speed as GameSpeed)
          ? (stored.speed as GameSpeed)
          : base.speed,
        infiniteLives: stored.infiniteLives === true,
        reduceMotion: stored.reduceMotion === true,
        echo: stored.echo !== false,
        music: stored.music !== false,
        crt: stored.crt !== false,
        goldenUnlocked: stored.goldenUnlocked === true,
        golden: stored.golden === true && stored.goldenUnlocked === true,
      };
    } catch {
      this.data = defaults();
    }
  }

  private persist(): void {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // private mode: settings just will not persist
    }
  }

  toggle(key: 'infiniteLives' | 'reduceMotion' | 'echo' | 'music' | 'golden' | 'crt'): boolean {
    if (key === 'golden' && !this.data.goldenUnlocked) return false;
    this.data[key] = !this.data[key];
    this.persist();
    return this.data[key];
  }

  cycleSpeed(): GameSpeed {
    const index = SPEEDS.indexOf(this.data.speed);
    this.data.speed = SPEEDS[(index + 1) % SPEEDS.length];
    this.persist();
    return this.data.speed;
  }

  /** Unlock (and equip) the Golden Byte skin. Returns true the first time. */
  unlockGolden(): boolean {
    const first = !this.data.goldenUnlocked;
    this.data.goldenUnlocked = true;
    this.data.golden = true;
    this.persist();
    return first;
  }
}

export const settings = new Settings();
