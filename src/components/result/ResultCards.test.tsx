import { describe, expect, test } from 'bun:test';
import type { Keystroke } from '@/core/types';
import { mount } from '@/test/render';
import { TypedReview } from './TypedReview';
import { RhythmCard } from './RhythmCard';

describe('TypedReview', () => {
  test('reads the run back with each correction beside its slip', async () => {
    const view = await mount(
      <TypedReview passage="The quick brown fox jumps over" typed="The quikc brown fx jumps" />,
    );
    const dels = [...view.container.querySelectorAll('del')].map((d) => d.textContent);
    const ins = [...view.container.querySelectorAll('ins')].map((d) => d.textContent);
    // The legend carries one of each; the rest are the run's own slips.
    expect(dels.slice(1)).toEqual(['quikc', 'fx']);
    expect(ins.slice(1)).toEqual(['quick', 'fox']);
    expect(view.text()).toContain('jumps');
    await view.unmount();
  });
});

describe('RhythmCard', () => {
  test('draws the curve with its peak and slowest point', async () => {
    const keys: Keystroke[] = [];
    // Fast first minute, slow second.
    for (let t = 0; t < 60_000; t += 200) keys.push({ t, key: 'a', expected: 'a', correct: true, index: keys.length });
    for (let t = 60_000; t < 120_000; t += 400) keys.push({ t, key: 'a', expected: 'a', correct: true, index: keys.length });
    const view = await mount(<RhythmCard keystrokes={keys} elapsedMs={120_000} />);
    expect(view.container.querySelector('svg path')).not.toBeNull();
    expect(view.text()).toContain('Peak');
    expect(view.text()).toContain('Slowest');
    await view.unmount();
  });
});
