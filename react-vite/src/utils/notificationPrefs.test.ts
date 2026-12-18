import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_NOTIFICATION_PREFS, DEFAULT_SETTINGS } from '../types';
import { RealAutomationService } from '../services/AutomationService';
import { isLocalOnlyUpdate, loadLocalSettings, saveLocalSettings } from './localSettings';
import {
  NOTIFICATION_CATEGORIES,
  countEnabledCategories,
  isNotificationEnabled,
  normalizeNotificationPrefs,
  withNotificationCategory,
} from './notificationPrefs';
import { sendTestSystemAlert, showSystemAlert } from './systemAlert';

let store: Record<string, string>;
let showNotification: ReturnType<typeof vi.fn>;

beforeEach(() => {
  store = {};
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value; },
  });
  showNotification = vi.fn(async () => ({ ok: true }));
  vi.stubGlobal('window', { desktop: { showNotification } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const clickerOff = withNotificationCategory(DEFAULT_NOTIFICATION_PREFS, 'clicker', false);

describe('notification preferences', () => {
  it('default to every kind on', () => {
    expect(DEFAULT_SETTINGS.notifications).toEqual(DEFAULT_NOTIFICATION_PREFS);
    for (const category of NOTIFICATION_CATEGORIES) {
      expect(isNotificationEnabled(DEFAULT_NOTIFICATION_PREFS, category.id)).toBe(true);
    }
    expect(countEnabledCategories(DEFAULT_NOTIFICATION_PREFS)).toBe(NOTIFICATION_CATEGORIES.length);
  });

  it('switch one kind off without touching the others', () => {
    expect(isNotificationEnabled(clickerOff, 'clicker')).toBe(false);
    expect(isNotificationEnabled(clickerOff, 'recording')).toBe(true);
    expect(isNotificationEnabled(clickerOff, 'playback')).toBe(true);
    expect(countEnabledCategories(clickerOff)).toBe(NOTIFICATION_CATEGORIES.length - 1);
    // The input is left as it was.
    expect(DEFAULT_NOTIFICATION_PREFS.categories.clicker).toBe(true);
  });

  it('master switch silences every kind but keeps the per-kind choices', () => {
    const allOff = { ...clickerOff, enabled: false };
    for (const category of NOTIFICATION_CATEGORIES) {
      expect(isNotificationEnabled(allOff, category.id)).toBe(false);
    }
    expect(isNotificationEnabled({ ...allOff, enabled: true }, 'clicker')).toBe(false);
    expect(isNotificationEnabled({ ...allOff, enabled: true }, 'recording')).toBe(true);
  });

  it('repair saved values: invalid entries and kinds added later start on', () => {
    expect(normalizeNotificationPrefs(null)).toEqual(DEFAULT_NOTIFICATION_PREFS);
    expect(normalizeNotificationPrefs({ enabled: 'no', categories: { clicker: 0, recording: false, bogus: false } })).toEqual({
      enabled: true,
      categories: { ...DEFAULT_NOTIFICATION_PREFS.categories, recording: false },
    });
    // An older save without a newer kind keeps that kind on.
    expect(normalizeNotificationPrefs({ enabled: true, categories: { clicker: false } }).categories.warnings).toBe(true);
  });
});

describe('saved notification preferences', () => {
  it('survive a restart and stay on this machine', () => {
    saveLocalSettings({ notifications: clickerOff });
    expect(loadLocalSettings().notifications).toEqual(clickerOff);
    expect(isLocalOnlyUpdate({ notifications: clickerOff })).toBe(true);
  });

  it('are applied by the real service without a backend request', async () => {
    const put = vi.fn();
    const service = new RealAutomationService();
    Object.assign(service, { client: { put } });

    const next = await service.updateSettings({ notifications: clickerOff });

    expect(put).not.toHaveBeenCalled();
    expect(next.notifications).toEqual(clickerOff);
    expect(loadLocalSettings().notifications).toEqual(clickerOff);
  });
});

describe('showSystemAlert', () => {
  it('shows every kind by default', async () => {
    await showSystemAlert('clicker', '连点器', '连点已开始');
    expect(showNotification).toHaveBeenCalledWith({ title: '连点器', message: '连点已开始', detail: undefined });
  });

  it('skips a switched-off kind and still shows the rest', async () => {
    saveLocalSettings({ notifications: clickerOff });

    await showSystemAlert('clicker', '连点器', '连点已开始');
    expect(showNotification).not.toHaveBeenCalled();

    await showSystemAlert('recording', '录制', '录制已开始', '正在记录键鼠操作');
    await showSystemAlert('playback', '回放', '回放已开始');
    await showSystemAlert('warnings', '连点器', '无法启动连点器', '当前已有任务在运行');
    expect(showNotification.mock.calls.map(([options]) => options.message)).toEqual(['录制已开始', '回放已开始', '无法启动连点器']);
  });

  it('shows nothing when system notifications are off', async () => {
    saveLocalSettings({ notifications: { ...DEFAULT_NOTIFICATION_PREFS, enabled: false } });
    for (const category of NOTIFICATION_CATEGORIES) {
      await showSystemAlert(category.id, 'KeyMouse Studio', '测试');
    }
    expect(showNotification).not.toHaveBeenCalled();
  });

  it('follows a change at once, without a reload', async () => {
    saveLocalSettings({ notifications: clickerOff });
    await showSystemAlert('clicker', '连点器', '连点已停止');
    saveLocalSettings({ notifications: DEFAULT_NOTIFICATION_PREFS });
    await showSystemAlert('clicker', '连点器', '连点已停止');
    expect(showNotification).toHaveBeenCalledTimes(1);
  });

  it('test notification ignores the in-app switches and reports delivery', async () => {
    saveLocalSettings({ notifications: { ...DEFAULT_NOTIFICATION_PREFS, enabled: false } });
    await expect(sendTestSystemAlert()).resolves.toBe(true);
    expect(showNotification).toHaveBeenCalledTimes(1);

    showNotification.mockResolvedValueOnce({ ok: false, reason: 'unsupported' });
    await expect(sendTestSystemAlert()).resolves.toBe(false);
  });
});
