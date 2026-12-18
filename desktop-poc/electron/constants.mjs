export const APP_TITLE = 'KeyMouse Studio'
/**
 * Windows App User Model ID. Must equal `appId` in electron-builder.yml: the installer stamps it on
 * the Start-menu shortcut, and Windows uses it to list the app in 设置 → 系统 → 通知 with its own
 * name and icon. Without it notifications are filed under a generic "electron.app.*" entry.
 */
export const APP_USER_MODEL_ID = 'com.geoff.keymouse-studio'
/** Windows Settings page for notifications. */
export const WINDOWS_NOTIFICATION_SETTINGS_URL = 'ms-settings:notifications'
export const APP_DESCRIPTION = '键鼠自动化工具 — 连点、录制、脚本编辑与回放'
export const GITHUB_OWNER = 'Geo-ff'
export const GITHUB_REPO = 'keymouse-studio'
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`
export const ALLOWED_EXTERNAL_URLS = Object.freeze([GITHUB_REPO_URL])

export function getAppTitle() {
  return APP_TITLE
}