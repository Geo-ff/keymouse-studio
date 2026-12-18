import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cacheReleaseNotes,
  checkWhatsNewOnLaunch,
  decideWhatsNew,
  dismissUpdateBanner,
  getCachedReleaseNotes,
  getLocalLastRunVersion,
  hasSeenUpdateAnnouncement,
  isUpdateBannerDismissed,
  markUpdateAnnouncementSeen,
} from './updateAnnouncement';
import type { ReleaseNote } from './releaseNotes';

function installMemoryStorage() {
  const map = new Map<string, string>();
  const mock: Storage = {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mock,
    configurable: true,
    writable: true,
  });
}

const NOTES: ReleaseNote[] = [
  { version: '1.2.0', markdown: '- 1.2.0 notes' },
  { version: '1.1.0', markdown: '- 1.1.0 notes' },
  { version: '1.0.3', markdown: '- 1.0.3 notes' },
];

describe('before updating', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('tracks the announcement dialog per version', () => {
    expect(hasSeenUpdateAnnouncement('1.0.2')).toBe(false);
    markUpdateAnnouncementSeen('1.0.2');
    expect(hasSeenUpdateAnnouncement('1.0.2')).toBe(true);
    expect(hasSeenUpdateAnnouncement('1.0.3')).toBe(false);
  });

  it('closes the banner per version and stage', () => {
    dismissUpdateBanner('1.2.0', 'available');
    expect(isUpdateBannerDismissed('1.2.0', 'available')).toBe(true);
    // Once downloaded, the banner (with 「重启安装」) comes back.
    expect(isUpdateBannerDismissed('1.2.0', 'downloaded')).toBe(false);
    // A newer release shows again.
    expect(isUpdateBannerDismissed('1.3.0', 'available')).toBe(false);
    // Progress cannot be dismissed.
    dismissUpdateBanner('1.2.0', 'downloading');
    expect(isUpdateBannerDismissed('1.2.0', 'downloading')).toBe(false);
  });

  it('caches release notes by version', () => {
    cacheReleaseNotes('1.0.2', '  - fix  ');
    expect(getCachedReleaseNotes('1.0.2')).toBe('- fix');
  });

  it('reads the version older releases recorded', () => {
    expect(getLocalLastRunVersion()).toBeNull();
    localStorage.setItem('kms:update:last-launched-version', '1.0.3');
    expect(getLocalLastRunVersion()).toBe('1.0.3');
  });
});

describe('decideWhatsNew', () => {
  it('records a fresh install without showing anything', () => {
    expect(decideWhatsNew('1.1.0', null, { notes: NOTES })).toEqual({ show: false, record: true });
  });

  it('does nothing when the version did not change', () => {
    expect(decideWhatsNew('1.1.0', '1.1.0', { notes: NOTES })).toEqual({ show: false, record: false });
  });

  it('records a downgrade silently', () => {
    expect(decideWhatsNew('1.0.3', '1.1.0', { notes: NOTES })).toEqual({ show: false, record: true });
  });

  it('shows the new version after an update', () => {
    const decision = decideWhatsNew('1.1.0', '1.0.3', { notes: NOTES });
    expect(decision).toEqual({ show: true, previous: '1.0.3', notes: [NOTES[1]] });
  });

  it('includes skipped versions, newest first', () => {
    const decision = decideWhatsNew('1.2.0', '1.0.2', { notes: NOTES });
    expect(decision.show && decision.notes.map(note => note.version)).toEqual(['1.2.0', '1.1.0', '1.0.3']);
  });

  it('falls back to notes cached from the update check', () => {
    const decision = decideWhatsNew('1.3.0', '1.2.0', {
      notes: NOTES,
      cachedNotes: '<ul><li>cached</li></ul>',
    });
    expect(decision).toEqual({ show: true, previous: '1.2.0', notes: [{ version: '1.3.0', markdown: '- cached' }] });
  });

  it('still shows (with an empty list) when no notes are known', () => {
    expect(decideWhatsNew('1.3.0', '1.2.0', { notes: NOTES })).toEqual({ show: true, previous: '1.2.0', notes: [] });
  });
});

describe('checkWhatsNewOnLaunch', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  afterEach(() => {
    localStorage.clear();
  });

  /** The desktop app across launches: one prefs file, one running version at a time. */
  function desktop(initial: { lastRunVersion?: string | null } = {}) {
    const prefs = { ...initial };
    let running = '1.1.0';
    const bridge = {
      getAppVersion: vi.fn(async () => running),
      getDesktopPrefs: vi.fn(async () => ({ ...prefs })),
      setDesktopPrefs: vi.fn(async (update: { lastRunVersion: string }) => {
        Object.assign(prefs, update);
        return { ...prefs };
      }),
    };
    return {
      bridge,
      prefs,
      run: (version: string) => { running = version; },
      launch: () => checkWhatsNewOnLaunch(bridge),
    };
  }

  it('shows the notes on the first launch after an update only', async () => {
    const app = desktop({ lastRunVersion: '1.0.3' });
    expect(await app.launch()).toMatchObject({ version: '1.1.0', previous: '1.0.3' });
    expect(await app.launch()).toBeNull();
    expect(await app.launch()).toBeNull();

    app.run('1.2.0');
    expect(await app.launch()).toMatchObject({ version: '1.2.0', previous: '1.1.0' });
    expect(await app.launch()).toBeNull();
  });

  it('records the version as soon as the notes are shown, without waiting for the dialog to close', async () => {
    const app = desktop({ lastRunVersion: '1.0.3' });
    await app.launch();
    expect(app.bridge.setDesktopPrefs).toHaveBeenCalledWith({ lastRunVersion: '1.1.0' });
    expect(getLocalLastRunVersion()).toBe('1.1.0');
  });

  it('a stale 1.0.3 left in localStorage no longer brings the notes back', async () => {
    // Reported bug: 1.0.3 left 1.0.3 in localStorage, and the desktop prefs looked empty at
    // launch, so every launch looked like the first one after updating to 1.1.0.
    localStorage.setItem('kms:update:last-launched-version', '1.0.3');
    const app = desktop({});
    app.bridge.setDesktopPrefs.mockRejectedValue(new Error('prefs unavailable'));

    expect(await app.launch()).toMatchObject({ version: '1.1.0', previous: '1.0.3' });
    expect(getLocalLastRunVersion()).toBe('1.1.0');
    // The prefs still have no version, yet the next launch shows nothing.
    expect(app.prefs.lastRunVersion).toBeUndefined();
    expect(await app.launch()).toBeNull();
  });

  it('prefers the desktop prefs over the localStorage copy', async () => {
    localStorage.setItem('kms:update:last-launched-version', '1.0.3');
    expect(await desktop({ lastRunVersion: '1.1.0' }).launch()).toBeNull();
  });

  it('records a fresh install without showing anything', async () => {
    const app = desktop({});
    expect(await app.launch()).toBeNull();
    expect(app.prefs.lastRunVersion).toBe('1.1.0');
    expect(getLocalLastRunVersion()).toBe('1.1.0');
  });

  it('writes nothing when the version did not change', async () => {
    const app = desktop({ lastRunVersion: '1.1.0' });
    expect(await app.launch()).toBeNull();
    expect(app.bridge.setDesktopPrefs).not.toHaveBeenCalled();
  });
});
