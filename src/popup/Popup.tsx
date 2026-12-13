import { useEffect, useState } from "react"
import { AppWindow, CircleAlert, ScrollText } from "lucide-react"

import { Logo } from "@/components/Logo"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import {
  BLOCKED_MESSAGE,
  CaptureError,
  captureFullPage,
  captureVisible,
  checkPage,
  FILE_ACCESS_MESSAGE,
  openExtensionSettings,
  type PageState,
} from "./capture"

const LINKEDIN_URL =
  "https://www.linkedin.com/in/muhammad-zohaib-167606151/?locale=en_US"

type Busy = "visible" | "full" | null

/** "unknown" until the active tab has been checked. */
function usePageState(): PageState | "unknown" {
  const [state, setState] = useState<PageState | "unknown">("unknown")
  useEffect(() => {
    chrome.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => checkPage(tab?.url))
      .then(setState)
      .catch(() => setState("ok"))
  }, [])
  return state
}

function useOpenShortcut(): string | null {
  const [shortcut, setShortcut] = useState<string | null>(null)
  useEffect(() => {
    chrome.commands
      ?.getAll()
      .then((all) => setShortcut(all.find((c) => c.name === "_execute_action")?.shortcut || null))
      .catch(() => {})
  }, [])
  return shortcut
}

export function Popup() {
  const page = usePageState()
  const shortcut = useOpenShortcut()
  const [busy, setBusy] = useState<Busy>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [isError, setIsError] = useState(false)

  async function run(kind: Exclude<Busy, null>) {
    setBusy(kind)
    setIsError(false)
    setStatus(kind === "visible" ? "Capturing…" : "Scrolling the page to capture it…")
    try {
      if (kind === "visible") await captureVisible()
      else await captureFullPage(setStatus)
      setStatus(null)
    } catch (err) {
      // Pages Chrome refuses are expected: say so, but don't log an extension error.
      if (!(err instanceof CaptureError)) console.error("[Snappd] capture failed:", err)
      setIsError(true)
      setStatus(
        err instanceof Error ? err.message : "Something went wrong. Try again."
      )
    } finally {
      setBusy(null)
    }
  }

  const blocked = page === "blocked" || page === "file-access"
  const disabled = busy !== null || page === "unknown" || blocked

  return (
    <div className="flex w-72 flex-col gap-4 bg-background p-4 text-foreground">
      <header className="flex items-center gap-2">
        <Logo className="size-8" />
        <div className="flex flex-col">
          <span className="text-sm leading-5 font-semibold tracking-tight">Snappd</span>
          <span className="text-xs leading-4 text-muted-foreground">Capture and annotate</span>
        </div>
      </header>

      <Separator />

      {blocked && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl bg-muted p-4 text-xs leading-5 text-muted-foreground"
        >
          <span className="flex h-5 shrink-0 items-center">
            <CircleAlert className="size-4" />
          </span>
          <div className="flex flex-col items-start gap-2">
            <p>{page === "file-access" ? FILE_ACCESS_MESSAGE : BLOCKED_MESSAGE}</p>
            {page === "file-access" && (
              <Button variant="outline" size="xs" onClick={openExtensionSettings}>
                Open settings
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Button
          className="w-full"
          disabled={disabled}
          onClick={() => run("visible")}
        >
          {busy === "visible" ? <Spinner /> : <AppWindow />}
          Capture visible area
        </Button>
        <Button
          variant="outline"
          className="w-full"
          disabled={disabled}
          onClick={() => run("full")}
        >
          {busy === "full" ? <Spinner /> : <ScrollText />}
          Capture full page
        </Button>
      </div>

      {status && (
        <p
          aria-live="polite"
          className={
            isError
              ? "text-center text-xs text-destructive"
              : "text-center text-xs text-muted-foreground"
          }
        >
          {status}
        </p>
      )}

      <Separator />

      <footer className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-[Bradley_Hand,cursive]">
          Made with ❤️ by a{" "}
          <a
            href={LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-foreground"
          >
            designer
          </a>
        </span>
        {shortcut && (
          <span className="flex items-center gap-1" title="Keyboard shortcut to open Snappd">
            Open <Kbd>{shortcut}</Kbd>
          </span>
        )}
      </footer>
    </div>
  )
}
