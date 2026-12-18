/**
 * When update notes are shown:
 * - Before updating: the 「发现新版本」 dialog opens once per version; the banner can be closed per
 *   version (it comes back when the download finishes); the 「关于」 page always shows the notes.
 * - After updating: the first launch of a newer version shows what changed since the version that
 *   ran before, once. The running version is recorded as soon as the notes are shown, so closing the
 *   dialog is not needed. It lives in the desktop prefs file (main process), with a copy in
 *   localStorage, where releases up to 1.0.3 kept it.
 */

import {
  BUNDLED_RELEASE_NOTES,
  compareVersions,
  normalizeNotes,
  notesSince,
  type ReleaseNote,
} from './releaseNotes';

const PREFIX = 'kms:update';

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function read(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    storage()?.setItem(key, value);
  } catch {
    // Storage full or blocked: worst case the prompt shows again.
  }
}

/* --- Before updating --- */

export function hasSeenUpdateAnnouncement(version: string | null | undefined): boolean {
  if (!version) return true;
  return read(`${PREFIX}:announcement-seen:${version}`) === '1';
}

export function markUpdateAnnouncementSeen(version: string | null | undefined): void {
  if (version) write(`${PREFIX}:announcement-seen:${version}`, '1');
}

/** The banner is closed per version and per stage: 「发现新版本」 and 「已下载」 are separate. */
type BannerStage = 'available' | 'downloaded';

function bannerStage(status: string | null | undefined): BannerStage | null {
  if (status === 'available') return 'available';
  if (status === 'downloaded') return 'downloaded';
  return null;
}

export function isUpdateBannerDismissed(version: string | null | undefined, status: string | null | undefined): boolean {
  const stage = bannerStage(status);
  if (!version || !stage) return false;
  return read(`${PREFIX}:banner-dismissed:${version}:${stage}`) === '1';
}

export function dismissUpdateBanner(version: string | null | undefined, status: string | null | undefined): void {
  const stage = bannerStage(status);
  if (version && stage) write(`${PREFIX}:banner-dismissed:${version}:${stage}`, '1');
}

/** Notes seen in an update check, kept in case this version's bundled notes are missing. */
export function cacheReleaseNotes(version: string | null | undefined, notes: string | null | undefined): void {
  if (version && notes?.trim()) write(`${PREFIX}:release-notes:${version}`, notes.trim());
}

export function getCachedReleaseNotes(version: string | null | undefined): string | null {
  return version ? read(`${PREFIX}:release-notes:${version}`) : null;
}

/* --- After updating --- */

const LAST_RUN_KEY = `${PREFIX}:last-launched-version`;

/**
 * The localStorage copy of the last run version (the only record in releases up to 1.0.3). Used
 * when the desktop prefs have none. It is kept up to date: a stale old version here used to make
 * every launch look like the first one after an update.
 */
export function getLocalLastRunVersion(): string | null {
  return read(LAST_RUN_KEY);
}

export type WhatsNewDecision =
  /** Nothing to show. `record`: save the current version as the last run one now. */
  | { show: false; record: boolean }
  /** Show `notes` (newest first; may be empty) and record the version once it is closed. */
  | { show: true; previous: string; notes: ReleaseNote[] };

/**
 * Decide whether this launch shows 「本次更新内容」.
 * - No previous version (fresh install): record silently.
 * - Same version: nothing to do.
 * - Older version than before (downgrade): record silently.
 * - Newer version: show every version's notes since the previous one, so skipped versions are
 *   not missed. Falls back to notes cached from the update check when none are bundled.
 */
export function decideWhatsNew(
  current: string,
  lastRun: string | null | undefined,
  options: { notes?: ReleaseNote[]; cachedNotes?: string | null } = {},
): WhatsNewDecision {
  if (!lastRun) return { show: false, record: true };
  const diff = compareVersions(current, lastRun);
  if (diff === 0) return { show: false, record: false };
  if (diff < 0) return { show: false, record: true };
  const notes = notesSince(lastRun, current, options.notes ?? BUNDLED_RELEASE_NOTES);
  if (!notes.length) {
    const cached = normalizeNotes(options.cachedNotes);
    if (cached) notes.push({ version: current, markdown: cached });
  }
  return { show: true, previous: lastRun, notes };
}

export interface WhatsNew {
  version: string;
  previous: string;
  notes: ReleaseNote[];
}

/** The parts of the desktop bridge the launch check uses. */
export interface WhatsNewBridge {
  getAppVersion(): Promise<string>;
  getDesktopPrefs(): Promise<{ lastRunVersion?: string | null }>;
  setDesktopPrefs(update: { lastRunVersion: string }): Promise<unknown>;
}

/**
 * At launch: what to show in 「已更新到」, or null. The running version is recorded right away
 * (desktop prefs and localStorage), so the notes appear on the first launch after an update only,
 * even if the app is quit with the dialog still open.
 */
export async function checkWhatsNewOnLaunch(bridge: WhatsNewBridge): Promise<WhatsNew | null> {
  const version = await bridge.getAppVersion();
  if (!version) return null;
  const prefs = await bridge.getDesktopPrefs();
  const decision = decideWhatsNew(version, prefs.lastRunVersion ?? getLocalLastRunVersion(), {
    cachedNotes: getCachedReleaseNotes(version),
  });
  if (decision.show || decision.record) {
    write(LAST_RUN_KEY, version);
    try {
      await bridge.setDesktopPrefs({ lastRunVersion: version });
    } catch {
      // The localStorage copy still stops the notes from showing again.
    }
  }
  return decision.show ? { version, previous: decision.previous, notes: decision.notes } : null;
}
