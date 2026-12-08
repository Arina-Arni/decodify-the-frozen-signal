import { bus } from '@/core/EventBus';
import { settings } from '@/systems/Settings';

/**
 * Achievements: small goals that reward mastery of every system in the game.
 * Persisted in localStorage; unlocking one fires `achievement:unlocked`,
 * which the always-on overlay turns into a toast.
 */

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-flip', title: 'Bit Flipper', description: 'Flip the world bit for the first time.' },
  { id: 'crusher', title: 'Crusher', description: 'Crush an enemy by flipping a block onto it.' },
  { id: 'combo3', title: 'Chain Reaction', description: 'Reach a x3 air combo.' },
  { id: 'decoder', title: 'Decoder', description: 'Find every cipher shard in a zone.' },
  { id: 'hacker', title: 'Hacker', description: 'Hack a terminal and drop a firewall.' },
  { id: 'orb', title: 'Air Walker', description: 'Bank a mid-air jump from a Pulse Orb.' },
  { id: 'untouchable', title: 'Untouchable', description: 'Clear a zone without taking a hit.' },
  { id: 'speed', title: 'Speed Decoder', description: 'Earn an S rank.' },
  { id: 'echo', title: 'Ghost Buster', description: 'Beat your own Echo.' },
  { id: 'kernel', title: 'Kernel Panic', description: 'Defeat the Kernel.' },
  { id: 'escape', title: 'Escape Artist', description: 'Outrun the corruption in Core Escape.' },
  { id: 'glitch', title: 'Glitch Tourist', description: 'Clear a generated Glitch Room.' },
  {
    id: 'signals',
    title: 'SIGNALS',
    description: 'Learn the passphrase and unlock the Golden Byte.',
  },
];

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = 'decodify.achievements.v1';

export class AchievementStore {
  private unlocked = new Set<string>();

  constructor(private storage: StorageLike | null) {
    try {
      const raw = storage?.getItem(KEY);
      const ids = raw ? (JSON.parse(raw) as unknown) : [];
      if (Array.isArray(ids)) {
        for (const id of ids)
          if (typeof id === 'string' && ACHIEVEMENTS.some((a) => a.id === id))
            this.unlocked.add(id);
      }
    } catch {
      this.unlocked.clear();
    }
  }

  has(id: string): boolean {
    return this.unlocked.has(id);
  }

  get count(): number {
    return this.unlocked.size;
  }

  /** Unlock once. Returns the definition the first time, otherwise null. */
  unlock(id: string): AchievementDef | null {
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def || this.unlocked.has(id)) return null;
    this.unlocked.add(id);
    try {
      this.storage?.setItem(KEY, JSON.stringify([...this.unlocked]));
    } catch {
      // private mode: it just will not persist
    }
    bus.emit('achievement:unlocked', {
      id: def.id,
      title: def.title,
      description: def.description,
    });
    return def;
  }
}

function detectStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export const achievements = new AchievementStore(detectStorage());

/** Unlock the Golden Byte skin and the SIGNALS achievement together. */
export function unlockSignals(): boolean {
  achievements.unlock('signals');
  return settings.unlockGolden();
}
