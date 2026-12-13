import { categoryColor } from "../constants"
import { editor, useEditor } from "../editor"
import { connectorEnd, connectorStart } from "../render"
import { AnnotationCard } from "./AnnotationCard"

/** Dotted pin→card connectors (SVG, CSS px) and the note cards. */
export function AnnotationLayer() {
  const annotations = useEditor((s) => s.doc.annotations)
  const placements = useEditor((s) => s.placements)
  const base = useEditor((s) => s.base)
  const vs = useEditor((s) => s.viewScale)
  const editingId = useEditor((s) => s.editingId)
  const u = useEditor((s) => s.uiScale)
  // Re-render when card sizes change so connectors track them.
  useEditor((s) => s.cardSizes)

  if (!base) return null

  return (
    <>
      <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
        {annotations.map((a) => {
          const p = placements[a.id]
          const r = editor.cardRect(a)
          if (!p || !r) return null
          const pinX = a.pinX + base.originX
          const pinY = a.pinY + base.originY
          const end = connectorEnd(p.side, pinX, pinY, r)
          const start = connectorStart(pinX, pinY, end, u)
          return (
            <line
              key={a.id}
              x1={start.x * vs}
              y1={start.y * vs}
              x2={end.x * vs}
              y2={end.y * vs}
              stroke={categoryColor(a.category)}
              strokeWidth={1.5}
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
          )
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0">
        {annotations.map((a) => (
          <AnnotationCard
            key={a.id}
            annotation={a}
            placement={placements[a.id]}
            originX={base.originX}
            originY={base.originY}
            viewScale={vs}
            uiScale={u}
            editing={editingId === a.id}
          />
        ))}
      </div>
    </>
  )
}
