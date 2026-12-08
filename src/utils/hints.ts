/**
 * Adaptive hints (H key). Pure helpers so the choice of hint and the
 * acceptance rules for model replies are unit-tested.
 */

export interface HintContext {
  /** A checkpoint is lit in this level: later hints are more relevant. */
  checkpoint: boolean;
  /** Deaths in this level across retries. */
  deaths: number;
  /** How many times H was pressed in this attempt (cycles through hints). */
  presses: number;
}

/**
 * Pick a local hint immediately. After a checkpoint the second half of the
 * list (later sections) is preferred; repeated presses and deaths cycle on.
 */
export function pickHint(hints: readonly string[], fallback: string, ctx: HintContext): string {
  const usable = hints.filter((hint) => hint.trim().length > 0);
  if (usable.length === 0) return fallback;
  const base = ctx.checkpoint ? Math.floor(usable.length / 2) : 0;
  const index = (base + ctx.presses + Math.min(ctx.deaths, 2)) % usable.length;
  return usable[index];
}

/** Longest raw model reply we accept for a hint. Longer means it rambled. */
export const MAX_HINT_REPLY = 160;
/** Minimum time between AI hint requests, ms. */
export const HINT_COOLDOWN_MS = 8000;

/** Reject blank or oversized replies; returns the trimmed text or null. */
export function acceptHintReply(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (text.length < 4 || text.length > MAX_HINT_REPLY) return null;
  return text;
}

/** Rate limit for background requests. */
export function canRequestHint(now: number, lastRequestAt: number): boolean {
  return now - lastRequestAt >= HINT_COOLDOWN_MS;
}
