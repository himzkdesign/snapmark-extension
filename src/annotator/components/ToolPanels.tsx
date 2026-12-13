import { Pipette, RotateCcw, MessageSquarePlus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import {
  backgroundCss,
  BLUR_MAX,
  BLUR_MIN,
  BORDER_WIDTH_MAX,
  categoryColor,
  PADDING_MAX,
  RADIUS_MAX,
  SHADOW_OPTIONS,
  SOLID_BACKGROUNDS,
  WALLPAPERS,
} from "../constants"
import { editor, useEditor } from "../editor"
import { cardProperties, clampBorderWidth } from "../render"
import type { Device, Shadow } from "../types"
import { PanelSection, PresetTile, ScrubField, SELECTED_OUTLINE, Swatch } from "./controls"

/* ——— Building blocks ——— */

function Hint({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-xs leading-5 text-muted-foreground", className)} {...props} />
}

function Section({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  )
}

/* ——— Panels ——— */

export function HandPanel() {
  return <Hint>Drag to scroll around the screenshot without adding pins or regions.</Hint>
}

function focusNote(id: number) {
  editor.startEditing(id)
  document.querySelector(`[data-annotation-id="${id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })
}

export function AnnotatePanel() {
  const notes = useEditor((s) => s.doc.annotations)
  const editingId = useEditor((s) => s.editingId)
  const saved = notes.filter((a) => a.saved)

  return (
    <>
      <Hint>
        Click to drop a pin, or drag to highlight an area. Click an area to edit it, then drag it or its handles.
        Drag a card to move it to another side. Hold <Kbd>⌥</Kbd> to drop a pin inside an area.
      </Hint>
      <Separator />
      <Section label={saved.length ? `Notes · ${saved.length}` : "Notes"}>
        {saved.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-4 text-center">
            <MessageSquarePlus className="size-5 text-muted-foreground" />
            <Hint>Your notes will show up here.</Hint>
          </div>
        ) : (
          <ul className="-mx-2 flex flex-col">
            {saved.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => focusNote(a.id)}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-lg p-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                    editingId === a.id && "bg-muted"
                  )}
                >
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: categoryColor(a.category) }}
                  >
                    {a.id}
                  </span>
                  <span className="line-clamp-2 min-w-0 text-sm leading-6 break-words">
                    {a.text || cardProperties(a).map((p) => `${p.label} ${p.value}`).join(" · ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  )
}

export function BlurPanel() {
  const intensity = useEditor((s) => s.doc.blurIntensity)
  const count = useEditor((s) => s.doc.blurRegions.length)
  return (
    <>
      <Hint>
        Drag over anything sensitive to blur it. Drag a region to move it or its corners to resize. <Kbd>Del</Kbd>{" "}
        removes the selected region.
      </Hint>
      <ScrubField
        label="Intensity"
        value={intensity}
        min={BLUR_MIN}
        max={BLUR_MAX}
        onChange={(n) => editor.setBlurIntensity(n, false)}
        onCommit={() => editor.commit()}
      />
      <Separator />
      <div className="flex min-h-6 items-center justify-between gap-2">
        <Hint>{count === 0 ? "No blurred regions yet" : `${count} blurred region${count === 1 ? "" : "s"}`}</Hint>
        {count > 0 && (
          <Button variant="ghost" size="xs" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => editor.removeAllBlur()}>
            <Trash2 />
            Remove all
          </Button>
        )}
      </div>
    </>
  )
}

export function MeasurePanel() {
  return (
    <Hint>
      Hover to see an element's size. Click one element, then another, to measure the space between them.{" "}
      <Kbd>Esc</Kbd> starts over.
    </Hint>
  )
}

const FRAMES: { value: Device; label: string; preview: React.ReactNode }[] = [
  { value: "none", label: "None", preview: <span className="h-6 w-8 rounded-sm bg-foreground/15" /> },
  {
    value: "browser",
    label: "Browser",
    preview: (
      <span className="flex h-6 w-8 flex-col overflow-hidden rounded-sm bg-background ring-1 ring-foreground/20">
        <span className="flex h-2 items-center gap-px bg-foreground/15 px-px">
          <span className="size-1 rounded-full bg-[#ff5f57]" />
          <span className="size-1 rounded-full bg-[#febc2e]" />
          <span className="size-1 rounded-full bg-[#28c840]" />
        </span>
      </span>
    ),
  },
  { value: "border", label: "Border", preview: <span className="h-6 w-8 rounded-sm bg-foreground/10 ring-2 ring-foreground/70" /> },
]

const SHADOW_PREVIEW: Record<Shadow, string> = {
  none: "none",
  soft: "0 2px 6px rgba(0,0,0,0.10)",
  medium: "0 4px 10px rgba(0,0,0,0.18)",
  hard: "0 6px 14px rgba(0,0,0,0.38)",
}

function CustomColor({ value }: { value: string }) {
  const isCustom = !value.startsWith("wp:") && !SOLID_BACKGROUNDS.some((s) => s.value === value)
  return (
    <label
      title="Custom colour"
      className={cn(
        "relative flex aspect-square w-full cursor-pointer items-center justify-center rounded-lg ring-1 ring-foreground/10 ring-inset transition-transform duration-200 hover:scale-105 focus-within:ring-3 focus-within:ring-ring/50",
        isCustom && SELECTED_OUTLINE
      )}
      style={{
        background: isCustom ? value : "conic-gradient(from 180deg, #f87171, #facc15, #4ade80, #60a5fa, #c084fc, #f87171)",
      }}
    >
      {!isCustom && <Pipette className="size-4 text-white drop-shadow" />}
      <input
        type="color"
        aria-label="Custom colour"
        className="absolute inset-0 cursor-pointer opacity-0"
        value={isCustom ? value : "#6d28d9"}
        onChange={(e) => editor.setMockup({ background: e.target.value }, false)}
        onBlur={() => editor.commit()}
      />
    </label>
  )
}

export function MockupPanel() {
  const m = useEditor((s) => s.doc.mockup)

  return (
    <>
      <PanelSection title="Background">
        <div className="grid grid-cols-4 gap-2">
          {WALLPAPERS.map((w) => (
            <Swatch
              key={w.id}
              label={w.label}
              selected={m.background === w.id}
              background={backgroundCss(w.id)}
              onSelect={() => editor.setMockup({ background: w.id })}
            />
          ))}
        </div>
        <div className="grid grid-cols-5 gap-2">
          {SOLID_BACKGROUNDS.map((c) => (
            <Swatch
              key={c.value}
              label={c.label}
              selected={m.background === c.value}
              background={c.value}
              onSelect={() => editor.setMockup({ background: c.value })}
            />
          ))}
          <CustomColor value={m.background} />
        </div>
        <ScrubField
          label="Padding"
          value={m.padding}
          min={0}
          max={PADDING_MAX}
          step={8}
          onChange={(padding) => editor.setMockup({ padding }, false)}
          onCommit={() => editor.commit()}
        />
      </PanelSection>

      <PanelSection title="Frame">
        <div className="flex gap-2">
          {FRAMES.map((f) => (
            <PresetTile key={f.value} label={f.label} selected={m.device === f.value} onSelect={() => editor.setMockup({ device: f.value })}>
              {f.preview}
            </PresetTile>
          ))}
        </div>
        <ScrubField
          label="Radius"
          value={m.radius}
          min={0}
          max={RADIUS_MAX}
          step={4}
          onChange={(radius) => editor.setMockup({ radius }, false)}
          onCommit={() => editor.commit()}
        />
        {m.device === "border" && (
          <ScrubField
            label="Border"
            value={m.borderWidth}
            min={0}
            max={BORDER_WIDTH_MAX}
            onChange={(n) => editor.setMockup({ borderWidth: clampBorderWidth(n) }, false)}
            onCommit={() => editor.commit()}
          />
        )}
      </PanelSection>

      <PanelSection title="Shadow">
        <div className="flex gap-2">
          {SHADOW_OPTIONS.map((o) => (
            <PresetTile key={o.value} label={o.label} selected={m.shadow === o.value} onSelect={() => editor.setMockup({ shadow: o.value })}>
              <span className="h-6 w-8 rounded-sm bg-background" style={{ boxShadow: SHADOW_PREVIEW[o.value] }} />
            </PresetTile>
          ))}
        </div>
      </PanelSection>

      <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => editor.resetMockup()}>
        <RotateCcw />
        Back to original screenshot
      </Button>
    </>
  )
}
