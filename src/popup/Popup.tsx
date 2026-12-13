import { useState } from "react"
import { AppWindow, ScrollText } from "lucide-react"

import { Logo } from "@/components/Logo"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { captureFullPage, captureVisible } from "./capture"

const LINKEDIN_URL =
  "https://www.linkedin.com/in/muhammad-zohaib-167606151/?locale=en_US"

type Busy = "visible" | "full" | null

export function Popup() {
  const [busy, setBusy] = useState<Busy>(null)
  const [status, setStatus] = useState("Ready to capture")
  const [isError, setIsError] = useState(false)

  async function run(kind: Exclude<Busy, null>) {
    setBusy(kind)
    setIsError(false)
    setStatus(kind === "visible" ? "Capturing…" : "Preparing…")
    try {
      if (kind === "visible") await captureVisible()
      else await captureFullPage(setStatus)
      setStatus("Ready to capture")
    } catch (err) {
      console.error("[Snappd] capture failed:", err)
      setIsError(true)
      setStatus(
        err instanceof Error ? err.message : "Something went wrong. Try again."
      )
    } finally {
      setBusy(null)
    }
  }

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

      <div className="flex flex-col gap-2">
        <Button
          className="w-full"
          disabled={busy !== null}
          onClick={() => run("visible")}
        >
          {busy === "visible" ? <Spinner /> : <AppWindow />}
          Capture visible area
        </Button>
        <Button
          variant="outline"
          className="w-full"
          disabled={busy !== null}
          onClick={() => run("full")}
        >
          {busy === "full" ? <Spinner /> : <ScrollText />}
          Capture full page
        </Button>
      </div>

      <p
        aria-live="polite"
        className={
          isError
            ? "min-h-4 text-center text-xs text-destructive"
            : "min-h-4 text-center text-xs text-muted-foreground"
        }
      >
        {status}
      </p>

      <footer className="text-center font-[Bradley_Hand,cursive] text-xs text-muted-foreground">
        Made with ❤️ by a{" "}
        <a
          href={LINKEDIN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4 hover:text-foreground"
        >
          designer
        </a>{" "}
        for designer
      </footer>
    </div>
  )
}
