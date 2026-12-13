import { RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Slider } from "@/components/ui/slider"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import {
  BACKGROUND_OPTIONS,
  BLUR_MAX,
  BLUR_MIN,
  BORDER_WIDTH_MAX,
  PADDING_OPTIONS,
  RADIUS_OPTIONS,
  SHADOW_OPTIONS,
} from "../constants"
import { editor, useEditor } from "../editor"
import { clampBorderWidth } from "../render"
import type { Device, Shadow } from "../types"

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

/** Selected state uses the Snappd violet tint, like the active tool. */
const optionItem =
  "flex-1 data-[state=on]:border-selected-border data-[state=on]:bg-selected data-[state=on]:text-selected-foreground"

function Options<T extends string | number>({
  value,
  options,
  onChange,
  size = "sm",
  label,
}: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
  size?: "sm" | "default"
  label: string
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size={size}
      aria-label={label}
      className="w-full"
      value={String(value)}
      onValueChange={(v) => {
        if (!v) return
        const match = options.find((o) => String(o.value) === v)
        if (match) onChange(match.value)
      }}
    >
      {options.map((o) => (
        <ToggleGroupItem key={String(o.value)} value={String(o.value)} className={optionItem}>
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** Slider + numeric input. Dragging previews live; history is written once on release. */
function RangeField({
  id,
  value,
  min,
  max,
  onPreview,
  onCommit,
}: {
  id: string
  value: number
  min: number
  max: number
  onPreview: (n: number) => void
  onCommit: () => void
}) {
  return (
    <div className="flex items-center gap-2">
      <Slider
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={([n]) => onPreview(n)}
        onValueCommit={onCommit}
        className="flex-1"
        aria-label={id}
      />
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        value={value}
        className="h-8 w-16 text-center md:text-sm"
        onChange={(e) => {
          if (e.target.value !== "") onPreview(e.target.valueAsNumber)
        }}
        onBlur={onCommit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur()
        }}
      />
      <span className="text-xs text-muted-foreground">px</span>
    </div>
  )
}

/* ——— Panels ——— */

export function SelectPanel() {
  return <Hint>Neutral mode: look around the screenshot without adding pins or regions.</Hint>
}

export function AnnotatePanel() {
  return (
    <div className="flex flex-col gap-2">
      <Hint>Click to drop a pin and add a note. Drag to highlight an area.</Hint>
      <Hint className="flex items-center gap-1">
        <Kbd>↵</Kbd> save <span className="px-1">·</span> <Kbd>⇧</Kbd>
        <Kbd>↵</Kbd> new line <span className="px-1">·</span> <Kbd>Esc</Kbd> cancel
      </Hint>
    </div>
  )
}

export function BlurPanel() {
  const intensity = useEditor((s) => s.doc.blurIntensity)
  return (
    <>
      <Section label="Intensity" htmlFor="blur-intensity">
        <RangeField
          id="blur-intensity"
          value={intensity}
          min={BLUR_MIN}
          max={BLUR_MAX}
          onPreview={(n) => editor.setBlurIntensity(n, false)}
          onCommit={() => editor.commit()}
        />
      </Section>
      <Hint>
        Drag to create a blur region. Hover to move or resize. <Kbd>Del</Kbd> removes the selected region.
      </Hint>
    </>
  )
}

export function MeasurePanel() {
  return (
    <Hint>
      Hover to inspect regions. Click to pin element A, then B to see the spacing. <Kbd>Esc</Kbd> resets.
    </Hint>
  )
}

const DEVICE_OPTIONS: { value: Device; label: string }[] = [
  { value: "none", label: "None" },
  { value: "browser", label: "Browser" },
  { value: "border", label: "Border" },
]

export function MockupPanel() {
  const m = useEditor((s) => s.doc.mockup)

  return (
    <>
      <Section label="Device frame">
        <Options
          label="Device frame"
          size="default"
          value={m.device}
          options={DEVICE_OPTIONS}
          onChange={(device) => editor.setMockup({ device })}
        />
      </Section>

      {m.device !== "none" && (
        <>
          <Separator />
          <Section label="Corner radius">
            <Options label="Corner radius" value={m.radius} options={RADIUS_OPTIONS} onChange={(radius) => editor.setMockup({ radius })} />
          </Section>
          {m.device === "border" && (
            <Section label="Border width" htmlFor="mockup-border-width">
              <RangeField
                id="mockup-border-width"
                value={m.borderWidth}
                min={0}
                max={BORDER_WIDTH_MAX}
                onPreview={(n) => editor.setMockup({ borderWidth: clampBorderWidth(Math.round(n)) }, false)}
                onCommit={() => editor.commit()}
              />
            </Section>
          )}
          <Section label="Shadow">
            <Options<Shadow>
              label="Shadow"
              value={m.shadow}
              options={SHADOW_OPTIONS}
              onChange={(shadow) => editor.setMockup({ shadow })}
            />
          </Section>
        </>
      )}

      <Separator />

      <Section label="Background">
        <ToggleGroup
          type="single"
          aria-label="Background"
          spacing={2}
          value={m.background}
          onValueChange={(background) => background && editor.setMockup({ background })}
          className="flex-wrap"
        >
          {BACKGROUND_OPTIONS.map((bg) => (
            <ToggleGroupItem
              key={bg.value}
              value={bg.value}
              aria-label={bg.label}
              title={bg.label}
              className="size-8 min-w-8 rounded-full p-0 ring-1 ring-foreground/10 hover:opacity-90 data-[state=on]:ring-2 data-[state=on]:ring-primary data-[state=on]:ring-offset-2 data-[state=on]:ring-offset-popover"
              style={{ background: bg.css }}
            />
          ))}
        </ToggleGroup>
      </Section>

      <Section label="Padding">
        <Options label="Padding" value={m.padding} options={PADDING_OPTIONS} onChange={(padding) => editor.setMockup({ padding })} />
      </Section>

      <Button variant="outline" size="sm" className="w-full" onClick={() => editor.resetMockup()}>
        <RotateCcw />
        Reset
      </Button>
    </>
  )
}
