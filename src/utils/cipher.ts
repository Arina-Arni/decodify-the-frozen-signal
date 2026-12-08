import type { LevelDef } from '../types';

/**
 * Cipher shards: every level hides a word, one letter per `shard` object.
 * The word is the shards' letters in the order they appear in `objects`.
 *
 * Pure helpers (no Phaser) so the HUD, result screen and tests share them.
 */

export interface ShardSlot {
  /** Index into `level.objects`. */
  objectIndex: number;
  letter: string;
}

/** Shard slots of a level, in word order. */
export function shardSlots(level: Pick<LevelDef, 'objects'>): ShardSlot[] {
  const slots: ShardSlot[] = [];
  (level.objects ?? []).forEach((spec, objectIndex) => {
    if (spec.type !== 'shard') return;
    const letter = typeof spec.letter === 'string' && spec.letter.length > 0 ? spec.letter : '?';
    slots.push({ objectIndex, letter: letter[0].toUpperCase() });
  });
  return slots;
}

/** The secret word with `_` for letters not found yet. */
export function maskedWord(slots: ShardSlot[], collected: ReadonlySet<number>): string {
  return slots.map((slot) => (collected.has(slot.objectIndex) ? slot.letter : '_')).join('');
}

/** How many of the slots are in the collected set. */
export function shardsFound(slots: ShardSlot[], collected: ReadonlySet<number>): number {
  return slots.filter((slot) => collected.has(slot.objectIndex)).length;
}

/** Spaced-out display form: `S _ O W`. */
export function spaced(word: string): string {
  return word.split('').join(' ');
}

/** Format a millisecond duration as `00:00.00` (minutes, seconds, hundredths). */
export function formatTime(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const minutes = Math.min(99, Math.floor(safe / 60_000));
  const seconds = Math.floor((safe % 60_000) / 1000);
  const hundredths = Math.floor((safe % 1000) / 10);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(minutes)}:${pad(seconds)}.${pad(hundredths)}`;
}
