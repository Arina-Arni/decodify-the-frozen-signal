import { askJson } from '@/ai/client';
import { probeOracle } from '@/ai/oracle';
import { dailySeed, generateLevel } from '@/levels/procedural';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef } from '@/types';

/**
 * The Glitch Room: a generated level behind the `G` key on Level Select.
 *
 *  1. Always build the seeded procedural level first (instant, offline).
 *  2. If the Oracle gateway answers, ask the model for a level instead and
 *     accept it only if it passes `validateLevel` plus our own sanity rules.
 *  3. Anything else — offline, timeout, prose, a broken map — returns the
 *     procedural level. The player is never stuck on a spinner.
 */

export type GlitchSource = 'oracle' | 'procedural';

const ALLOWED_TYPES = new Set([
  'coin',
  'goal',
  'enemy.walker',
  'enemy.glitch',
  'shard',
  'checkpoint',
  'npc.keeper',
  'platform.moving',
  'orb.pulse',
]);

let presses = 0;

/** Extra checks on top of `validateLevel` for model-made levels. */
export function isPlayableGenerated(value: unknown): value is LevelDef {
  if (validateLevel(value, 'oracle').errors.length > 0) return false;
  const level = value as LevelDef;
  const width = level.map[0]?.length ?? 0;
  const height = level.map.length;
  if (width < 30 || width > 160 || height < 10 || height > 20) return false;
  const objects = level.objects ?? [];
  if (objects.filter((o) => o.type === 'goal').length !== 1) return false;
  if (!objects.every((o) => ALLOWED_TYPES.has(o.type))) return false;
  // The spawn must have floor somewhere below it.
  const sx = Math.floor(level.playerStart.x);
  const below = level.map.slice(Math.floor(level.playerStart.y) + 1).some((row) => {
    const kind = level.legend[row[sx] ?? '.'];
    return kind === 'solid' || kind === 'oneway';
  });
  return below;
}

const SYSTEM = `You design levels for "Decodify", a 2D platformer. Return ONE JSON object only.
Schema:
{ "id": string, "world": 9, "name": string, "theme": "glitch",
  "playerStart": { "x": number, "y": number },
  "legend": { "#": "solid", "=": "oneway", "^": "spike", "S": "spring", "0": "bit0", "1": "bit1" },
  "map": string[],   // exactly 17 rows, every row the SAME length (60-90 chars)
  "objects": [{ "type": string, "x": number, "y": number, ... }],
  "hint": string }
Physics: a jump clears gaps up to 4 tiles and climbs up to 3 tiles. A spring launches 8 tiles up.
Bit Flip: "0" tiles are solid while the world bit is 0, "1" tiles while it is 1; the player flips with X.
Rules:
- "." is empty. Rows 15-16 are mostly "#" floor. Column 0 and the last column are "#" walls.
- playerStart is an empty tile directly above floor, near the left.
- Exactly one {"type":"goal"} on an empty tile directly above floor near the right end.
- Use only these object types: coin, goal, enemy.walker, enemy.glitch, shard (with "letter"), checkpoint, npc.keeper (with "name" and "lines").
- 4 shard objects whose letters spell a 4-letter word, 8-15 coins, 2-4 enemies on floor.
- Include at least one wall of "0" tiles (4 tall) next to a pit bridged by "1" tiles.
- Coordinates are tiles (column, row from the top). No prose, no markdown.`;

export async function buildGlitchRoom(): Promise<{ level: LevelDef; source: GlitchSource }> {
  presses += 1;
  const seed = dailySeed() * 10 + (presses % 10);
  const fallback = generateLevel(seed);

  const online = await probeOracle();
  if (!online) return { level: fallback, source: 'procedural' };

  const generated = await askJson<LevelDef>(
    `Design a short, fair, fun Glitch Room level. Seed for variety: ${seed}.`,
    isPlayableGenerated,
    { system: SYSTEM, temperature: 0.9 },
  );
  if (!generated) return { level: fallback, source: 'procedural' };

  return {
    level: {
      ...generated,
      id: `glitch-ai-${seed}`,
      world: 9,
      theme: 'glitch',
      name: `Oracle Room #${seed % 10000}`,
      hints: fallback.hints,
      story: 'A zone the Oracle dreamed up.',
    },
    source: 'oracle',
  };
}
