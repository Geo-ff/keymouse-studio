import { DEFAULT_NOTIFICATION_PREFS, type NotificationCategory, type NotificationPrefs } from '../types';

/** Order and wording of the switches in 设置 → 系统通知. */
export const NOTIFICATION_CATEGORIES: ReadonlyArray<{
  id: NotificationCategory;
  label: string;
  description: string;
}> = [
  { id: 'clicker', label: '连点器', description: '开始、停止、暂停或继续连点（包括用快捷键开关）' },
  { id: 'timed', label: '定时任务', description: '定时任务已安排，以及暂停或继续' },
  { id: 'recording', label: '录制', description: '录制倒计时、开始、结束，以及暂停或继续' },
  { id: 'playback', label: '脚本回放', description: '脚本开始、停止、结束，以及暂停或继续' },
  { id: 'emergency', label: '急停', description: '用急停热键中止全部任务' },
  { id: 'warnings', label: '失败与警告', description: '无法启动、权限不足等问题，建议保持开启' },
];

const CATEGORY_IDS = new Set<string>(NOTIFICATION_CATEGORIES.map(category => category.id));

export function isNotificationCategory(value: unknown): value is NotificationCategory {
  return typeof value === 'string' && CATEGORY_IDS.has(value);
}

/**
 * A complete, valid set of preferences from whatever was saved. Missing or invalid values fall back
 * to "on", so a kind of notification added in a later version starts enabled.
 */
export function normalizeNotificationPrefs(value: unknown): NotificationPrefs {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const savedCategories = source.categories && typeof source.categories === 'object'
    ? source.categories as Record<string, unknown>
    : {};
  const categories = { ...DEFAULT_NOTIFICATION_PREFS.categories };
  for (const id of Object.keys(categories) as NotificationCategory[]) {
    if (typeof savedCategories[id] === 'boolean') categories[id] = savedCategories[id] as boolean;
  }
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_NOTIFICATION_PREFS.enabled,
    categories,
  };
}

export function isNotificationEnabled(prefs: NotificationPrefs | undefined, category: NotificationCategory): boolean {
  const normalized = normalizeNotificationPrefs(prefs);
  return normalized.enabled && normalized.categories[category];
}

export function withNotificationCategory(
  prefs: NotificationPrefs,
  category: NotificationCategory,
  enabled: boolean,
): NotificationPrefs {
  const normalized = normalizeNotificationPrefs(prefs);
  return { ...normalized, categories: { ...normalized.categories, [category]: enabled } };
}

/** Which kinds are switched on, for the summary next to the master switch. */
export function countEnabledCategories(prefs: NotificationPrefs): number {
  const normalized = normalizeNotificationPrefs(prefs);
  return NOTIFICATION_CATEGORIES.filter(category => normalized.categories[category.id]).length;
}
