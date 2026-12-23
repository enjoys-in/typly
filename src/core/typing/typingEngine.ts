import type { Keystroke, TimelinePoint } from '../types';
import { CHARS_PER_WORD } from '../constants';

export type CharState = 'untyped' | 'correct' | 'incorrect';

export interface Evaluation {
  /** One state per *passage* character. */
  states: CharState[];
  /** Typed characters that landed on the right passage character. */
  correctChars: number;
  /**
   * Character-level errors: a wrong, dropped or extra character counts one,
   * a swapped pair ("teh") counts its two characters.
   */
  incorrectChars: number;
  /**
   * How far into the passage the typing has reached, *after* alignment. Not
   * `typed.length`: one dropped letter puts the typist a character ahead of
   * their own text, and the caret has to follow the passage, not the count.
   */
  cursor: number;
}

/**
 * What was typed, aligned against the passage.
 *
 * This used to compare character *i* of the typing with character *i* of the
 * passage. That holds only until the first dropped or doubled letter: from
 * there every following character is off by one, the whole rest of the
 * passage paints red, and accuracy falls to 10% for a run with three typos in
 * it. Typists rightly read that as the app being broken.
 *
 * So the typing is aligned the way an examiner marks a script. Whole words
 * that match are anchors (found by a forward walk that can step over a
 * skipped or an extra word); the stretches between anchors are compared
 * character by character with an edit distance that knows about dropped,
 * extra, wrong and swapped letters. One slip now costs one mark, in place.
 */
export function evaluate(passage: string, typed: string): Evaluation {
  if (passage === lastPassage && typed === lastTyped && lastResult) return lastResult;
  const result = align(passage, typed);
  lastPassage = passage;
  lastTyped = typed;
  lastResult = result;
  return result;
}

// The passage view, the live stats and the keystroke log all evaluate the same
// text on the same keystroke; one entry of memo makes that one alignment.
let lastPassage: string | null = null;
let lastTyped: string | null = null;
let lastResult: Evaluation | null = null;

interface Token {
  text: string;
  start: number;
  end: number;
}

const TOKEN_RE = /\S+/g;

let tokenCacheKey: string | null = null;
let tokenCache: Token[] = [];

function tokens(text: string): Token[] {
  return [...text.matchAll(TOKEN_RE)].map((m) => ({
    text: m[0],
    start: m.index,
    end: m.index + m[0].length,
  }));
}

/** The passage barely changes between keystrokes; its tokens are kept. */
function passageTokens(passage: string): Token[] {
  if (passage !== tokenCacheKey) {
    tokenCacheKey = passage;
    tokenCache = tokens(passage);
  }
  return tokenCache;
}

/** How far ahead a skipped or repeated stretch of words is looked for. */
const RESYNC_LOOKAHEAD = 24;

/**
 * Above this many DP cells a stretch is compared position by position. Only a
 * typist who has abandoned the passage entirely reaches it.
 */
const MAX_ALIGN_CELLS = 400_000;

function align(passage: string, typed: string): Evaluation {
  const states: CharState[] = new Array<CharState>(passage.length).fill('untyped');
  const tally = { correct: 0, incorrect: 0 };
  // Free-form runs have no passage to be right or wrong against.
  if (!passage || !typed) return { states, correctChars: 0, incorrectChars: 0, cursor: 0 };

  const pTok = passageTokens(passage);
  const tTok = tokens(typed);
  // The last word is still being typed unless whitespace closed it — `ca` on
  // its way to `cat` is not a mistake, and must not be matched as a word.
  const complete = /\s$/.test(typed) ? tTok.length : tTok.length - 1;

  const anchors = findAnchors(pTok, tTok, complete);

  let p = 0;
  let t = 0;
  for (const [pi, ti] of anchors) {
    const pw = pTok[pi]!;
    const tw = tTok[ti]!;
    alignStretch(passage, p, pw.start, typed, t, tw.start, false, states, tally);
    for (let i = pw.start; i < pw.end; i++) states[i] = 'correct';
    tally.correct += pw.end - pw.start;
    p = pw.end;
    t = tw.end;
  }
  // The tail: everything typed since the last anchor, against however much of
  // the passage it best covers. Its end is where the caret goes.
  const tailTyped = typed.length - t;
  const window = Math.min(passage.length, p + tailTyped * 2 + 40);
  const cursor = alignStretch(passage, p, window, typed, t, typed.length, true, states, tally);

  return { states, correctChars: tally.correct, incorrectChars: tally.incorrect, cursor };
}

/**
 * Pairs of (passage word, typed word) that match exactly and are taken as
 * fixed points. A forward walk rather than a global LCS on purpose: a global
 * match against the whole passage treats the untyped tail as free, and will
 * happily pin a mistyped `the` to a *later* `the` and call every word between
 * them missing.
 */
function findAnchors(pTok: Token[], tTok: Token[], complete: number): Array<[number, number]> {
  const anchors: Array<[number, number]> = [];
  const pw = (i: number) => pTok[i]?.text;
  const tw = (j: number) => (j < complete ? tTok[j]!.text : undefined);
  /** Whether the `need` words after a resync point agree as well. */
  const confirmed = (pi: number, tj: number, need: number) => {
    for (let k = 0; k < need; k++) {
      const a = tw(tj + k);
      if (a === undefined) return false;
      if (a !== pw(pi + k)) return false;
    }
    return true;
  };

  let p = 0;
  for (let j = 0; j < complete && p < pTok.length; j++) {
    const word = tTok[j]!.text;
    if (word === pw(p)) {
      anchors.push([p, j]);
      p++;
      continue;
    }
    // The ordinary typo: this word is wrong but the next one lines up.
    if (tw(j + 1) !== undefined && tw(j + 1) === pw(p + 1)) {
      p++;
      continue;
    }
    // A skipped word or line: this word turns up further on in the passage.
    // One look ahead is trusted on its own only at the very end of the typing,
    // where nothing follows that could confirm it.
    let skip = -1;
    for (let k = 1; k <= RESYNC_LOOKAHEAD && p + k < pTok.length; k++) {
      if (pw(p + k) !== word) continue;
      const need = k <= 3 ? 1 : 2;
      const last = tw(j + 1) === undefined;
      if (confirmed(p + k + 1, j + 1, need) || (k === 1 && last)) {
        skip = k;
        break;
      }
    }
    // An extra or repeated word: the passage word comes a little later in the
    // typing.
    let extra = -1;
    for (let k = 1; k <= RESYNC_LOOKAHEAD && j + k < complete; k++) {
      if (tw(j + k) !== pw(p)) continue;
      if (confirmed(p + 1, j + k + 1, k <= 3 ? 1 : 2) || tw(j + k + 1) === undefined) {
        extra = k;
        break;
      }
    }
    if (skip !== -1 && (extra === -1 || skip <= extra)) {
      p += skip;
      anchors.push([p, j]);
      p++;
    } else if (extra !== -1) {
      // Leave `p` where it is; the extra words fall into the gap before the
      // anchor that the walk finds next.
      j += extra - 1;
    } else {
      p++;
    }
  }
  return anchors;
}

const MATCH = 0;
const SUB = 1;
const SWAP = 2;
const DROP = 3; // a passage character with nothing typed for it
const EXTRA = 4; // a typed character with no passage character

/**
 * Align `passage[p0, p1)` against `typed[t0, t1)` and mark the passage states.
 *
 * `open` aligns the typed stretch against any *prefix* of the passage stretch
 * — the tail, where the passage simply has not been reached yet — and returns
 * the passage index the typing ended at. Otherwise both sides are consumed.
 */
function alignStretch(
  passage: string,
  p0: number,
  p1: number,
  typed: string,
  t0: number,
  t1: number,
  open: boolean,
  states: CharState[],
  tally: { correct: number; incorrect: number },
): number {
  const n = p1 - p0;
  const m = t1 - t0;
  if (m === 0 && open) return p0;

  if ((n + 1) * (m + 1) > MAX_ALIGN_CELLS) {
    const len = open ? Math.min(n, m) : Math.max(n, m);
    for (let i = 0; i < len; i++) {
      const at = p0 + i;
      if (i >= n) {
        tally.incorrect++;
        continue;
      }
      const ok = i < m && passage[at] === typed[t0 + i];
      states[at] = ok ? 'correct' : 'incorrect';
      if (ok) tally.correct++;
      else tally.incorrect++;
    }
    return p0 + Math.min(n, len);
  }

  const w = m + 1;
  const d = new Int32Array((n + 1) * w);
  for (let i = 0; i <= n; i++) d[i * w] = i;
  for (let j = 0; j <= m; j++) d[j] = j;
  for (let i = 1; i <= n; i++) {
    const a = passage.charCodeAt(p0 + i - 1);
    for (let j = 1; j <= m; j++) {
      const b = typed.charCodeAt(t0 + j - 1);
      let best = d[(i - 1) * w + j - 1]! + (a === b ? 0 : 1);
      const del = d[(i - 1) * w + j]! + 1;
      if (del < best) best = del;
      const ins = d[i * w + j - 1]! + 1;
      if (ins < best) best = ins;
      if (
        i > 1 &&
        j > 1 &&
        a === typed.charCodeAt(t0 + j - 2) &&
        passage.charCodeAt(p0 + i - 2) === b
      ) {
        const swap = d[(i - 2) * w + j - 2]! + 1;
        if (swap < best) best = swap;
      }
      d[i * w + j] = best;
    }
  }

  // An open end stops wherever the typing is cheapest to explain; on a tie,
  // further — `th ` for `the ` has dropped the `e`, not turned it into a space.
  let end = n;
  if (open) {
    end = 0;
    for (let i = 1; i <= n; i++) if (d[i * w + m]! <= d[end * w + m]!) end = i;
  }

  let i = end;
  let j = m;
  while (i > 0 || j > 0) {
    const here = d[i * w + j]!;
    const a = i > 0 ? passage.charCodeAt(p0 + i - 1) : -1;
    const b = j > 0 ? typed.charCodeAt(t0 + j - 1) : -1;
    let op: number;
    if (i > 0 && j > 0 && a === b && here === d[(i - 1) * w + j - 1]) op = MATCH;
    else if (
      i > 1 &&
      j > 1 &&
      a === typed.charCodeAt(t0 + j - 2) &&
      passage.charCodeAt(p0 + i - 2) === b &&
      here === d[(i - 2) * w + j - 2]! + 1
    )
      op = SWAP;
    else if (i > 0 && j > 0 && here === d[(i - 1) * w + j - 1]! + 1) op = SUB;
    else if (i > 0 && here === d[(i - 1) * w + j]! + 1) op = DROP;
    else op = EXTRA;

    switch (op) {
      case MATCH:
        // Walking backwards, an extra character after this one may already
        // have marked it; that mark stands.
        if (states[p0 + i - 1] !== 'incorrect') states[p0 + i - 1] = 'correct';
        tally.correct++;
        i--;
        j--;
        break;
      case SWAP:
        states[p0 + i - 1] = 'incorrect';
        states[p0 + i - 2] = 'incorrect';
        tally.incorrect += 2;
        i -= 2;
        j -= 2;
        break;
      case SUB:
      case DROP:
        states[p0 + i - 1] = 'incorrect';
        tally.incorrect++;
        i--;
        if (op === SUB) j--;
        break;
      default: {
        // An extra character has no passage character of its own; the one it
        // follows carries the mark, so the slip is still visible where it was.
        const at = i > 0 ? p0 + i - 1 : p0;
        if (at < passage.length) states[at] = 'incorrect';
        tally.incorrect++;
        j--;
      }
    }
  }
  return p0 + end;
}

export function countBackspaces(keystrokes: Keystroke[]): number {
  return keystrokes.reduce((n, k) => (k.key === 'Backspace' ? n + 1 : n), 0);
}

export function countDeletes(keystrokes: Keystroke[]): number {
  return keystrokes.reduce((n, k) => (k.key === 'Delete' ? n + 1 : n), 0);
}

/**
 * Bucket keystrokes into per-minute windows for the WPM/accuracy timeline.
 *
 * One pass over the log rather than one filter per minute: the longitudinal
 * fatigue curve rebuilds this for every run in its window, so a per-minute
 * re-scan of a few thousand keystrokes multiplies out badly.
 */
export function buildTimeline(keystrokes: Keystroke[], elapsedMs: number): TimelinePoint[] {
  const minutes = Math.max(1, Math.ceil(elapsedMs / 60_000));
  const total = new Array<number>(minutes).fill(0);
  const correct = new Array<number>(minutes).fill(0);

  for (const stroke of keystrokes) {
    if (stroke.key === 'Backspace') continue;
    const bucket = Math.floor(stroke.t / 60_000);
    // A keystroke logged past the run's own length belongs to no window, the
    // same as under the previous per-window filter.
    if (bucket < 0 || bucket >= minutes) continue;
    total[bucket]!++;
    if (stroke.correct) correct[bucket]!++;
  }

  return total.map((count, bucket) => ({
    bucket,
    // Per this one-minute window, so the count is already a per-minute rate.
    wpm: round1(correct[bucket]! / CHARS_PER_WORD),
    accuracy: count === 0 ? 0 : round1((correct[bucket]! / count) * 100),
  }));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
