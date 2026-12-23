import type { Keystroke } from '../types';
import { CHARS_PER_WORD } from '../constants';

/**
 * Speed rhythm across one run: did the typist hold a pace, or surge and stall?
 *
 * The per-minute timeline is too coarse for this. A ten-minute test is ten
 * points, and a thirty-second stall vanishes inside the minute it happened
 * in. So the run is cut into short windows sized to its length, each window's
 * speed is measured, and the spread of those speeds is the answer.
 */

export interface RhythmPoint {
  /** Window start, ms from the start of the run. */
  t: number;
  /** Gross typing speed inside this window. */
  wpm: number;
}

export enum RhythmVerdict {
  /** Pace barely moved. */
  Steady = 'steady',
  /** Some drift, nothing alarming. */
  Mostly = 'mostly',
  /** Clear bursts and slow patches. */
  Uneven = 'uneven',
  /** Pace swung hard throughout. */
  Erratic = 'erratic',
}

export interface SpeedRhythm {
  points: RhythmPoint[];
  windowMs: number;
  averageWpm: number;
  peak: RhythmPoint;
  slowest: RhythmPoint;
  /** 0–100: 100 means every window ran at exactly the same speed. */
  consistency: number;
  verdict: RhythmVerdict;
  /** Second half against first half, in percent; negative means slowed down. */
  trendPct: number;
  /** Gaps of more than PAUSE_MS between two keys. */
  pauses: number;
}

/** A gap this long between keys is a stop, not a slow key. */
export const PAUSE_MS = 2_000;

/** Fewer windows than this and there is no rhythm to speak of. */
const MIN_POINTS = 3;

/**
 * Window size by run length: short enough that a stall shows up, long enough
 * that one hesitation does not read as a collapse. Aims at 12–40 points.
 */
function windowFor(elapsedMs: number): number {
  const sec = elapsedMs / 1000;
  if (sec <= 90) return 5_000;
  if (sec <= 240) return 10_000;
  if (sec <= 600) return 15_000;
  if (sec <= 1200) return 30_000;
  return 60_000;
}

/** Keys that produce text. Corrections are effort, not pace. */
function produces(k: Keystroke): boolean {
  return k.key !== 'Backspace' && k.key !== 'Delete';
}

export function speedRhythm(keystrokes: Keystroke[], elapsedMs: number): SpeedRhythm | null {
  if (keystrokes.length < 10 || elapsedMs <= 0) return null;
  const windowMs = windowFor(elapsedMs);
  const count = Math.ceil(elapsedMs / windowMs);
  const chars = new Array<number>(count).fill(0);
  for (const k of keystrokes) {
    if (!produces(k)) continue;
    const bucket = Math.floor(k.t / windowMs);
    if (bucket >= 0 && bucket < count) chars[bucket]! += k.key.length;
  }

  const points: RhythmPoint[] = [];
  for (let b = 0; b < count; b++) {
    const start = b * windowMs;
    const span = Math.min(windowMs, elapsedMs - start);
    // A last sliver of a window is mostly noise; under 40% of one it is dropped.
    if (b === count - 1 && b > 0 && span < windowMs * 0.4) break;
    const minutes = span / 60_000;
    points.push({ t: start, wpm: round1(chars[b]! / CHARS_PER_WORD / minutes) });
  }
  if (points.length < MIN_POINTS) return null;

  const speeds = points.map((p) => p.wpm);
  const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
  const sd = Math.sqrt(speeds.reduce((a, s) => a + (s - mean) ** 2, 0) / speeds.length);
  const cv = mean === 0 ? 1 : sd / mean;
  const consistency = Math.round(Math.max(0, Math.min(100, 100 - cv * 100)));

  let peak = points[0]!;
  let slowest = points[0]!;
  for (const p of points) {
    if (p.wpm > peak.wpm) peak = p;
    if (p.wpm < slowest.wpm) slowest = p;
  }

  const half = Math.floor(points.length / 2);
  const avg = (xs: RhythmPoint[]) => xs.reduce((a, p) => a + p.wpm, 0) / Math.max(1, xs.length);
  const first = avg(points.slice(0, half));
  const second = avg(points.slice(points.length - half));
  const trendPct = first === 0 ? 0 : Math.round(((second - first) / first) * 100);

  let pauses = 0;
  let last: number | null = null;
  for (const k of keystrokes) {
    if (last !== null && k.t - last > PAUSE_MS) pauses++;
    last = k.t;
  }

  return {
    points,
    windowMs,
    averageWpm: round1(mean),
    peak,
    slowest,
    consistency,
    verdict:
      consistency >= 85
        ? RhythmVerdict.Steady
        : consistency >= 70
          ? RhythmVerdict.Mostly
          : consistency >= 50
            ? RhythmVerdict.Uneven
            : RhythmVerdict.Erratic,
    trendPct,
    pauses,
  };
}

/** `m:ss` for a chart axis or a "slowest at" label. */
export function clock(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
