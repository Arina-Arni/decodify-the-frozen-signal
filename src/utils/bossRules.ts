import type { Bit } from '../types';

/**
 * Rules for the Kernel boss, kept pure so they are unit-tested.
 *
 * The Kernel's shield is made of one bit. While the world bit equals the
 * shield's bit, the shield is up and stomps bounce off. Flip the world to the
 * other bit and the shield drops; stomp the Kernel while it is stunned after a
 * slam to deal damage.
 */

export type KernelMode = 'hover' | 'warn' | 'slam' | 'stunned' | 'rise' | 'dead';

export function shieldUp(worldBit: Bit, shieldBit: Bit): boolean {
  return worldBit === shieldBit;
}

export function canDamage(mode: KernelMode, worldBit: Bit, shieldBit: Bit): boolean {
  return mode === 'stunned' && !shieldUp(worldBit, shieldBit);
}

export interface KernelTiming {
  /** Time spent tracking the player before a slam, ms. */
  hoverMs: number;
  /** Telegraph before the slam, ms. */
  warnMs: number;
  /** Time stuck on the floor after a slam, ms. */
  stunMs: number;
  /** Downward slam speed, px/s. */
  slamSpeed: number;
  /** Horizontal tracking speed while hovering, px/s. */
  hoverSpeed: number;
}

/** The fight speeds up as the Kernel loses health. */
export function kernelTiming(hp: number, maxHp: number): KernelTiming {
  const lost = Math.max(0, Math.min(maxHp, maxHp - hp));
  return {
    hoverMs: 2200 - lost * 350,
    warnMs: 650 - lost * 80,
    stunMs: 1900 - lost * 250,
    slamSpeed: 720 + lost * 110,
    hoverSpeed: 120 + lost * 45,
  };
}
