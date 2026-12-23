import { describe, expect, test } from 'bun:test';
import type { Keystroke } from '../types';
import { RhythmVerdict, clock, speedRhythm } from './rhythm';

/** Keystrokes at a steady `cpm` from `fromMs` to `toMs`. */
function typeAt(cpm: number, fromMs: number, toMs: number): Keystroke[] {
  const gap = 60_000 / cpm;
  const out: Keystroke[] = [];
  for (let t = fromMs; t < toMs; t += gap) {
    out.push({ t, key: 'a', expected: 'a', correct: true, index: out.length });
  }
  return out;
}

describe('speedRhythm', () => {
  test('an even pace is steady', () => {
    const r = speedRhythm(typeAt(200, 0, 120_000), 120_000)!;
    expect(r.verdict).toBe(RhythmVerdict.Steady);
    expect(r.consistency).toBeGreaterThan(90);
    expect(Math.round(r.averageWpm)).toBe(40);
  });

  test('a fast start and a slow finish shows as a slowdown', () => {
    const keys = [...typeAt(300, 0, 60_000), ...typeAt(150, 60_000, 120_000)];
    const r = speedRhythm(keys, 120_000)!;
    expect(r.trendPct).toBeLessThan(-40);
    expect(r.peak.t).toBeLessThan(60_000);
    expect(r.slowest.t).toBeGreaterThanOrEqual(60_000);
    expect(r.verdict).not.toBe(RhythmVerdict.Steady);
  });

  test('a stall is the slowest point, and counted as a pause', () => {
    const keys = [...typeAt(200, 0, 50_000), ...typeAt(200, 65_000, 120_000)];
    const r = speedRhythm(keys, 120_000)!;
    expect(r.slowest.t).toBeGreaterThanOrEqual(40_000);
    expect(r.slowest.t).toBeLessThan(70_000);
    expect(r.pauses).toBe(1);
  });

  test('too short a run has no rhythm', () => {
    expect(speedRhythm(typeAt(200, 0, 3_000), 3_000)).toBeNull();
  });

  test('clock formats m:ss', () => {
    expect(clock(65_000)).toBe('1:05');
  });
});
