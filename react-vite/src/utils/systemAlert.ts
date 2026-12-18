import type { NotificationCategory } from '../types';
import { loadLocalSettings } from './localSettings';
import { isNotificationEnabled } from './notificationPrefs';

/**
 * Show a system notification unless the user switched off this kind in 设置 → 系统通知.
 * Read the saved preferences on every call so a change applies at once, from any page.
 */
export async function showSystemAlert(
  category: NotificationCategory,
  title: string,
  message: string,
  detail?: string,
): Promise<void> {
  if (!isNotificationEnabled(loadLocalSettings().notifications, category)) return;
  await deliverSystemAlert(title, message, detail);
}

/** For the 「发送测试通知」 button: ignores the in-app switches. True when a notification was handed to the system. */
export function sendTestSystemAlert(): Promise<boolean> {
  return deliverSystemAlert('KeyMouse Studio', '这是一条测试通知', '能看到这条消息，说明系统通知工作正常');
}

async function deliverSystemAlert(title: string, message: string, detail?: string): Promise<boolean> {
  try {
    if (window.desktop?.showNotification) {
      const result = await window.desktop.showNotification({ title, message, detail });
      if (result?.ok !== false) return true;
    }
  } catch {
    // fall through
  }

  try {
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') {
        new Notification(title, { body: detail ? `${message}\n${detail}` : message });
        return true;
      }
      if (Notification.permission !== 'denied') {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          new Notification(title, { body: detail ? `${message}\n${detail}` : message });
          return true;
        }
      }
    }
  } catch {
    // ignore
  }
  return false;
}
