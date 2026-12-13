/**
 * Large screenshot handoff via IndexedDB (extension origin), avoiding the
 * chrome.storage.local quota. The popup writes, the annotator reads then clears.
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
  const v = value as Partial<StoredScreenshot> | undefined
  if (!v || typeof v.dataUrl !== "string") return null
  return { dataUrl: v.dataUrl, type: v.type === "fullpage" ? "fullpage" : "visible" }
}

export async function clearScreenshot(): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite")
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB clear failed"))
    tx.oncomplete = () => resolve()
    tx.objectStore(STORE).delete(KEY_CURRENT)
  })
  db.close()
}

/** Legacy keys from v1, when screenshots were passed through chrome.storage.local. */
export const LEGACY_STORAGE_KEYS = ["snapmark_screenshot", "snapmark_type"] as const
