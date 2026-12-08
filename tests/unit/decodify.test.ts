import { describe, expect, it } from 'vitest';
import { cleanLine, templateLines, type OracleContext } from '@/ai/oracle';
import { isPlayableGenerated } from '@/ai/glitchRoom';
import { generateLevel, dailySeed, PROC_HEIGHT } from '@/levels/procedural';
import { WORLDS } from '@/levels/worlds';
import { GameState } from '@/systems/GameState';
import { formatTime, maskedWord, shardSlots, shardsFound, spaced } from '@/utils/cipher';
import { laserPhase, LASER_WARNING_MS } from '@/utils/laserTiming';
import { rectsOverlap } from '@/utils/math';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef } from '@/types';

const allShipped = (): LevelDef[] => WORLDS.flatMap((world) => world.levels);

describe('cipher shards', () => {
  const level = {
    objects: [
      { type: 'coin', x: 1, y: 1 },
      { type: 'shard', x: 2, y: 1, letter: 's' },
      { type: 'shard', x: 3, y: 1, letter: 'N' },
      { type: 'goal', x: 4, y: 1 },
      { type: 'shard', x: 5, y: 1, letter: 'OW' },
    ],
  };

  it('reads letters in object order and remembers object indices', () => {
    expect(shardSlots(level)).toEqual([
      { objectIndex: 1, letter: 'S' },
      { objectIndex: 2, letter: 'N' },
      { objectIndex: 4, letter: 'O' },
    ]);
  });

  it('masks letters that are not collected yet', () => {
    const slots = shardSlots(level);
    expect(maskedWord(slots, new Set([1, 4]))).toBe('S_O');
    expect(shardsFound(slots, new Set([1, 4, 0]))).toBe(2);
    expect(spaced('S_O')).toBe('S _ O');
  });

  it('formats times as 00:00.00', () => {
    expect(formatTime(0)).toBe('00:00.00');
    expect(formatTime(65_432)).toBe('01:05.43');
  });
});

describe('GameState checkpoints', () => {
  it('rolls back coins and score to the checkpoint on respawn', () => {
    const state = new GameState();
    state.startRun('2-1');
    state.addCoin();
    state.markCollected(3);
    state.setCheckpoint('2-1', { x: 40, y: 14 }, 7);
    state.addCoin();
    state.markCollected(9);
    state.addScore(500);

    const checkpoint = state.respawn();
    expect(checkpoint?.tile).toEqual({ x: 40, y: 14 });
    expect(state.coins).toBe(1);
    expect(state.score).toBe(10);
    expect([...state.collected]).toEqual([3]);
  });

  it('respawns at the level start when no checkpoint was lit', () => {
    const state = new GameState();
    state.startRun('1-1');
    state.addCoin();
    expect(state.respawn()).toBeUndefined();
    expect(state.coins).toBe(0);
  });

  it('a manual restart clears the checkpoint and the timer', () => {
    const state = new GameState();
    state.startRun('1-2');
    state.levelTimeMs = 9000;
    state.setCheckpoint('1-2', { x: 5, y: 5 }, 1);
    state.restartLevel();
    expect(state.checkpoint).toBeUndefined();
    expect(state.levelTimeMs).toBe(0);
  });

  it('entering the next level keeps the run but resets level counters', () => {
    const state = new GameState();
    state.startRun('1-1');
    state.addCoin();
    state.deaths = 2;
    state.enterLevel('1-2');
    expect(state.coins).toBe(1);
    expect(state.levelCoins).toBe(0);
    expect(state.deaths).toBe(0);
    expect(state.respawn()).toBeUndefined();
    expect(state.coins).toBe(1);
  });
});

describe('firewall laser timing', () => {
  it('cycles off -> warn -> on', () => {
    const on = 1000;
    const off = 2000;
    expect(laserPhase(0, on, off, 0)).toBe('off');
    expect(laserPhase(off - LASER_WARNING_MS + 1, on, off, 0)).toBe('warn');
    expect(laserPhase(off + 10, on, off, 0)).toBe('on');
    expect(laserPhase(on + off + 10, on, off, 0)).toBe('off');
  });

  it('honours the phase offset', () => {
    expect(laserPhase(0, 1000, 2000, 2100)).toBe('on');
  });
});

describe('rectsOverlap', () => {
  const a = { left: 0, top: 0, right: 32, bottom: 32 };
  it('detects overlap but ignores touching edges', () => {
    expect(rectsOverlap(a, { left: 16, top: 16, right: 48, bottom: 48 })).toBe(true);
    expect(rectsOverlap(a, { left: 32, top: 0, right: 64, bottom: 32 })).toBe(false);
    expect(rectsOverlap(a, { left: 0, top: 31, right: 32, bottom: 64 }, 2)).toBe(false);
  });
});

describe('shipped levels', () => {
  it('has at least five levels in two worlds, all valid', () => {
    expect(WORLDS.length).toBeGreaterThanOrEqual(2);
    expect(allShipped().length).toBeGreaterThanOrEqual(5);
    for (const level of allShipped()) {
      expect(validateLevel(level, level.id).errors).toEqual([]);
    }
  });

  it('every level hides a 4-letter cipher word', () => {
    for (const level of allShipped()) {
      const word = shardSlots(level)
        .map((slot) => slot.letter)
        .join('');
      expect(word, level.id).toMatch(/^[A-Z]{4}$/);
    }
  });

  it('places pickups, NPCs and beacons in open air, not inside walls', () => {
    const blocking = new Set(['solid', 'bit0', 'bit1']);
    for (const level of allShipped()) {
      for (const object of level.objects ?? []) {
        if (object.type === 'hazard.laser') continue;
        const char = level.map[object.y]?.[object.x] ?? '.';
        expect(
          blocking.has(level.legend[char] ?? ''),
          `${level.id} ${object.type}@${object.x},${object.y}`,
        ).toBe(false);
      }
    }
  });

  it('World 2 uses the Bit Flip blocks', () => {
    const world2 = WORLDS.find((world) => world.id === 2);
    for (const level of world2?.levels ?? []) {
      const kinds = new Set(Object.values(level.legend));
      const used = level.map.join('');
      const hasBits = [...kinds].some((kind) => kind.startsWith('bit')) && /[01]/.test(used);
      expect(hasBits, level.id).toBe(true);
    }
  });
});

describe('procedural Glitch Room', () => {
  it('produces valid, screen-tall levels for many seeds', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const level = generateLevel(seed * 7919);
      expect(validateLevel(level, `seed ${seed}`).errors).toEqual([]);
      expect(level.map.length).toBe(PROC_HEIGHT);
      expect(level.objects?.filter((o) => o.type === 'goal')).toHaveLength(1);
      expect(level.map.join('')).toMatch(/0/);
      expect(isPlayableGenerated(level)).toBe(true);
    }
  });

  it('is deterministic per seed', () => {
    expect(generateLevel(42)).toEqual(generateLevel(42));
    expect(generateLevel(42).map).not.toEqual(generateLevel(43).map);
  });

  it('never leaves a floor pit wider than the jump can clear', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const level = generateLevel(seed);
      const width = level.map[0].length;
      const bottom = level.map[level.map.length - 1];
      let run = 0;
      const orbs = (level.objects ?? []).filter((o) => o.type === 'orb.pulse').map((o) => o.x);
      for (let x = 0; x < width; x++) {
        // A column is a pit if nothing in it is solid or one-way or a bit block.
        const column = level.map.map((row) => row[x]);
        const support = column.some(
          (char) => char === '#' || char === '=' || char === '0' || char === '1',
        );
        run = support ? 0 : run + 1;
        // Wider pits are only allowed with a Pulse Orb over them (second jump).
        const orbHelp = orbs.some((ox) => Math.abs(ox - x) <= 4);
        expect(run, `seed ${seed} col ${x}`).toBeLessThanOrEqual(orbHelp ? 7 : 4);
      }
      expect(bottom[0]).toBe('#');
    }
  });

  it('uses a YYYYMMDD daily seed', () => {
    expect(dailySeed(new Date(2026, 11, 8))).toBe(20261208);
  });
});

describe('AI Oracle safety', () => {
  const ctx: OracleContext = {
    levelName: 'Bit Flip',
    mechanic: 'Press X to flip.',
    deaths: 4,
    shardsFound: 1,
    shardsTotal: 4,
    seconds: 30,
  };

  it('cleans and limits model lines', () => {
    expect(cleanLine('  "**Hold jump** for the ledge!"  ')).toBe('Hold jump for the ledge!');
    expect(cleanLine('Sure! Here are three lines')).toBeNull();
    expect(cleanLine('x'.repeat(200))?.length).toBeLessThanOrEqual(70);
  });

  it('builds deterministic, context-aware offline lines', () => {
    const persona = { name: 'Mira', role: 'archivist' };
    const lines = templateLines(persona, ctx);
    expect(lines).toEqual(templateLines(persona, ctx));
    expect(lines.join(' ')).toContain('4 tries');
    expect(lines.join(' ')).toContain('3 cipher shards');
  });

  it('rejects generated levels that would not be fair to play', () => {
    const good = generateLevel(7);
    expect(isPlayableGenerated(good)).toBe(true);
    expect(
      isPlayableGenerated({
        ...good,
        objects: [...(good.objects ?? []), { type: 'boss.dragon', x: 3, y: 3 }],
      }),
    ).toBe(false);
    expect(isPlayableGenerated({ ...good, map: good.map.slice(0, 5) })).toBe(false);
    expect(isPlayableGenerated('not a level')).toBe(false);
  });
});

/* ------------------------------------------------------------ v1.1 features */

import { canDamage, kernelTiming, shieldUp } from '@/utils/bossRules';
import {
  codebookComplete,
  codebookEntries,
  passphraseProgress,
  passphraseTyped,
  PASSPHRASE,
} from '@/utils/codebook';
import {
  decodeGhost,
  packSample,
  sampleAt,
  saveGhostIfBetter,
  loadGhost,
  type GhostRun,
} from '@/utils/ghost';

describe('Echo ghost', () => {
  const run: GhostRun = {
    v: 1,
    interval: 50,
    timeMs: 100,
    data: [
      ...packSample(0, 0, 1, false),
      ...packSample(10, 20, 2, true),
      ...packSample(500, 20, 3, true),
    ],
  };

  it('interpolates between samples and packs frame + flip', () => {
    const pose = sampleAt(run, 25);
    expect(pose).toEqual({ x: 5, y: 10, frame: 1, flip: false });
    expect(sampleAt(run, 50)?.flip).toBe(true);
  });

  it('snaps across respawn teleports and ends after the run', () => {
    expect(sampleAt(run, 75)?.x).toBe(10);
    expect(sampleAt(run, 101)).toBeNull();
  });

  it('rejects malformed stored data', () => {
    expect(decodeGhost({ v: 1, interval: 50, timeMs: 10, data: [1, 2] })).toBeNull();
    expect(decodeGhost('nope')).toBeNull();
    expect(decodeGhost(run)).toEqual(run);
  });

  it('only keeps a faster run', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    expect(saveGhostIfBetter(storage, '2-1', run)).toBe(true);
    expect(saveGhostIfBetter(storage, '2-1', { ...run, timeMs: 150 })).toBe(false);
    expect(saveGhostIfBetter(storage, '2-1', { ...run, timeMs: 90 })).toBe(true);
    expect(loadGhost(storage, '2-1')?.timeMs).toBe(90);
  });
});

describe('Kernel boss rules', () => {
  it('only takes damage when stunned with the shield down', () => {
    expect(shieldUp(0, 0)).toBe(true);
    expect(canDamage('stunned', 1, 0)).toBe(true);
    expect(canDamage('stunned', 0, 0)).toBe(false);
    expect(canDamage('hover', 1, 0)).toBe(false);
  });

  it('gets faster as it loses health', () => {
    const full = kernelTiming(3, 3);
    const last = kernelTiming(1, 3);
    expect(last.slamSpeed).toBeGreaterThan(full.slamSpeed);
    expect(last.stunMs).toBeLessThan(full.stunMs);
    expect(last.stunMs).toBeGreaterThan(800);
  });
});

describe('Codebook passphrase', () => {
  it('the shipped words spell SIGNALS in zone order', () => {
    const entries = codebookEntries(allShipped(), (id) =>
      shardSlots(allShipped().find((level) => level.id === id) ?? { objects: [] })
        .map((slot) => slot.letter)
        .join(''),
    );
    expect(passphraseProgress(entries)).toBe(PASSPHRASE);
    expect(codebookComplete(entries)).toBe(true);
  });

  it('shows progress with blanks for undecoded zones', () => {
    const entries = codebookEntries(allShipped(), (id) =>
      id === '1-1' ? 'SNOW' : id === '2-1' ? 'G_TE' : undefined,
    );
    expect(passphraseProgress(entries)).toBe('S______');
    expect(codebookComplete(entries)).toBe(false);
  });

  it('detects the passphrase typed on the title screen', () => {
    let buffer = '';
    let matched = false;
    for (const key of 'XXSIGNALS') ({ buffer, matched } = passphraseTyped(buffer, key));
    expect(matched).toBe(true);
  });

  it('there is a boss level with a sealed goal', () => {
    const boss = allShipped().find((level) => level.objects?.some((o) => o.type === 'boss.kernel'));
    expect(boss?.objects?.find((o) => o.type === 'goal')?.sealed).toBe(true);
  });
});

/* ------------------------------------------------- v1.2: guide extras */

import { crushedBy, flipBlocked } from '@/utils/bits';
import { acceptHintReply, canRequestHint, HINT_COOLDOWN_MS, pickHint } from '@/utils/hints';
import { betterRank, rankFor, rankPoints } from '@/utils/rank';
import { nextLevel } from '@/levels/worlds';
import { SaveManager } from '@/systems/SaveManager';

describe('phase collision decisions', () => {
  const block = { left: 100, top: 100, right: 132, bottom: 132 };
  it('refuses a flip that would make a block solid inside the hero', () => {
    expect(flipBlocked({ left: 105, top: 105, right: 121, bottom: 129 }, [block])).toBe(true);
  });
  it('allows standing on top of or beside a block', () => {
    expect(flipBlocked({ left: 105, top: 76, right: 121, bottom: 100 }, [block])).toBe(false);
    expect(flipBlocked({ left: 132, top: 105, right: 148, bottom: 129 }, [block])).toBe(false);
  });
  it('crushes enemies caught inside a block', () => {
    expect(crushedBy({ left: 104, top: 104, right: 128, bottom: 130 }, [block])).toBe(true);
    expect(crushedBy({ left: 140, top: 104, right: 164, bottom: 130 }, [block])).toBe(false);
  });
});

describe('H hints', () => {
  const hints = ['first', 'second', 'third', 'fourth'];
  it('starts with early hints and moves on after a checkpoint', () => {
    expect(pickHint(hints, 'fb', { checkpoint: false, deaths: 0, presses: 0 })).toBe('first');
    expect(pickHint(hints, 'fb', { checkpoint: true, deaths: 0, presses: 0 })).toBe('third');
  });
  it('cycles with presses and deaths, and falls back when empty', () => {
    expect(pickHint(hints, 'fb', { checkpoint: false, deaths: 1, presses: 1 })).toBe('third');
    expect(pickHint([], 'fb', { checkpoint: false, deaths: 0, presses: 0 })).toBe('fb');
  });
  it('rejects blank or oversized model replies and rate-limits requests', () => {
    expect(acceptHintReply('   ')).toBeNull();
    expect(acceptHintReply('x'.repeat(400))).toBeNull();
    expect(acceptHintReply('  Flip mid-air.  ')).toBe('Flip mid-air.');
    expect(canRequestHint(1000, 0)).toBe(false);
    expect(canRequestHint(HINT_COOLDOWN_MS + 1, 0)).toBe(true);
  });
});

describe('ranks', () => {
  const base = { timeMs: 30_000, parMs: 40_000, deaths: 0, shardsFound: 4, shardsTotal: 4 };
  it('gives S for a fast, deathless, complete run', () => {
    expect(rankPoints(base)).toEqual({ time: 2, deaths: 2, shards: 2 });
    expect(rankFor(base)).toBe('S');
  });
  it('uses the documented thresholds', () => {
    expect(rankFor({ ...base, deaths: 1 })).toBe('A');
    expect(rankFor({ ...base, timeMs: 55_000, deaths: 2 })).toBe('B');
    expect(rankFor({ ...base, timeMs: 99_000, deaths: 5, shardsFound: 2 })).toBe('C');
    expect(rankFor({ ...base, timeMs: 99_000, deaths: 5, shardsFound: 0 })).toBe('D');
    expect(rankFor({ ...base, shardsFound: 0, shardsTotal: 0 })).toBe('S');
  });
  it('keeps the better rank', () => {
    expect(betterRank('B', 'S')).toBe('S');
    expect(betterRank(undefined, 'C')).toBe('C');
    expect(betterRank('A', 'B')).toBe('A');
  });
});

describe('progression through the final stage', () => {
  it('walks 1-1 → … → 3-1 with next-level links and unlocks on a fresh save', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    const save = new SaveManager(storage);
    const visited: string[] = [];
    let current: string | undefined = '1-1';
    while (current) {
      expect(save.isUnlocked(current), current).toBe(true);
      visited.push(current);
      save.recordBest(current, { coins: 0, score: 0, rank: 'C' });
      const next = nextLevel(current);
      if (next) save.unlock(next.id);
      current = next?.id;
    }
    expect(visited).toEqual(['1-1', '1-2', '2-1', '2-2', '2-3', '2-4', '3-1']);
    expect(new SaveManager(storage).bestFor('3-1')?.rank).toBe('C');
  });

  it('every terminal opens at least one firewall in the same level', () => {
    for (const level of allShipped()) {
      const objects = level.objects ?? [];
      for (const terminal of objects.filter((o) => o.type === 'terminal')) {
        const walls = objects.filter((o) => o.type === 'firewall' && o.link === terminal.link);
        expect(walls.length, `${level.id} terminal ${String(terminal.link)}`).toBeGreaterThan(0);
      }
      for (const wall of objects.filter((o) => o.type === 'firewall')) {
        const has = objects.some((o) => o.type === 'terminal' && o.link === wall.link);
        expect(has, `${level.id} firewall ${String(wall.link)} has no terminal`).toBe(true);
      }
    }
  });

  it('hacked terminals survive a checkpoint respawn but not a restart', () => {
    const state = new GameState();
    state.startRun('2-3');
    state.switches.add(40);
    state.setCheckpoint('2-3', { x: 27, y: 14 }, 3);
    state.switches.add(41);
    state.respawn();
    expect([...state.switches]).toEqual([40]);
    state.restartLevel();
    expect([...state.switches]).toEqual([]);
  });
});

/* ------------------------------------------------- v1.3: late game + trophies */

import { ACHIEVEMENTS, AchievementStore } from '@/systems/Achievements';

describe('achievements', () => {
  it('unlock once, persist, and ignore unknown ids', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const store = new AchievementStore(storage);
    expect(store.unlock('first-flip')?.title).toBe('Bit Flipper');
    expect(store.unlock('first-flip')).toBeNull();
    expect(store.unlock('nope')).toBeNull();
    expect(new AchievementStore(storage).has('first-flip')).toBe(true);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});

describe('late game difficulty', () => {
  it('ramps difficulty up toward the final zone, which is an escape', () => {
    const levels = allShipped();
    const ratings = levels.map((level) => level.difficulty ?? 0);
    for (let i = 1; i < ratings.length; i++)
      expect(ratings[i]).toBeGreaterThanOrEqual(ratings[i - 1]);
    const last = levels[levels.length - 1];
    expect(last.difficulty).toBe(5);
    expect(last.objects?.some((o) => o.type === 'hazard.corruption')).toBe(true);
    // The escape has two terminals and their firewalls.
    expect(last.objects?.filter((o) => o.type === 'terminal')).toHaveLength(2);
  });
});
