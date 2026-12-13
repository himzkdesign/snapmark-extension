import {
  LEGACY_STORAGE_KEYS,
  saveScreenshot,
  type CaptureType,
} from "@/lib/screenshot-idb"

const CAPTURE_SCRIPT = "content/capture.js"
const ANNOTATOR_PAGE = "annotator.html"
const FULL_PAGE_CAPTURE_TIMEOUT_MS = 30_000

type ChunkResponse = { ok: boolean; dataUrl?: string; error?: string }

/** Pages Chrome never lets extensions inject into. */
export function isInjectableUrl(url: string | undefined): boolean {
  if (!url) return false
  const u = url.toLowerCase()
  return ![
    "chrome://",
    "chrome-extension://",
    "edge://",
    "about:",
    "devtools://",
    "view-source:",
  ].some((prefix) => u.startsWith(prefix))
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id) throw new Error("No active tab")
  return tab as chrome.tabs.Tab & { id: number }
}

function sendMessageWithTimeout<T>(
  tabId: number,
  message: unknown,
  timeoutMs: number
): Promise<T> {
  return Promise.race([
    new Promise<T>((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, message, (response: T) => {
        const err = chrome.runtime.lastError
        if (err) reject(new Error(err.message))
        else resolve(response)
      })
    }),
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("Capture timed out")), timeoutMs)
    ),
  ])
}

async function handOff(dataUrl: string, type: CaptureType) {
  await saveScreenshot(dataUrl, type)
  try {
    await chrome.storage.local.remove([...LEGACY_STORAGE_KEYS])
  } catch {
    /* legacy keys may not exist */
  }
  await chrome.tabs.create({ url: chrome.runtime.getURL(ANNOTATOR_PAGE) })
}

export async function captureVisible(): Promise<void> {
  await getActiveTab()
  const dataUrl = await chrome.tabs.captureVisibleTab({ format: "png" })
  await handOff(dataUrl, "visible")
}

export async function captureFullPage(
  onProgress: (status: string) => void
): Promise<void> {
  const tab = await getActiveTab()
  if (!isInjectableUrl(tab.url)) throw new Error("Cannot capture this page type")

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: [CAPTURE_SCRIPT],
    })
  } catch (err) {
    console.error("[Snappd] executeScript failed:", err)
    throw new Error("Cannot inject capture script on this page", { cause: err })
  }

  onProgress("Capturing full page…")
  await new Promise((r) => setTimeout(r, 200))
  await chrome.tabs.update(tab.id, { active: true })

  const response = await sendMessageWithTimeout<ChunkResponse | undefined>(
    tab.id,
    { action: "captureFullPage" },
    FULL_PAGE_CAPTURE_TIMEOUT_MS
  )
  if (!response?.ok || !response.dataUrl) {
    throw new Error(
      response?.error ??
        (response ? "No data received from page" : "No response from tab")
    )
  }

  onProgress("Opening annotator…")
  await handOff(response.dataUrl, "fullpage")
}
