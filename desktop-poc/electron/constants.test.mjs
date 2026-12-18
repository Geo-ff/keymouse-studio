import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { APP_USER_MODEL_ID, WINDOWS_NOTIFICATION_SETTINGS_URL } from './constants.mjs'

const directory = path.dirname(fileURLToPath(import.meta.url))

test('App User Model ID matches the appId the installer stamps on shortcuts', async () => {
  // Otherwise Windows cannot match notifications to the shortcut, and the app is missing from
  // 设置 → 系统 → 通知.
  const builderConfig = await readFile(path.join(directory, 'electron-builder.yml'), 'utf8')
  const builderAppId = builderConfig.match(/^appId:[ \t]*(\S+)\s*$/m)?.[1]
  assert.equal(builderAppId, APP_USER_MODEL_ID)

  const packageJson = JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8'))
  assert.equal(packageJson.build.appId, APP_USER_MODEL_ID)
})

test('notification settings link opens the Windows Settings page', () => {
  assert.equal(WINDOWS_NOTIFICATION_SETTINGS_URL, 'ms-settings:notifications')
})
