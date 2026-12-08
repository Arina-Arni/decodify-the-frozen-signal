import type { LevelDef } from '../types';
import { shardSlots } from './cipher';

/**
 * The codebook meta-puzzle. Every zone's cipher word starts with one letter
 * of the passphrase, in zone order: SNOW, ICED, GATE, NODE, AURA, LINK, SAVE →
 * S-I-G-N-A-L-S. Decoding every word reveals SIGNALS and unlocks the Golden Byte.
 */

export const PASSPHRASE = 'SIGNALS';

export interface CodebookEntry {
  levelId: string;
  name: string;
  /** Best decoded word, `_` for unknown letters. */
  word: string;
  decoded: boolean;
}

export function codebookEntries(
  levels: LevelDef[],
  bestCipher: (levelId: string) => string | undefined,
): CodebookEntry[] {
  return levels
    .filter((level) => shardSlots(level).length > 0)
    .map((level) => {
      const length = shardSlots(level).length;
      const stored = bestCipher(level.id);
      const word = stored && stored.length === length ? stored : '_'.repeat(length);
      return { levelId: level.id, name: level.name, word, decoded: !word.includes('_') };
    });
}

/** First letters of fully decoded words, `_` for the rest. */
export function passphraseProgress(entries: CodebookEntry[]): string {
  return entries.map((entry) => (entry.decoded ? entry.word[0] : '_')).join('');
}

export function codebookComplete(entries: CodebookEntry[]): boolean {
  return entries.length > 0 && passphraseProgress(entries) === PASSPHRASE;
}

/**
 * Title-screen secret: feed key presses, get true once the last letters typed
 * spell the passphrase.
 */
export function passphraseTyped(buffer: string, key: string): { buffer: string; matched: boolean } {
  const next = (buffer + key.toUpperCase()).slice(-PASSPHRASE.length);
  return { buffer: next, matched: next === PASSPHRASE };
}
