import { Fragment, useLayoutEffect, useRef, useState } from "react"
import { ChevronDown, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { CATEGORY_OPTIONS, categoryColor, categoryLabel } from "../constants"
import { editor } from "../editor"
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

export function AnnotationCard({ annotation: a, placement, originX, originY, viewScale, uiScale, editing }: Props) {
  const ref = useRef<HTMLDivElement>(null)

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

  const left = (a.pinX + originX + (placement?.dx ?? 0)) * viewScale
  const top = (a.pinY + originY + (placement?.dy ?? 0)) * viewScale
  // Cards zoom with the screenshot (what you see is what you export). While editing,
  // never draw smaller than 1:1 so the text stays comfortable to type.
  const scale = viewScale * uiScale
  const shown = editing ? Math.max(1, scale) : scale

  return (
    <div
      ref={ref}
      data-annotation-id={a.id}
      className={cn(
        "pointer-events-auto absolute z-10 flex flex-col gap-2 rounded-xl border bg-card p-4 text-card-foreground shadow-md",
        editing ? "w-64" : "w-max max-w-80 min-w-44 cursor-pointer transition-colors hover:border-ring/50"
      )}
      style={{
        left,
        top,
        visibility: placement ? "visible" : "hidden",
        transform: `scale(${shown})`,
        transformOrigin: "top left",
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        if (!editing) editor.startEditing(a.id)
      }}
    >
      <div className="flex items-center gap-2">
        <CategoryMenu annotation={a} />
        {editing && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                className="ml-auto text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
        )}
      </div>
      {editing ? (
        <CardEditor annotation={a} />
      ) : (
        <p className="text-sm leading-5 break-words whitespace-pre-wrap">{a.text}</p>
      )}
    </div>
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
        {a.saved && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => editor.deleteAnnotation(a.id)}>
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Mounted only while editing, so the draft starts from the saved text each time. */
function CardEditor({ annotation: a }: { annotation: Annotation }) {
  const [text, setText] = useState(a.text)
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
          disabled={!text.trim()}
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
