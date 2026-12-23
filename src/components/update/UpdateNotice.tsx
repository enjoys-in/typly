import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, RefreshCw } from 'lucide-react';
import { usePlatform } from '@/platform/PlatformContext';
import { useChromeStore } from '@/store/chromeStore';
import { useUpdateStore } from '@/store/updateStore';
import { useDateFormat } from '@/hooks/useDateFormat';
import { isTypingRoute, updateIsForced } from '@/core/ipc/update';
import { Button } from '@/ui/Button';
import { Modal } from '@/ui/Modal';
import { useT } from '@/i18n';

const TITLE_ID = 'update-required-title';
/** How long "Later" keeps the notice away. Never past the deadline. */
const SNOOZE_MS = 4 * 60 * 60 * 1000;
/** Re-evaluate the deadline and the snooze while the app stays open. */
const TICK_MS = 60_000;
/**
 * If the app is still here this long after "restart", the install did not
 * start (the updater logs why) — give the button back rather than leave it
 * spinning forever.
 */
const RESTART_GIVE_UP_MS = 20_000;

const noop = () => {};

/**
 * "A new version is ready" — a card in the corner, then a requirement.
 *
 * The main process downloads updates on its own; this only decides how to ask.
 * For the first three days the answer can be "later". After that the card
 * becomes a dialog with a single way out, because the point of the deadline is
 * that nobody practises for weeks on a build with a known scoring bug.
 *
 * Neither form ever appears over a typing screen or exam-day mode. The forced
 * dialog simply waits until the user leaves the test, however long that takes:
 * a lost attempt is a far worse outcome than an update arriving an hour late.
 */
export function UpdateNotice() {
  const t = useT();
  const d = useDateFormat();
  const platform = usePlatform();
  const { pathname } = useLocation();
  const bare = useChromeStore((s) => s.bare);
  const pending = useUpdateStore((s) => s.pending);
  const setPending = useUpdateStore((s) => s.setPending);
  const snoozedUntil = useUpdateStore((s) => s.snoozedUntil);
  const snooze = useUpdateStore((s) => s.snooze);
  const [now, setNow] = useState(() => Date.now());
  const [restarting, setRestarting] = useState(false);

  // One that finished before this window existed is asked for; one that
  // finishes later is pushed. Inert on the web.
  useEffect(() => {
    let live = true;
    void platform.shell.pendingUpdate().then((update) => {
      if (live && update) setPending(update);
    });
    const off = platform.shell.onUpdateReady(setPending);
    return () => {
      live = false;
      off();
    };
  }, [platform, setPending]);

  useEffect(() => {
    if (!pending) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [pending]);

  useEffect(() => {
    if (!restarting) return;
    const id = setTimeout(() => setRestarting(false), RESTART_GIVE_UP_MS);
    return () => clearTimeout(id);
  }, [restarting]);

  if (!pending || bare || isTypingRoute(pathname)) return null;

  function restart() {
    setRestarting(true);
    platform.shell.installUpdate();
  }

  if (updateIsForced(pending, now)) {
    return (
      // No onClose: Escape and the backdrop are deliberately dead here.
      <Modal onClose={noop} labelledBy={TITLE_ID}>
        <div className="flex items-center gap-3">
          <span className="brand-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-white">
            <Download size={22} />
          </span>
          <h2 id={TITLE_ID} className="text-lg font-bold">
            {t('update.forcedTitle')}
          </h2>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-fg-muted">
          {t('update.forcedBody', { version: pending.version })}
        </p>
        <Notes notes={pending.notes} label={t('update.notes')} />
        <div className="mt-6 flex justify-end">
          <Button onClick={restart} disabled={restarting}>
            <RefreshCw size={14} className={restarting ? 'animate-spin' : undefined} />
            {restarting ? t('update.restarting') : t('update.restartNow')}
          </Button>
        </div>
      </Modal>
    );
  }

  if (now < snoozedUntil) return null;

  return (
    <div
      role="status"
      className="panel-lit fixed right-4 bottom-4 z-40 w-[22rem] max-w-[calc(100vw-2rem)] rounded-panel border border-accent-border bg-surface p-4 shadow-e3"
    >
      <div className="flex items-start gap-3">
        <Download size={18} className="mt-0.5 shrink-0 text-accent-soft-fg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">
            {t('update.readyTitle', { version: pending.version })}
          </p>
          <p className="mt-0.5 text-xs text-fg-muted">{t('update.readyBody')}</p>
          <p className="mt-1 text-xs text-fg-subtle">
            {t('update.deadline', { date: d.dateTime(pending.deadline) })}
          </p>
          <Notes notes={pending.notes} label={t('update.notes')} />
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={restarting}
          onClick={() => snooze(Math.min(Date.now() + SNOOZE_MS, pending.deadline))}
        >
          {t('update.later')}
        </Button>
        <Button size="sm" onClick={restart} disabled={restarting}>
          <RefreshCw size={13} className={restarting ? 'animate-spin' : undefined} />
          {restarting ? t('update.restarting') : t('update.restart')}
        </Button>
      </div>
    </div>
  );
}

/** The release notes, folded away — most people only want the button. */
function Notes({ notes, label }: { notes: string | null; label: string }) {
  if (!notes) return null;
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer font-medium text-fg-muted hover:text-fg">{label}</summary>
      <p className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-line text-fg-muted">{notes}</p>
    </details>
  );
}
