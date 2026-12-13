#!/usr/bin/env node
/**
 * Snappd 8pt spacing guard.
 *
 * Rules (see DESIGN.md):
 *  - Spacing (padding, margin, gap, space-*, inset/top/right/bottom/left, translate)
 *    must be 0, 4px (the half-step) or a multiple of 8px.
 *      Tailwind units are 4px, so allowed numeric steps are 0, 1 and any even integer.
 *  - Sizes (h-, w-, size-, min-/max-) must sit on the 4pt grid (integer Tailwind steps),
 *    and interactive controls should use multiples of 8 (h-6, h-8, h-10…) by convention.
 *  - `px` (1px hairlines) and non-length arbitrary values (%, calc(), var()) are allowed.
 *  - Plain CSS: padding / margin / gap px values follow the same spacing rule.
 *
 * Usage: node scripts/check-spacing.mjs   (exit code 1 when violations are found)
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const ROOT = join(import.meta.dirname, "..")
const SCAN_DIRS = ["src"]
const EXT = /\.(tsx?|css)$/

const BOUNDARY_BEFORE = `(?:^|[\\s:"'\`!(])`
const BOUNDARY_AFTER = `(?=$|[\\s"'\`!)])`
const VALUE = `(\\d+(?:\\.\\d+)?|\\[[^\\]\\s]+\\]|px)`

const SPACING_RE = new RegExp(
  `${BOUNDARY_BEFORE}(-?)(p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|start|end|translate-[xy]|scroll-[mp][xytrblse]?)-${VALUE}${BOUNDARY_AFTER}`,
  "g"
)
const SIZE_RE = new RegExp(
  `${BOUNDARY_BEFORE}(-?)((?:min-|max-)?[hw]|size)-${VALUE}${BOUNDARY_AFTER}`,
  "g"
)
const CSS_SPACING_RE =
  /\b(padding(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|margin(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|gap|row-gap|column-gap)\s*:\s*([^;}{]+)/g

/** Arbitrary value → px, or null when it is not a plain length (%, calc, var…). */
function arbitraryToPx(v) {
  const inner = v.slice(1, -1)
  let m = inner.match(/^(-?\d+(?:\.\d+)?)px$/)
  if (m) return Math.abs(Number(m[1]))
  m = inner.match(/^(-?\d+(?:\.\d+)?)rem$/)
  if (m) return Math.abs(Number(m[1]) * 16)
  return null
}

const okSpacingPx = (px) => px === 0 || px === 4 || px % 8 === 0
const okSizePx = (px) => px % 4 === 0

function checkSpacing(value) {
  if (value === "px") return true
  if (value.startsWith("[")) {
    const px = arbitraryToPx(value)
    return px == null || okSpacingPx(px)
  }
  return okSpacingPx(Number(value) * 4)
}

function checkSize(value) {
  if (value === "px") return true
  if (value.startsWith("[")) {
    const px = arbitraryToPx(value)
    return px == null || okSizePx(px)
  }
  return okSizePx(Number(value) * 4)
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (EXT.test(name)) out.push(p)
  }
  return out
}

const problems = []
for (const dir of SCAN_DIRS) {
  for (const file of walk(join(ROOT, dir))) {
    const lines = readFileSync(file, "utf8").split("\n")
    const rel = relative(ROOT, file)
    lines.forEach((line, i) => {
      if (line.includes("spacing-ignore")) return
      if (file.endsWith(".css")) {
        for (const m of line.matchAll(CSS_SPACING_RE)) {
          for (const px of m[2].matchAll(/(-?\d+(?:\.\d+)?)px/g)) {
            const n = Math.abs(Number(px[1]))
            if (!okSpacingPx(n)) problems.push(`${rel}:${i + 1}  ${m[1]}: ${px[0]}`)
          }
        }
      }
      for (const m of line.matchAll(SPACING_RE)) {
        if (!checkSpacing(m[3])) problems.push(`${rel}:${i + 1}  ${m[1]}${m[2]}-${m[3]}  (spacing)`)
      }
      for (const m of line.matchAll(SIZE_RE)) {
        if (!checkSize(m[3])) problems.push(`${rel}:${i + 1}  ${m[1]}${m[2]}-${m[3]}  (size)`)
      }
    })
  }
}

if (problems.length) {
  console.error(`✖ 8pt spacing check: ${problems.length} violation(s)\n`)
  for (const p of problems) console.error("  " + p)
  console.error(
    "\nAllowed spacing: 0, 4px, or multiples of 8px (Tailwind steps 0, 1, 2, 4, 6, 8…)." +
      "\nAllowed sizes: 4pt grid (integer steps). Add `spacing-ignore` on a line to opt out."
  )
  process.exit(1)
}
console.log("✔ 8pt spacing check passed")
