/**
 * Desktop auto-update, as both sides of the IPC bridge see it.
 *
 * The main process downloads a release in the background and keeps the clock
 * on it; the renderer only has to say "a new version is ready" and, once the
 * grace period is over, stop accepting "later" for an answer. The shape and
 * the rules live here so the two cannot drift apart — and so they can be
 * tested without Electron.
 */

/**
 * How long a downloaded update may be put off.
 *
 * Long enough that nobody is ever made to restart in the middle of a practice
 * week they had planned, short enough that a fix which matters (a scoring bug,
 * a broken import) actually reaches the people practising with it.
 */
export const UPDATE_GRACE_MS = 3 * 24 * 60 * 60 * 1000;

/** A release that has been downloaded and is waiting for a restart. */
export interface PendingUpdate {
  /** The version that will be installed, e.g. "0.10.0". */
  version: string;
  /** The release notes as plain text, trimmed for a small panel. */
  notes: string | null;
  /** Epoch ms: when an update first became ready on this machine. */
  downloadedAt: number;
  /** Epoch ms: from here on the update can no longer be postponed. */
  deadline: number;
}

/** What a manual "check for updates" found. */
export type UpdateCheck =
  /** Not a build that can update itself (dev, portable, macOS, non-AppImage Linux, web). */
  | 'unsupported'
  /** Already on the newest release. */
  | 'current'
  /** A newer release was found and is downloading in the background. */
  | 'downloading'
  /** A newer release is downloaded and waiting for a restart. */
  | 'ready'
  /** Offline, rate-limited, or GitHub said no. Never surfaced as an error dialog. */
  | 'error';

/**
 * What the main process keeps on disk between launches. Only the version and
 * the first-ready time are needed: the deadline is derived from the latter, so
 * changing the grace period later never leaves a stale deadline behind.
 */
export interface UpdateRecord {
  version: string;
  since: number;
}

export function isPendingUpdate(value: unknown): value is PendingUpdate {
  if (typeof value !== 'object' || value === null) return false;
  const u = value as Partial<PendingUpdate>;
  return (
    typeof u.version === 'string' &&
    (u.notes === null || typeof u.notes === 'string') &&
    Number.isFinite(u.downloadedAt) &&
    Number.isFinite(u.deadline)
  );
}

export function isUpdateRecord(value: unknown): value is UpdateRecord {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Partial<UpdateRecord>;
  return typeof r.version === 'string' && Number.isFinite(r.since);
}

/** Past the grace period: the notice may only offer "restart now". */
export function updateIsForced(update: PendingUpdate, now: number): boolean {
  return now >= update.deadline;
}

/**
 * Compares two release versions by their numeric parts. Pre-release suffixes
 * are ignored — Typly does not ship them, and the only question asked of this
 * is "is the pending one actually newer than what is running".
 */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) =>
    v
      .replace(/^v/i, '')
      .split(/[-+]/)[0]!
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parts(a);
  const pb = parts(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

/**
 * The record after a download finishes.
 *
 * The clock starts at the *first* download and is not reset when a newer
 * release replaces one that was still waiting. Otherwise a run of quick
 * point-releases would postpone the deadline indefinitely, and "at most three
 * days behind" would quietly stop being true.
 */
export function recordDownload(
  previous: UpdateRecord | null,
  version: string,
  now: number,
): UpdateRecord {
  return { version, since: previous ? Math.min(previous.since, now) : now };
}

/**
 * The record as it stands at launch: anything at or below the running version
 * has been installed (by the updater, or by hand from the website), so it is
 * no longer pending and its clock is dropped.
 */
export function recordAtLaunch(
  stored: UpdateRecord | null,
  running: string,
): UpdateRecord | null {
  if (!stored) return null;
  return compareVersions(stored.version, running) > 0 ? stored : null;
}

/** Longest stretch of release notes the notice will show. */
const NOTES_LIMIT = 600;

/**
 * GitHub hands electron-updater the release body rendered to HTML (or, for a
 * multi-release jump, a list of them). The renderer never gets HTML from the
 * network to inject: it is flattened to text here, entities and all, and cut
 * to a length that fits a corner card.
 */
export function releaseNotesText(
  notes: string | readonly { version?: string; note?: string | null }[] | null | undefined,
): string | null {
  if (!notes) return null;
  const raw =
    typeof notes === 'string'
      ? notes
      : notes
          .map((entry) => entry.note ?? '')
          .filter(Boolean)
          .join('\n');
  const text = raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*\/\s*(p|li|h[1-6]|div)\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) return null;
  return text.length > NOTES_LIMIT ? `${text.slice(0, NOTES_LIMIT).trimEnd()}…` : text;
}

/**
 * Screens where someone is (or is about to be) typing against a clock. The
 * update notice keeps out of the way on all of them, and the forced prompt
 * waits until the user has left — a restart must never cost an attempt.
 */
export const TYPING_ROUTES: readonly string[] = [
  '/app/exam',
  '/app/practice',
  '/app/lessons',
  '/app/trainer',
  '/app/dictation',
];

export function isTypingRoute(pathname: string): boolean {
  return TYPING_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}
