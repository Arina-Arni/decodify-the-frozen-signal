import { aiConfig, askLines } from '@/ai/client';
import { bus } from '@/core/EventBus';
import { acceptHintReply } from '@/utils/hints';

/**
 * The Oracle: Decodify's optional AI layer (bonus track).
 *
 *  - NPCs marked `"oracle": true` get fresh lines that react to the run
 *    (deaths, shards found, time spent, the level's mechanic).
 *  - After repeated deaths, an adaptive hint is shown.
 *
 * Offline-first: one quick probe of `/v1/models` decides whether to call the
 * model at all. When the gateway is off (the judging default) nothing waits
 * on the network — NPCs use deterministic, context-aware template lines and
 * hints come from the level's authored `hints`. Every model reply is
 * sanitised and length-limited before it reaches a speech bubble.
 */

export interface OracleContext {
  levelName: string;
  story?: string;
  theme?: string;
  /** Short description of what the level is about, for the prompt. */
  mechanic: string;
  deaths: number;
  shardsFound: number;
  shardsTotal: number;
  seconds: number;
}

export interface NpcPersona {
  name: string;
  role: string;
}

export type OracleState = 'unknown' | 'online' | 'offline';

const PROBE_TIMEOUT_MS = 2500;
const MAX_LINE = 70;

let state: OracleState = 'unknown';
let probing: Promise<boolean> | undefined;

export function oracleState(): OracleState {
  return state;
}

function setState(next: OracleState): void {
  if (state === next) return;
  state = next;
  bus.emit('ai:status', { online: next === 'online' });
}

/**
 * Is a gateway configured at all? Only `.env.local` (VITE_AI_*) or the
 * `?oracle=1` URL flag turn the Oracle on. Without either we never touch the
 * network, so a judge's offline build has zero failed requests and zero
 * console errors.
 */
export function oracleConfigured(): boolean {
  const vars: unknown[] = [
    import.meta.env?.VITE_AI_BASE_URL,
    import.meta.env?.VITE_AI_API_KEY,
    import.meta.env?.VITE_AI_MODEL,
  ];
  if (vars.some((value) => typeof value === 'string' && value.length > 0)) return true;
  try {
    return (
      typeof location !== 'undefined' && new URLSearchParams(location.search).get('oracle') === '1'
    );
  } catch {
    return false;
  }
}

/**
 * Check once whether an OpenAI-compatible gateway answers. Never throws.
 * A static host that answers every path with index.html does not count:
 * the reply must be JSON with a `data` array.
 */
export function probeOracle(): Promise<boolean> {
  if (probing) return probing;
  probing = (async () => {
    if (typeof fetch === 'undefined' || !oracleConfigured()) {
      setState('offline');
      return false;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
      const { baseUrl, apiKey } = aiConfig();
      const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/models`, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { data?: unknown };
      const online = Array.isArray(body?.data);
      setState(online ? 'online' : 'offline');
      return online;
    } catch {
      setState('offline');
      return false;
    } finally {
      clearTimeout(timer);
    }
  })();
  return probing;
}

/** Make a model line safe for a speech bubble. Returns null if nothing usable. */
export function cleanLine(raw: string): string | null {
  const line = raw
    .replace(/[`*_#>]/g, '')
    .replace(/^["'“”\s]+|["'“”\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (line.length < 2) return null;
  if (/^(as an ai|i am an ai|sure[,!]|here (are|is))/i.test(line)) return null;
  return line.length > MAX_LINE ? `${line.slice(0, MAX_LINE - 1).trimEnd()}…` : line;
}

/**
 * Deterministic, context-aware lines used when the model is unavailable.
 * Same context in, same lines out — so offline play is still reactive.
 */
export function templateLines(npc: NpcPersona, ctx: OracleContext): string[] {
  const lines: string[] = [];
  const missing = ctx.shardsTotal - ctx.shardsFound;

  if (ctx.deaths >= 2) {
    lines.push(`${ctx.deaths} tries? The signal remembers every one.`);
    lines.push('Slow down. Read the pattern, then move.');
  } else if (ctx.deaths > 0) {
    lines.push('A small setback. The checkpoint kept your place.');
  } else {
    lines.push(`Welcome to ${ctx.levelName}, courier.`);
  }

  if (ctx.shardsTotal > 0) {
    lines.push(
      missing === 0
        ? 'You found every shard here. The word is whole!'
        : `${missing} cipher shard${missing === 1 ? '' : 's'} still hide in this zone.`,
    );
  }

  lines.push(ctx.mechanic);
  if (npc.role) lines.push(`I'm the ${npc.role} here. Keep the signal alive.`);
  return lines.slice(0, 4);
}

/**
 * Ask the model for fresh NPC lines. Resolves to `null` (use the fallback)
 * when offline, on timeout, or when the reply is unusable.
 */
export async function oracleLines(npc: NpcPersona, ctx: OracleContext): Promise<string[] | null> {
  const online = await probeOracle();
  if (!online) return null;

  const prompt = [
    `You are ${npc.name}, the ${npc.role}, an NPC in "Decodify", a winter platformer`,
    `where a courier named Byte decodes a frozen, corrupted signal.`,
    `Current level: "${ctx.levelName}"${ctx.story ? ` (${ctx.story})` : ''}.`,
    `Level mechanic: ${ctx.mechanic}`,
    `The player has died ${ctx.deaths} times here, found ${ctx.shardsFound} of ${ctx.shardsTotal}`,
    `cipher shards, and has spent ${Math.round(ctx.seconds)} seconds in the level.`,
    `Write 3 short in-character lines (max 10 words each) reacting to that.`,
    `One line should be a concrete, useful tip. No numbering, no quotes, no emojis.`,
  ].join(' ');

  const reply = await askLines(prompt, { temperature: 0.8 });
  if (!reply) return null;
  const lines = reply.map(cleanLine).filter((line): line is string => line !== null);
  return lines.length > 0 ? lines.slice(0, 4) : null;
}

/** Ask for one adaptive hint. `null` means use the authored hint. */
export async function oracleHint(ctx: OracleContext): Promise<string | null> {
  const online = await probeOracle();
  if (!online) return null;

  const reply = await askLines(
    [
      `In the platformer level "${ctx.levelName}" the player has died ${ctx.deaths} times.`,
      `Level mechanic: ${ctx.mechanic}`,
      `Controls: arrows/A-D move, Space jump (hold for higher), X flips the world bit`,
      `(0-blocks and 1-blocks swap between solid and ghost).`,
      `Give ONE encouraging, specific tip in at most 16 words. No quotes.`,
    ].join(' '),
    { temperature: 0.6 },
  );
  // Reject blank or oversized replies before cleaning (fallback stays visible).
  const raw = acceptHintReply(reply?.find((entry) => entry.trim().length > 0));
  return raw ? cleanLine(raw) : null;
}
