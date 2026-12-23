import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { usePlatform } from '@/platform/PlatformContext';
import { useUpdateStore } from '@/store/updateStore';
import type { UpdateCheck } from '@/core/ipc/update';
import type { TKey } from '@/i18n/en';
import { useT } from '@/i18n';

const OUTCOME: Record<UpdateCheck, TKey> = {
  unsupported: 'update.unsupported',
  current: 'update.current',
  downloading: 'update.downloading',
  ready: 'update.readyShort',
  error: 'update.error',
};

/**
 * "Check for updates", for the About panel. The app checks by itself every few
 * hours; this is for the person who has just heard a release is out. A
 * snoozed "ready" notice is brought back, since asking is a change of mind.
 */
export function CheckForUpdates() {
  const t = useT();
  const platform = usePlatform();
  const setPending = useUpdateStore((s) => s.setPending);
  const unsnooze = useUpdateStore((s) => s.unsnooze);
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<UpdateCheck | null>(null);

  async function check() {
    setChecking(true);
    setOutcome(null);
    const result = await platform.shell.checkForUpdate();
    if (result === 'ready') {
      const update = await platform.shell.pendingUpdate();
      if (update) setPending(update);
      unsnooze();
    }
    setOutcome(result);
    setChecking(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => void check()}
        disabled={checking}
        className="inline-flex cursor-pointer items-center gap-2 rounded-control border border-line px-3 py-1.5 text-sm font-medium text-fg-muted transition-colors hover:border-accent-border hover:bg-accent-soft hover:text-accent-soft-fg disabled:cursor-wait disabled:opacity-60"
      >
        <RefreshCw size={14} className={`shrink-0 ${checking ? 'animate-spin' : ''}`} />
        {checking ? t('update.checking') : t('update.check')}
      </button>
      {outcome && (
        <span role="status" className="text-xs text-fg-muted">
          {t(OUTCOME[outcome])}
        </span>
      )}
    </div>
  );
}
