import { Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { space } from "@/lib/spacing"
import { editor, useEditor } from "../editor"

/** Delete button pinned to the top-right corner of the hovered / selected blur region. */
export function BlurTrash() {
  const tool = useEditor((s) => s.tool)
  const hovered = useEditor((s) => s.hoveredBlurId)
  const selected = useEditor((s) => s.selectedBlurId)
  const regions = useEditor((s) => s.doc.blurRegions)
  const base = useEditor((s) => s.base)
  const vs = useEditor((s) => s.viewScale)

  const id = hovered ?? selected
  const region = regions.find((r) => r.id === id)
  if (tool !== "blur" || !region || !base) return null

  const size = space(4)
  return (
    <Button
      data-blur-trash
      type="button"
      variant="outline"
      size="icon-sm"
      aria-label="Delete blur region"
      className="absolute z-20 text-destructive shadow-sm hover:text-destructive"
      style={{
        left: (region.x + region.w + base.originX) * vs - size / 2,
        top: (region.y + base.originY) * vs - size / 2,
      }}
      onPointerLeave={(e) => {
        const to = e.relatedTarget
        if (!(to instanceof HTMLCanvasElement)) editor.setHoveredBlur(null)
      }}
      onClick={() => editor.removeBlur(region.id)}
    >
      <Trash2 />
    </Button>
  )
}
