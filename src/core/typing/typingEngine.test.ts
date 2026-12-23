import { describe, expect, test } from 'bun:test';
import { evaluate } from './typingEngine';
import { attemptedSlice, findMistakes, reviewSegments } from './diff';
import { ErrorCategory } from '../constants';

const PASSAGE = 'The quick brown fox jumps over the lazy dog near the river bank.';

/** Indices of the passage characters marked incorrect. */
function wrong(passage: string, typed: string): number[] {
  return evaluate(passage, typed)
    .states.map((s, i) => (s === 'incorrect' ? i : -1))
    .filter((i) => i >= 0);
}

describe('evaluate', () => {
  test('a clean run is all correct', () => {
    const e = evaluate(PASSAGE, 'The quick brown ');
    expect(e.incorrectChars).toBe(0);
    expect(e.correctChars).toBe(16);
    expect(e.cursor).toBe(16);
  });

  test('a dropped letter marks one character, not the rest of the passage', () => {
    // "quick" typed as "quck"
    const e = evaluate(PASSAGE, 'The quck brown fox jumps over the lazy dog');
    expect(e.incorrectChars).toBe(1);
    expect(wrong(PASSAGE, 'The quck brown fox jumps over the lazy dog')).toEqual([6]);
    expect(e.cursor).toBe('The quick brown fox jumps over the lazy dog'.length);
  });

  test('an extra letter costs one mark', () => {
    const e = evaluate(PASSAGE, 'The quicck brown fox jumps over');
    expect(e.incorrectChars).toBe(1);
    expect(e.correctChars).toBe('The quick brown fox jumps over'.length);
  });

  test('a transposition marks the swapped pair only', () => {
    const typed = 'The quick borwn fox jumps';
    expect(wrong(PASSAGE, typed)).toEqual([11, 12]);
    expect(evaluate(PASSAGE, typed).incorrectChars).toBe(2);
  });

  test('a missing space marks the space only', () => {
    const typed = 'The quickbrown fox jumps';
    expect(wrong(PASSAGE, typed)).toEqual([9]);
  });

  test('a skipped word marks that word, and the rest stays aligned', () => {
    const typed = 'The quick fox jumps over the lazy dog';
    const bad = wrong(PASSAGE, typed);
    // " brown" (and nothing after it)
    expect(bad).toEqual([9, 10, 11, 12, 13, 14]);
    expect(evaluate(PASSAGE, typed).cursor).toBe('The quick brown fox jumps over the lazy dog'.length);
  });

  test('a word in progress is not a mistake', () => {
    const e = evaluate(PASSAGE, 'The qui');
    expect(e.incorrectChars).toBe(0);
    expect(e.cursor).toBe(7);
  });

  test('a mistyped word does not jump to a later copy of itself', () => {
    // "over" typed as "lazy": the passage has a "lazy" two words later.
    const typed = 'The quick brown fox jumps lazy ';
    const e = evaluate(PASSAGE, typed);
    expect(e.cursor).toBe('The quick brown fox jumps over '.length);
  });

  test('accuracy stays sane after an early slip', () => {
    const typed = 'Te quick brown fox jumps over the lazy dog near the river bank.';
    const e = evaluate(PASSAGE, typed);
    expect(e.correctChars / (e.correctChars + e.incorrectChars)).toBeGreaterThan(0.98);
  });

  test('works on Devanagari', () => {
    const hi = 'भारत एक विशाल देश है';
    const e = evaluate(hi, 'भारत एक विशल देश है');
    expect(e.incorrectChars).toBe(1);
  });
});

describe('mistakes', () => {
  const mistakesFor = (typed: string) => findMistakes(attemptedSlice(PASSAGE, typed), typed);

  test('one missing space is one spacing mistake', () => {
    const m = mistakesFor('The quickbrown fox jumps');
    expect(m).toHaveLength(1);
    expect(m[0]!.category).toBe(ErrorCategory.Spacing);
    expect(m[0]!.expected).toBe('quick brown');
  });

  test('a stray space is one spacing mistake', () => {
    const m = mistakesFor('The qui ck brown fox');
    expect(m).toHaveLength(1);
    expect(m[0]!.category).toBe(ErrorCategory.Spacing);
  });

  test('a swap is classified as a transposition', () => {
    const m = mistakesFor('The quick borwn fox');
    expect(m).toHaveLength(1);
    expect(m[0]!.category).toBe(ErrorCategory.Transposition);
  });

  test('a skipped word is one missing word', () => {
    const m = mistakesFor('The quick fox jumps over');
    expect(m).toHaveLength(1);
    expect(m[0]!.category).toBe(ErrorCategory.MissingWord);
    expect(m[0]!.expected).toBe('brown');
  });

  test('a missing full stop is punctuation', () => {
    const m = mistakesFor('The quick brown fox jumps over the lazy dog near the river bank');
    expect(m).toHaveLength(1);
    expect(m[0]!.category).toBe(ErrorCategory.Punctuation);
  });

  test('the review reads the whole run back with corrections inline', () => {
    const typed = 'The quikc brown fox';
    const segs = reviewSegments(attemptedSlice(PASSAGE, typed), typed);
    expect(segs).toEqual([
      { kind: 'ok', text: 'The' },
      { kind: 'wrong', typed: 'quikc', expected: 'quick', category: ErrorCategory.Transposition },
      { kind: 'ok', text: 'brown' },
      { kind: 'ok', text: 'fox' },
    ]);
  });
});
