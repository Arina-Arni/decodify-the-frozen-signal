/** Warning window before a firewall laser turns lethal, ms. */
export const LASER_WARNING_MS = 600;

export type LaserPhase = 'off' | 'warn' | 'on';

/**
 * Pure timing for a firewall laser, so it can be unit-tested without Phaser.
 * The cycle is: off → warn (last part of off) → on.
 */
export function laserPhase(timeMs: number, on: number, off: number, offset: number): LaserPhase {
  const period = on + off;
  const t = (((timeMs + offset) % period) + period) % period;
  if (t >= off) return 'on';
  if (t >= off - Math.min(LASER_WARNING_MS, off)) return 'warn';
  return 'off';
}
