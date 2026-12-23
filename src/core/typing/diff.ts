import { diffArrays } from 'diff';
import { fuzzy } from 'fast-fuzzy';
import type { Mistake } from '../types';
import { ErrorCategory } from '../constants';
import { evaluate } from './typingEngine';

const WORD_RE = /\S+/g;
const PUNCT_RE = /[.,!?;:'"()\-—।]/g;
const SIMILARITY_THRESHOLD = 0.6;

function words(text: string): string[] {
  return text.match(WORD_RE) ?? [];
}

/**
 * One step of the marked-up script: a word that was right, or one that was not
 * and what it should have been. The review shows these in order, so the
 * typist reads their own passage back with each correction beside the slip.
 */
export type ReviewSegment =
  | { kind: 'ok'; text: string }
  | { kind: 'wrong'; typed: string; expected: string; category: ErrorCategory }
  | { kind: 'missing'; expected: string }
  | { kind: 'extra'; typed: string };

/**
 * The typing marked against the passage, word by word.
 *
 * `expected` should be the part of the passage that was reached — see
 * `attemptedSlice` — or every untyped word will read as a missing one.
 */
export function reviewSegments(expected: string, typed: string): ReviewSegment[] {
  const parts = diffArrays(words(expected), words(typed));
  const out: ReviewSegment[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (!part.added && !part.removed) {
      for (const w of part.value) out.push({ kind: 'ok', text: w });
      continue;
    }
    const next = parts[i + 1];
    if (part.removed && next?.added) {
      pairWords(part.value, next.value, out);
      i++; // consume the paired `added` block
    } else if (part.removed) {
      for (const w of part.value) out.push({ kind: 'missing', expected: w });
    } else {
      for (const w of part.value) out.push({ kind: 'extra', typed: w });
    }
  }
  return out;
}

// Align expected vs typed at the word level, then classify each divergence.
export function findMistakes(expected: string, typed: string): Mistake[] {
  const mistakes: Mistake[] = [];
  let index = 0;
  for (const s of reviewSegments(expected, typed)) {
    switch (s.kind) {
      case 'ok':
        index++;
        break;
      case 'wrong':
        mistakes.push({ category: s.category, expected: s.expected, typed: s.typed, index });
        // A spacing slip spans as many passage words as it ran together.
        index += words(s.expected).length;
        break;
      case 'missing':
        mistakes.push({ category: ErrorCategory.MissingWord, expected: s.expected, typed: '', index });
        index++;
        break;
      case 'extra':
        mistakes.push({ category: ErrorCategory.ExtraWord, expected: '', typed: s.typed, index });
        break;
    }
  }
  return mistakes;
}

/**
 * Pair up the words of one substitution block.
 *
 * Pairing them by position, as this once did, turns one missed space into two
 * wrong words (`thecat` for `the`, then nothing for `cat`), and one skipped
 * word into a wrong word at every position after it. Each of those is a
 * single slip, and is marked as one.
 */
function pairWords(exp: string[], got: string[], out: ReviewSegment[]): void {
  let i = 0;
  let j = 0;
  while (i < exp.length || j < got.length) {
    const e = exp[i];
    const g = got[j];
    if (e === undefined) {
      out.push({ kind: 'extra', typed: g! });
      j++;
      continue;
    }
    if (g === undefined) {
      out.push({ kind: 'missing', expected: e });
      i++;
      continue;
    }
    // Two words run together: a missing space.
    const e2 = exp[i + 1];
    if (e2 !== undefined && e + e2 === g) {
      out.push({ kind: 'wrong', typed: g, expected: `${e} ${e2}`, category: ErrorCategory.Spacing });
      i += 2;
      j++;
      continue;
    }
    // One word broken in two: a stray space.
    const g2 = got[j + 1];
    if (g2 !== undefined && g + g2 === e) {
      out.push({ kind: 'wrong', typed: `${g} ${g2}`, expected: e, category: ErrorCategory.Spacing });
      i++;
      j += 2;
      continue;
    }
    // A dropped or an added word, when the block's lengths say one side has
    // one to spare and the neighbour is the better match.
    const remE = exp.length - i;
    const remG = got.length - j;
    if (remE > remG && e2 !== undefined && similar(e2, g) && !similar(e, g)) {
      out.push({ kind: 'missing', expected: e });
      i++;
      continue;
    }
    if (remG > remE && g2 !== undefined && similar(e, g2) && !similar(e, g)) {
      out.push({ kind: 'extra', typed: g });
      j++;
      continue;
    }
    out.push({ kind: 'wrong', typed: g, expected: e, category: classify(e, g) });
    i++;
    j++;
  }
}

function similar(a: string, b: string): boolean {
  return fuzzy(a, b) >= SIMILARITY_THRESHOLD;
}

/** Exactly one pair of neighbouring characters swapped: `teh` for `the`. */
function isTransposition(expected: string, typed: string): boolean {
  if (expected.length !== typed.length || expected.length < 2) return false;
  let first = -1;
  for (let k = 0; k < expected.length; k++) {
    if (expected[k] === typed[k]) continue;
    if (first !== -1) return false;
    first = k;
    if (
      k + 1 >= expected.length ||
      expected[k] !== typed[k + 1] ||
      expected[k + 1] !== typed[k]
    ) {
      return false;
    }
    k++; // the swapped partner has been checked
  }
  return first !== -1;
}

function classify(expected: string, typed: string): ErrorCategory {
  if (expected.toLowerCase() === typed.toLowerCase()) return ErrorCategory.Capitalization;
  if (strip(expected) === strip(typed)) return ErrorCategory.Punctuation;
  if (isTransposition(expected, typed)) return ErrorCategory.Transposition;

  if (!similar(expected, typed)) return ErrorCategory.WrongWord;

  if (typed.length < expected.length) return ErrorCategory.MissingChar;
  if (typed.length > expected.length) return ErrorCategory.ExtraChar;
  return ErrorCategory.WrongChar;
}

function strip(word: string): string {
  return word.replace(PUNCT_RE, '');
}

export function countWords(text: string): number {
  return words(text).length;
}

/**
 * The slice of `expected` the typist actually reached.
 *
 * A timed test ends mid-passage, and comparing the whole passage against a
 * partial attempt turns every untyped word into a missing-word mistake — which
 * wipes out net WPM entirely. Scoring compares like with like: the words that
 * were attempted, and nothing beyond them.
 *
 * Where the typing reached comes from the alignment, not from counting typed
 * words: two words run together (or one skipped) would otherwise shift the
 * end of the slice by a word, and the last word typed would be marked against
 * the wrong one.
 */
export function attemptedSlice(expected: string, typed: string): string {
  if (countWords(typed) === 0) return '';
  const { cursor } = evaluate(expected, typed);
  let end = cursor;
  // Mid-word, the word being typed counts as attempted in full.
  if (end > 0 && !/\s/.test(expected[end - 1]!)) {
    while (end < expected.length && !/\s/.test(expected[end]!)) end++;
  }
  return expected.slice(0, end).trimEnd();
}
