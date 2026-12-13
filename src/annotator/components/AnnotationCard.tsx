import { Fragment, useLayoutEffect, useRef, useState } from "react"
import { ChevronDown, RotateCcw, SlidersHorizontal, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { CATEGORY_OPTIONS, categoryColor, categoryLabel, DRAG_THRESHOLD, PIN_RING_R } from "../constants"
import { editor } from "../editor"
import { sideToward } from "../layout"
import { cardProperties, hasContent, type CardProperty } from "../render"
import type { Annotation, CardPlacement, Category } from "../types"

interface Props {
  annotation: Annotation
  placement: CardPlacement | undefined
  originX: number
  originY: number
  viewScale: number
  /** Canvas px per UI px; the card is drawn at viewScale × uiScale so it zooms with the image. */
  uiScale: number
  editing: boolean
}

interface DragState {
  x: number
  y: number
  dragging: boolean
}

/** Elements inside the card that keep their own pointer behaviour (no card drag). */
const INTERACTIVE = 'button, textarea, input, label, a, [role="menuitem"]'

export function AnnotationCard({ annotation: a, placement, originX, originY, viewScale, uiScale, editing }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<DragState | null>(null)
  const justDragged = useRef(false)
  const [dragging, setDragging] = useState(false)

  // Report rendered size so the store can place the card and draw its connector.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const report = () => editor.reportCardSize(a.id, el.offsetWidth, el.offsetHeight)
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => {
      ro.disconnect()
      editor.forgetCard(a.id)
    }
  }, [a.id])

  const left = ((placement?.x ?? 0) + originX) * viewScale
  const top = ((placement?.y ?? 0) + originY) * viewScale
  // Cards zoom with the screenshot (what you see is what you export). While editing,
  // never draw smaller than 1:1 so the text stays comfortable to type.
  const scale = viewScale * uiScale
  const shown = editing ? Math.max(1, scale) : scale
  const props = cardProperties(a)

  // Drag the card to snap it to another side of its pin or area.
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.stopPropagation()
    if (e.button !== 0 || (e.target as Element).closest(INTERACTIVE)) return
    drag.current = { x: e.clientX, y: e.clientY, dragging: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d) return
    if (!d.dragging) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_THRESHOLD) return
      d.dragging = true
      setDragging(true)
      editor.beginDrag()
    }
    const layer = ref.current?.offsetParent
    if (!layer) return
    const box = layer.getBoundingClientRect()
    const x = (e.clientX - box.left) / viewScale - originX
    const y = (e.clientY - box.top) / viewScale - originY
    const anchor = a.rect ?? { x: a.pinX, y: a.pinY, w: 0, h: 0 }
    editor.setCardSide(a.id, sideToward(anchor, x, y, PIN_RING_R * uiScale), false)
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (!d?.dragging) return
    setDragging(false)
    justDragged.current = true
    editor.commit()
    editor.endDrag()
  }

  return (
    <div
      ref={ref}
      data-annotation-id={a.id}
      className={cn(
        "pointer-events-auto absolute z-10 flex touch-none flex-col gap-2 rounded-xl border bg-card p-4 text-card-foreground shadow-md",
        editing ? "w-64 cursor-grab" : "w-max max-w-80 min-w-44 cursor-pointer transition-colors hover:border-ring/50",
        dragging && "cursor-grabbing border-ring shadow-lg"
      )}
      style={{
        left,
        top,
        visibility: placement ? "visible" : "hidden",
        transform: `scale(${shown})`,
        transformOrigin: "top left",
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={() => {
        if (justDragged.current) {
          justDragged.current = false
          return
        }
        if (!editing) editor.startEditing(a.id)
      }}
    >
      <div className="flex items-center gap-2">
        <CategoryMenu annotation={a} />
        {editing && (
          <div className="ml-auto flex items-center gap-1">
            <PropertyMenu annotation={a} />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label={a.saved ? "Delete note" : "Discard note"}
                  onClick={(e) => {
                    e.stopPropagation()
                    editor.deleteAnnotation(a.id)
                  }}
                >
                  <Trash2 />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">{a.saved ? "Delete note" : "Discard note"}</TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>
      {editing ? (
        <CardEditor annotation={a} />
      ) : (
        a.text && <p className="text-sm leading-5 break-words whitespace-pre-wrap">{a.text}</p>
      )}
      {props.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {props.map((p) =>
            editing && p.key === "color" ? (
              <ColorChip key={p.key} annotation={a} prop={p} />
            ) : (
              <Chip key={p.key} prop={p} />
            )
          )}
        </div>
      )}
    </div>
  )
}

/** One property: muted label, mono value, optional swatch. Mirrored by `drawCard` in render.ts. */
function Chip({ prop, className, ...rest }: { prop: CardProperty } & React.ComponentProps<"span">) {
  return (
    <span
      className={cn("inline-flex h-6 max-w-full items-center gap-1 rounded-full bg-muted px-2 text-xs whitespace-nowrap", className)}
      {...rest}
    >
      {prop.swatch && (
        <span className="size-3 shrink-0 rounded-full ring-1 ring-foreground/10" style={{ backgroundColor: prop.swatch }} />
      )}
      <span className="font-medium text-muted-foreground">{prop.label}</span>
      <span className="truncate font-mono">{prop.value}</span>
    </span>
  )
}

interface EyeDropperCtor {
  new (): { open: () => Promise<{ sRGBHex: string }> }
}

function toHexColor(value: string): string | null {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase()
  const m = value.match(/(\d+)\D+(\d+)\D+(\d+)/)
  if (!m) return null
  return "#" + m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("")
}

/** Colour chip while editing: click to pick a colour from the screen (or a colour input as a fallback). */
function ColorChip({ annotation: a, prop }: { annotation: Annotation; prop: CardProperty }) {
  const Dropper = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <label className="relative inline-flex max-w-full cursor-pointer rounded-full outline-none focus-within:ring-3 focus-within:ring-ring/50">
          <Chip prop={prop} className="transition-colors hover:bg-accent-foreground/10" />
          <input
            type="color"
            aria-label="Note colour"
            className="absolute inset-0 cursor-pointer opacity-0"
            value={a.color ?? "#000000"}
            onClick={(e) => {
              e.stopPropagation()
              if (!Dropper) return
              e.preventDefault()
              new Dropper()
                .open()
                .then((r) => {
                  const hex = toHexColor(r.sRGBHex)
                  if (hex) editor.setColor(a.id, hex)
                })
                .catch(() => {})
            }}
            onChange={(e) => editor.setColor(a.id, e.target.value)}
          />
        </label>
      </TooltipTrigger>
      <TooltipContent side="top">{Dropper ? "Pick a colour from the screen" : "Change colour"}</TooltipContent>
    </Tooltip>
  )
}

/** Add measurements to the card, like Figma's "+ Property". */
function PropertyMenu({ annotation: a }: { annotation: Annotation }) {
  return (
    <DropdownMenu modal={false}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground"
              aria-label="Properties"
              onClick={(e) => e.stopPropagation()}
            >
              <SlidersHorizontal />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="top">Properties</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="end"
        className="w-52"
        onClick={(e) => e.stopPropagation()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <DropdownMenuLabel className="text-xs text-muted-foreground">Show in card</DropdownMenuLabel>
        <DropdownMenuCheckboxItem
          checked={a.showSize && a.rect != null}
          disabled={!a.rect}
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={() => editor.toggleSize(a.id)}
        >
          <span className="flex flex-col">
            Size
            {!a.rect && <span className="text-xs text-muted-foreground">Drag to highlight an area</span>}
          </span>
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={a.color != null}
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={(on) => editor.setColor(a.id, on ? editor.sampleColor(a.id) : null)}
        >
          Color
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function CategoryMenu({ annotation: a }: { annotation: Annotation }) {
  const color = categoryColor(a.category)
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-6 max-w-full items-center gap-1 rounded-full px-2 text-xs font-medium text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          style={{ backgroundColor: color }}
          onClick={(e) => e.stopPropagation()}
        >
          <span className="truncate">{categoryLabel(a.category)}</span>
          <ChevronDown className="size-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-44"
        onClick={(e) => e.stopPropagation()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <DropdownMenuRadioGroup
          value={a.category}
          onValueChange={(v) => editor.setCategory(a.id, v as Category)}
        >
          {CATEGORY_OPTIONS.map((opt, i) => (
            <Fragment key={opt.value}>
              {i === 1 && <DropdownMenuSeparator />}
              <DropdownMenuRadioItem value={opt.value}>
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: opt.color }} />
                {opt.label}
              </DropdownMenuRadioItem>
            </Fragment>
          ))}
        </DropdownMenuRadioGroup>
        {(a.side || a.saved) && <DropdownMenuSeparator />}
        {a.side && (
          <DropdownMenuItem onSelect={() => editor.setCardSide(a.id, null)}>
            <RotateCcw />
            Reset card position
          </DropdownMenuItem>
        )}
        {a.saved && (
          <DropdownMenuItem variant="destructive" onSelect={() => editor.deleteAnnotation(a.id)}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Mounted only while editing, so the draft starts from the saved text each time. */
function CardEditor({ annotation: a }: { annotation: Annotation }) {
  const [text, setText] = useState(a.text)
  const canSave = hasContent({ ...a, text })
  return (
    <>
      <Textarea
        autoFocus
        rows={2}
        value={text}
        placeholder="Add a note…"
        aria-label={`Note for annotation ${a.id}`}
        className="min-h-12 resize-none rounded-none border-0 bg-transparent p-0 text-sm leading-5 shadow-none focus-visible:ring-0 md:text-sm dark:bg-transparent"
        onFocus={(e) => {
          const end = e.currentTarget.value.length
          e.currentTarget.setSelectionRange(end, end)
        }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault()
            editor.saveAnnotation(a.id, text)
          } else if (e.key === "Escape") {
            e.preventDefault()
            e.stopPropagation()
            editor.cancelEditing()
          }
        }}
      />
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="xs" onClick={(e) => { e.stopPropagation(); editor.cancelEditing() }}>
          Cancel
        </Button>
        <Button
          size="xs"
          disabled={!canSave}
          onClick={(e) => {
            e.stopPropagation()
            editor.saveAnnotation(a.id, text)
          }}
        >
          Save
          <Kbd className="h-4 min-w-4 bg-primary-foreground/15 text-primary-foreground">↵</Kbd>
        </Button>
      </div>
    </>
  )
}
