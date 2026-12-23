import { app, ipcMain, Notification, type BrowserWindow } from 'electron';
import { autoUpdater, type UpdateInfo } from 'electron-updater';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { portableRoot } from './portable';
import { shellStatus } from './state';
import { IpcChannel } from '../../src/core/ipc/channels';
import {
  UPDATE_GRACE_MS,
  isUpdateRecord,
  recordAtLaunch,
  recordDownload,
  releaseNotesText,
  type PendingUpdate,
  type UpdateCheck,
  type UpdateRecord,
} from '../../src/core/ipc/update';

/**
 * Updates from GitHub Releases, downloaded quietly and installed on restart.
 *
 * electron-updater reads `latest.yml` (Windows) / `latest-linux.yml` from the
 * newest *published* release of enjoys-in/typly — the CI workflow attaches
 * those files to a draft, so nothing reaches users until the maintainer
 * publishes it by hand. The download happens in the background; the renderer
 * is told once it is on disk, and it is the renderer that asks the user.
 *
 * The one hard rule is a ceiling on how long an update can wait: three days
 * after one first became ready, "later" stops being offered (see
 * UPDATE_GRACE_MS). The record of when that clock started is kept on disk, so
 * quitting and relaunching does not reset it.
 */

/** First check after launch — late enough not to compete with startup. */
const FIRST_CHECK_MS = 30_000;
/**
 * Then every few hours. Typly lives in the tray for days at a time, so a check
 * at launch alone could leave someone a week behind without ever relaunching.
 */
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;
const RECORD_FILE = 'update-state.json';

interface UpdaterDeps {
  /** The main window, if there is one, to tell about a ready update. */
  window: () => BrowserWindow | null;
  /** Bring the app forward (from the "update ready" notification). */
  show: () => void;
  /**
   * Called just before the app quits to install. The window's close handler
   * hides to the tray unless it knows a real quit is under way.
   */
  beforeInstall: () => void;
}

/**
 * Whether this build can replace itself, and if not, why not (for the log).
 *
 *  - Development: there is nothing installed to replace, and `app-update.yml`
 *    only exists inside a packaged build.
 *  - Windows portable: electron-updater would download the NSIS installer and
 *    run it, quietly turning a USB-stick copy into an install on a machine the
 *    user may not own. Portable copies are updated by downloading a new one.
 *  - macOS: Squirrel.Mac needs a signed `.zip` target, and Typly ships a dmg
 *    only. Adding a zip to the `mac.target` list (and its `latest-mac.yml` to
 *    the release) is all it would take — until then, Macs are skipped rather
 *    than left to fail on every check.
 *  - Linux: only an AppImage can rewrite itself without root. deb and tar.gz
 *    installs are updated through the package manager or by hand.
 */
function unsupportedReason(): string | null {
  if (!app.isPackaged) return 'not packaged';
  if (process.platform === 'win32') {
    // Set by electron-builder's portable launcher; portableRoot() covers a
    // copy started with --portable or carrying a typly-data folder.
    if (process.env.PORTABLE_EXECUTABLE_FILE || portableRoot()) return 'portable build';
    return null;
  }
  if (process.platform === 'darwin') return 'macOS ships a dmg only (no zip target)';
  if (process.platform === 'linux') return process.env.APPIMAGE ? null : 'not an AppImage';
  return `unsupported platform ${process.platform}`;
}

function recordPath(): string {
  return path.join(app.getPath('userData'), RECORD_FILE);
}

function readRecord(): UpdateRecord | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(recordPath(), 'utf8'));
    return isUpdateRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeRecord(record: UpdateRecord | null): void {
  try {
    mkdirSync(path.dirname(recordPath()), { recursive: true });
    writeFileSync(recordPath(), JSON.stringify(record ?? {}), 'utf8');
  } catch (err) {
    console.warn('[typly] could not save update state:', err);
  }
}

export function registerUpdater(deps: UpdaterDeps): void {
  const reason = unsupportedReason();
  let pending: PendingUpdate | null = null;
  let downloading = false;
  let notified: string | null = null;

  // The renderer asks unconditionally, so the handlers exist even where the
  // updater does not run; they simply have nothing to report.
  ipcMain.handle(IpcChannel.UpdatePending, () => pending);
  ipcMain.handle(IpcChannel.UpdateCheck, () => check());
  ipcMain.on(IpcChannel.UpdateInstall, () => {
    if (!pending) return;
    deps.beforeInstall();
    // Silent on Windows (the NSIS installer reuses the existing install
    // directory) and relaunched afterwards, so "restart" means exactly that.
    autoUpdater.quitAndInstall(true, true);
  });

  if (reason) {
    if (app.isPackaged) console.log(`[typly] auto-update off: ${reason}`);
    return;
  }

  // An update that was installed since the last run is no longer pending.
  let record = recordAtLaunch(readRecord(), app.getVersion());
  writeRecord(record);

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  // Quiet: the default logger prints every step of every check. Failures still
  // reach the console, through the error handler below.
  autoUpdater.logger = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };

  autoUpdater.on('update-available', () => {
    downloading = true;
  });
  autoUpdater.on('update-not-available', () => {
    downloading = false;
    // Nothing newer is published (a release that was downloaded and then
    // withdrawn, say), so nobody is behind — and the next real release must
    // not inherit a clock that started on one that no longer exists.
    if (record) {
      record = null;
      pending = null;
      writeRecord(null);
    }
  });
  // An offline machine, a rate-limited API or an unpublished release are all
  // normal — logged, never shown. An EventEmitter with no 'error' listener
  // would throw instead.
  autoUpdater.on('error', (err) => {
    downloading = false;
    console.warn('[typly] update check failed:', err?.message ?? err);
  });
  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    downloading = false;
    record = recordDownload(record, info.version, Date.now());
    writeRecord(record);
    pending = {
      version: info.version,
      notes: releaseNotesText(info.releaseNotes),
      downloadedAt: record.since,
      deadline: record.since + UPDATE_GRACE_MS,
    };
    const win = deps.window();
    if (win && !win.isDestroyed()) win.webContents.send(IpcChannel.UpdateReady, pending);
    notify(pending, win);
  });

  /**
   * Typly spends most of its life hidden in the tray, where the in-app notice
   * cannot be seen — so a hidden app says it once, natively. Never under do
   * not disturb, and once per version.
   */
  function notify(update: PendingUpdate, win: BrowserWindow | null): void {
    if (notified === update.version) return;
    if (win && !win.isDestroyed() && win.isVisible()) return;
    if (shellStatus().dnd || !Notification.isSupported()) return;
    notified = update.version;
    const n = new Notification({
      title: `Typly ${update.version} is ready`,
      body: 'Open Typly and restart to finish updating.',
    });
    n.on('click', deps.show);
    n.show();
  }

  async function check(): Promise<UpdateCheck> {
    if (reason) return 'unsupported';
    if (downloading) return 'downloading';
    try {
      const result = await autoUpdater.checkForUpdates();
      if (!result) return 'unsupported';
      if (!result.isUpdateAvailable) return pending ? 'ready' : 'current';
      // The same version already on disk is reported again as available; the
      // updater re-verifies the cached file rather than fetching it twice.
      return pending?.version === result.updateInfo.version ? 'ready' : 'downloading';
    } catch {
      // Already logged by the error handler.
      return 'error';
    }
  }

  const tick = () => {
    if (!downloading) void check();
  };
  setTimeout(tick, FIRST_CHECK_MS);
  setInterval(tick, CHECK_EVERY_MS);
}
