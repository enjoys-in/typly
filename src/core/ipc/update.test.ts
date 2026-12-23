import { describe, expect, test } from 'bun:test';
import {
  UPDATE_GRACE_MS,
  compareVersions,
  isPendingUpdate,
  isTypingRoute,
  recordAtLaunch,
  recordDownload,
  releaseNotesText,
  updateIsForced,
} from './update';

const DAY = 24 * 60 * 60 * 1000;

describe('update deadline', () => {
  test('the grace period is three days', () => {
    expect(UPDATE_GRACE_MS).toBe(3 * DAY);
  });

  test('an update can be postponed until the deadline, and not after', () => {
    const update = { version: '1.0.0', notes: null, downloadedAt: 0, deadline: UPDATE_GRACE_MS };
    expect(updateIsForced(update, 2 * DAY)).toBe(false);
    expect(updateIsForced(update, 3 * DAY)).toBe(true);
  });

  test('the clock starts at the first download', () => {
    expect(recordDownload(null, '1.0.0', 1000)).toEqual({ version: '1.0.0', since: 1000 });
  });

  // Otherwise a run of point releases would keep pushing the deadline back.
  test('a newer release replacing a waiting one keeps the original clock', () => {
    const first = recordDownload(null, '1.0.0', 1000);
    expect(recordDownload(first, '1.0.1', 5 * DAY)).toEqual({ version: '1.0.1', since: 1000 });
  });

  test('an installed update is no longer pending at launch', () => {
    const record = { version: '1.0.0', since: 1000 };
    expect(recordAtLaunch(record, '1.0.0')).toBeNull();
    expect(recordAtLaunch(record, '1.2.0')).toBeNull();
    expect(recordAtLaunch(record, '0.9.0')).toEqual(record);
    expect(recordAtLaunch(null, '0.9.0')).toBeNull();
  });
});

describe('versions', () => {
  test('compare by numeric parts, not as strings', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBe(1);
    expect(compareVersions('v0.9.0', '0.9.0')).toBe(0);
    expect(compareVersions('0.9', '0.9.1')).toBe(-1);
  });
});

describe('release notes', () => {
  test('HTML from GitHub is flattened to text', () => {
    const html = '<h2>Fixes</h2><ul><li>Faster &amp; lighter</li><li>Hindi &lt;fix&gt;</li></ul>';
    expect(releaseNotesText(html)).toBe('Fixes\n• Faster & lighter\n• Hindi <fix>');
  });

  test('a multi-release jump joins every note', () => {
    expect(releaseNotesText([{ version: '1', note: 'One' }, { version: '2', note: 'Two' }])).toBe(
      'One\nTwo',
    );
  });

  test('nothing to show is null, and long notes are cut', () => {
    expect(releaseNotesText(null)).toBeNull();
    expect(releaseNotesText('<p> </p>')).toBeNull();
    expect(releaseNotesText('x'.repeat(2000))!.length).toBeLessThan(700);
  });
});

describe('guards', () => {
  test('a pending update arriving over IPC is validated', () => {
    expect(isPendingUpdate({ version: '1', notes: null, downloadedAt: 1, deadline: 2 })).toBe(true);
    expect(isPendingUpdate({ version: 1, notes: null, downloadedAt: 1, deadline: 2 })).toBe(false);
    expect(isPendingUpdate(null)).toBe(false);
  });

  test('typing screens are recognised, others are not', () => {
    expect(isTypingRoute('/app/exam')).toBe(true);
    expect(isTypingRoute('/app/lessons')).toBe(true);
    expect(isTypingRoute('/app/result')).toBe(false);
    expect(isTypingRoute('/app')).toBe(false);
  });
});
