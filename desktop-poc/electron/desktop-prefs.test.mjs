import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createDesktopPrefsStore } from './desktop-prefs.mjs'

const directory = path.dirname(fileURLToPath(import.meta.url))

/** A prefs file whose read finishes only when the test says so, like a slow disk at startup. */
function slowFile(initialText) {
  let text = initialText
  let finishRead
  const readStarted = new Promise((resolve) => {
    finishRead = resolve
  })
  const writes = []
  return {
    writes,
    finishRead: () => finishRead(),
    options: {
      readText: async () => {
        await readStarted
        if (text === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
        return text
      },
      writeText: async (next) => {
        text = next
        writes.push(JSON.parse(next))
      },
    },
  }
}

const saved = JSON.stringify({ closeBehavior: 'tray', trayHintShown: true, mini: { visible: true, x: 5, y: 6 }, lastRunVersion: '1.1.0' })

test('a read that arrives before the file is loaded still gets the saved last run version', async () => {
  // The renderer asks right after the page loads; answering with defaults (no version)
  // made 「已更新到」 show on every launch.
  const file = slowFile(saved)
  const store = createDesktopPrefsStore(file.options)
  const early = store.get()
  file.finishRead()
  const prefs = await early
  assert.equal(prefs.lastRunVersion, '1.1.0')
  assert.equal(prefs.closeBehavior, 'tray')
})

test('a write that arrives before the file is loaded keeps everything else that was saved', async () => {
  const file = slowFile(saved)
  const store = createDesktopPrefsStore(file.options)
  const early = store.update({ lastRunVersion: '1.2.0' })
  file.finishRead()
  await early
  assert.deepEqual(file.writes.at(-1), {
    closeBehavior: 'tray',
    trayHintShown: true,
    mini: { visible: true, x: 5, y: 6 },
    lastRunVersion: '1.2.0',
  })
})

test('the file is read once, however many callers wait for it', async () => {
  let reads = 0
  const store = createDesktopPrefsStore({
    readText: async () => {
      reads += 1
      return saved
    },
    writeText: async () => {},
  })
  await Promise.all([store.load(), store.get(), store.load(), store.update({})])
  assert.equal(reads, 1)
})

test('missing or broken files give the defaults; invalid updates are ignored', async () => {
  const missing = slowFile(undefined)
  const store = createDesktopPrefsStore(missing.options)
  missing.finishRead()
  assert.deepEqual(await store.get(), { closeBehavior: 'ask', trayHintShown: false, mini: { visible: false } })

  const broken = slowFile('{not json')
  broken.finishRead()
  const brokenStore = createDesktopPrefsStore(broken.options)
  const prefs = await brokenStore.update({ closeBehavior: 'explode', lastRunVersion: '<b>' })
  assert.equal(prefs.closeBehavior, 'ask')
  assert.equal('lastRunVersion' in prefs, false)
})

test('a failed write is reported, not thrown', async () => {
  const errors = []
  const store = createDesktopPrefsStore({
    readText: async () => saved,
    writeText: async () => {
      throw new Error('disk full')
    },
    onSaveError: (error) => errors.push(error.message),
  })
  await store.update({ closeBehavior: 'quit' })
  assert.deepEqual(errors, ['disk full'])
})

test('the main process reads the prefs file before it creates the window', async () => {
  const main = await readFile(path.join(directory, 'main.mjs'), 'utf8')
  const load = main.indexOf('await loadDesktopPrefs()')
  const window = main.indexOf('await createWindow()')
  assert.ok(load !== -1 && window !== -1 && load < window)
})

test('the installer includes the prefs module', async () => {
  const builderConfig = await readFile(path.join(directory, 'electron-builder.yml'), 'utf8')
  // \r?: the Windows release runner checks files out with CRLF line endings.
  assert.match(builderConfig, /^\s+- desktop-prefs\.mjs\r?$/m)
})
