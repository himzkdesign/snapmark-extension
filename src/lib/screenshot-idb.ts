/**
 * Large screenshot handoff via IndexedDB (extension origin), avoiding the
 * chrome.storage.local quota.
 *
 * The popup writes the capture under "current". The annotator moves it to a key
 * for its own tab ("tab:<id>"), so reloading the tab keeps the screenshot. The
 * service worker deletes that key when the tab closes, and the annotator purges
 * keys for tabs that are no longer open.
 */
const DB_NAME = "SnapMarkDB"
const DB_VERSION = 1
const STORE = "screenshots"
const KEY_CURRENT = "current"

export type CaptureType = "visible" | "fullpage"

export interface StoredScreenshot {
  dataUrl: string
  type: CaptureType
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB open failed"))
    request.onsuccess = () => resolve(request.result)
  })
}

export async function saveScreenshot(
  dataUrl: string,
  type: CaptureType
): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite")
    tx.onerror = () =>
      reject(tx.error ?? new Error("IndexedDB transaction failed"))
    tx.oncomplete = () => resolve()
    tx.objectStore(STORE).put({ dataUrl, type }, KEY_CURRENT)
  })
  db.close()
}

export async function loadScreenshot(): Promise<StoredScreenshot | null> {
  const db = await openDb()
  const value = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly")
    const req = tx.objectStore(STORE).get(KEY_CURRENT)
    req.onerror = () => reject(req.error ?? new Error("IndexedDB read failed"))
    req.onsuccess = () => resolve(req.result)
  })
  db.close()
  return parse(value)
}

function parse(value: unknown): StoredScreenshot | null {
  const v = value as Partial<StoredScreenshot> | undefined
  if (!v || typeof v.dataUrl !== "string") return null
  return { dataUrl: v.dataUrl, type: v.type === "fullpage" ? "fullpage" : "visible" }
}

const tabKey = (tabId: number) => `tab:${tabId}`

/** The screenshot this annotator tab already claimed (survives a reload). */
export async function loadTabScreenshot(tabId: number): Promise<StoredScreenshot | null> {
  const db = await openDb()
  const value = await new Promise<unknown>((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(tabKey(tabId))
    req.onerror = () => reject(req.error ?? new Error("IndexedDB read failed"))
    req.onsuccess = () => resolve(req.result)
  })
  db.close()
  return parse(value)
}

/** Stores a screenshot for this annotator tab and removes the pending "current" capture. */
export async function claimScreenshot(tabId: number, shot: StoredScreenshot): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite")
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"))
    tx.oncomplete = () => resolve()
    const store = tx.objectStore(STORE)
    store.put(shot, tabKey(tabId))
    store.delete(KEY_CURRENT)
  })
  db.close()
}

/** Deletes screenshots held for annotator tabs that are no longer open. */
export async function purgeClosedTabs(openTabIds: number[]): Promise<void> {
  const open = new Set(openTabIds.map(tabKey))
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite")
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB purge failed"))
    tx.oncomplete = () => resolve()
    const store = tx.objectStore(STORE)
    const req = store.getAllKeys()
    req.onsuccess = () => {
      for (const key of req.result) {
        if (typeof key === "string" && key.startsWith("tab:") && !open.has(key)) store.delete(key)
      }
    }
  })
  db.close()
}

/** Legacy keys from v1, when screenshots were passed through chrome.storage.local. */
export const LEGACY_STORAGE_KEYS = ["snapmark_screenshot", "snapmark_type"] as const
