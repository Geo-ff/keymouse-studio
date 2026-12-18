import { CLOSE_BEHAVIORS, DEFAULT_DESKTOP_PREFS, isVersionString, normalizeDesktopPrefs } from './desktop-utils.mjs'

/**
 * The desktop preferences file: close behaviour, mini window, last run version.
 *
 * Reads and writes wait until the file has been read once. The renderer asks for the prefs as soon
 * as it loads, which can be before the main process gets to the file. Answering from the defaults
 * then hid the last run version, so 「已更新到」 opened on every launch, and a write at that
 * point replaced the saved file with defaults.
 *
 * File access is passed in so this works without Electron (and in tests).
 */
export function createDesktopPrefsStore({ readText, writeText, onSaveError = () => {} }) {
  let prefs = normalizeDesktopPrefs(DEFAULT_DESKTOP_PREFS)
  let loading

  const store = {
    /** Read the file once; every later call returns the same promise. A missing or broken file gives the defaults. */
    load() {
      loading ??= (async () => {
        try {
          prefs = normalizeDesktopPrefs(JSON.parse(await readText()))
        } catch {
          prefs = normalizeDesktopPrefs(DEFAULT_DESKTOP_PREFS)
        }
      })()
      return loading
    },

    /** The live prefs object. Read it only after `load()` has finished; change it, then `save()`. */
    get current() {
      return prefs
    },

    async save() {
      try {
        await writeText(`${JSON.stringify(prefs, null, 2)}\n`)
      } catch (error) {
        onSaveError(error)
      }
    },

    /** The saved prefs, after the file has been read. */
    async get() {
      await store.load()
      return prefs
    },

    /** Apply the valid fields of `update` on top of the saved prefs and write the file. */
    async update(update = {}) {
      await store.load()
      if (CLOSE_BEHAVIORS.includes(update.closeBehavior)) prefs.closeBehavior = update.closeBehavior
      if (isVersionString(update.lastRunVersion)) prefs.lastRunVersion = update.lastRunVersion
      await store.save()
      return prefs
    },
  }
  return store
}
