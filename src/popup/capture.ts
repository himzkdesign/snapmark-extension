import {
  LEGACY_STORAGE_KEYS,
  saveScreenshot,
  type CaptureType,
} from "@/lib/screenshot-idb"

const CAPTURE_SCRIPT = "content/capture.js"
const ANNOTATOR_PAGE = "annotator.html"
const FULL_PAGE_CAPTURE_TIMEOUT_MS = 30_000

type ChunkResponse = { ok: boolean; dataUrl?: string; error?: string }

/** Pages Chrome never lets extensions inject into or capture. */
export function isInjectableUrl(url: string | undefined): boolean {
  if (!url) return false
  const u = url.toLowerCase()
  return ![
    "chrome://",
    "chrome-extension://",
    "chrome-search://",
    "chrome-untrusted://",
    "edge://",
    "about:",
    "devtools://",
    "view-source:",
    "data:",
    "blob:",
  ].some((prefix) => u.startsWith(prefix))
}

/**
 * A capture failure the user can act on: Chrome refused the page, or a setting is
 * off. The popup shows its message and doesn't log it as an extension error.
 */
export class CaptureError extends Error {}

export const BLOCKED_MESSAGE = "Chrome doesn't let extensions capture this page. Open a website and try again."
export const FILE_ACCESS_MESSAGE =
  "To capture local files, turn on “Allow access to file URLs” for Snappd in Chrome's extension settings."

export type PageState = "ok" | "blocked" | "file-access"

/** Can Snappd capture this tab? Local files need Chrome's file-URL access switched on. */
export async function checkPage(url: string | undefined): Promise<PageState> {
  if (!isCapturableUrl(url)) return "blocked"
  if (url!.toLowerCase().startsWith("file:")) {
    const allowed = await chrome.extension.isAllowedFileSchemeAccess().catch(() => true)
    if (!allowed) return "file-access"
  }
  return "ok"
}

/** Opens Snappd's page in chrome://extensions, where file-URL access is switched on. */
export function openExtensionSettings() {
  void chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` })
}

/** Turns Chrome's raw refusals ("Cannot access…", "Cannot capture…") into plain words. */
function friendlyError(err: unknown, url: string | undefined): Error {
  const raw = err instanceof Error ? err.message : String(err)
  if (url?.toLowerCase().startsWith("file:") && /permission|access|file/i.test(raw)) {
    return new CaptureError(FILE_ACCESS_MESSAGE, { cause: err })
  }
  if (/cannot (access|capture)|permission|not allowed|cannot be scripted|page type/i.test(raw)) {
    return new CaptureError(BLOCKED_MESSAGE, { cause: err })
  }
  return err instanceof Error ? err : new Error(raw)
}

async function assertCapturable(url: string | undefined) {
  const state = await checkPage(url)
  if (state === "blocked") throw new CaptureError(BLOCKED_MESSAGE)
  if (state === "file-access") throw new CaptureError(FILE_ACCESS_MESSAGE)
}

/** Pages Chrome blocks from any capture, including the Web Store. */
export function isCapturableUrl(url: string | undefined): boolean {
  if (!isInjectableUrl(url)) return false
  try {
    const { hostname, pathname } = new URL(url!)
    if (hostname === "chromewebstore.google.com") return false
    if (hostname === "chrome.google.com" && pathname.startsWith("/webstore")) return false
  } catch {
    return false
  }
  return true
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
      setTimeout(() => reject(new Error("The page took too long to capture. Try again, or capture the visible area.")), timeoutMs)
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
  const tab = await getActiveTab()
  await assertCapturable(tab.url)
  let dataUrl: string
  try {
    dataUrl = await chrome.tabs.captureVisibleTab({ format: "png" })
  } catch (err) {
    throw friendlyError(err, tab.url)
  }
  await handOff(dataUrl, "visible")
}

export async function captureFullPage(
  onProgress: (status: string) => void
): Promise<void> {
  const tab = await getActiveTab()
  await assertCapturable(tab.url)

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: [CAPTURE_SCRIPT],
    })
  } catch (err) {
    const friendly = friendlyError(err, tab.url)
    if (friendly instanceof CaptureError) throw friendly
    console.error("[Snappd] executeScript failed:", err)
    throw new Error("Couldn't start a full-page capture here. Try a visible-area capture instead.", { cause: err })
  }

  onProgress("Scrolling the page to capture it…")
  await new Promise((r) => setTimeout(r, 200))
  await chrome.tabs.update(tab.id, { active: true })

  const response = await sendMessageWithTimeout<ChunkResponse | undefined>(
    tab.id,
    { action: "captureFullPage" },
    FULL_PAGE_CAPTURE_TIMEOUT_MS
  )
  if (!response?.ok || !response.dataUrl) {
    if (response?.error) throw friendlyError(new Error(response.error), tab.url)
    throw new Error("The page didn't respond. Reload it and try again.")
  }

  onProgress("Opening annotator…")
  await handOff(response.dataUrl, "fullpage")
}
