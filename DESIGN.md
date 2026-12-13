# Snappd design system

## Components: shadcn/ui

Components come from [shadcn/ui](https://ui.shadcn.com) (`radix-nova` style, Lucide icons) and live in `src/components/ui`. Add new ones with the CLI:

```bash
npx shadcn@latest add <component>
npm run lint:spacing   # then bring its spacing onto the grid
```

The CLI copies the source into the repo, so a new component may use off-grid steps such as `px-2.5` or `gap-1.5`. Fix those before using it. The spacing check fails the build until you do.

Components used: Button, Input, Textarea, Slider, Toggle / ToggleGroup, DropdownMenu (category picker), Tooltip, Separator, Label, Kbd, Badge, Spinner, Sonner (toasts).

## Brand

**Logo:** a dark squircle with two crop corners and a pair of eyes, so the screenshot frame becomes a friendly face. The source is `src/assets/logo.svg`; use it in the UI through `<Logo />` (`src/components/Logo.tsx`). The toolbar icons in `public/icons` (16, 48 and 128px) are rendered from the same SVG. The 128px icon has 8px of transparent padding.

**Type:** Inter (`@fontsource-variable/inter`) for all UI text and for text drawn into exports. Geist Mono for numbers and code.

**Shape:** buttons are pills (`rounded-full`). Cards and the start panel use 16px or larger corners, menus 12px, and inputs and toggles 8px.

## Color

Monochrome on shadcn's warm "stone" neutrals: near-black ink on a warm off-white. The values follow ElevenLabs' measured palette. There is no hue accent; emphasis comes from solid ink.

| Token | Value | Use |
| --- | --- | --- |
| `background` | `#fdfcfc` | Page background |
| `card` / `popover` | `#ffffff` | Menus, note cards |
| `foreground` / `primary` | `#0c0a09` | Text, primary buttons, slider fill |
| `muted` / `secondary` / `accent` / `canvas` | `#f5f3f1` | Hover fills, secondary surfaces, workspace behind the screenshot |
| `muted-foreground` | `#777169` | Hints, labels, inactive tools |
| `border` / `input` | `#e7e5e4` | Dividers, field outlines |
| `ring` | `#a59f97` | Focus ring |
| `selected` / `selected-border` / `selected-foreground` | `#0c0a09` on `#fdfcfc` | Active tool, selected toggle options (solid ink) |

The popup and the annotator both use the light theme. A `.dark` theme is defined but not used yet.

**Selected tiles** (wallpaper and colour swatches, frame and shadow presets) all use the same style: a 2px ink outline with a 2px gap (`SELECTED_OUTLINE` in `controls.tsx`). The tile keeps its own fill.

On the canvas, selections (blur regions, drafts) use a two-tone dashed outline, white under ink, so they stay visible on light and dark screenshots. Annotation areas draw their outline just outside the area, so it never covers the content (solid when the area is under 16px). The open note's area gets white square handles with an ink border.

When a card has no room inside the canvas, the canvas grows a margin on that side: white around a plain screenshot, or more of the mockup background when a mockup is on.

Annotation category colors (UI green, Copy blue, Bug pink, Question orange) are content colors, defined in `src/annotator/constants.ts`.

## 8pt spacing

**Spacing** means padding, margin, gap, `space-*`, inset and offsets. It must be **0, 4px or a multiple of 8px**. Use 4px only in tight spots, such as the gap between an icon and its label, or a kbd chip's padding.

| Tailwind step | px | | Tailwind step | px |
| --- | --- | --- | --- | --- |
| `1` | 4 (half-step) | | `6` | 24 |
| `2` | 8 | | `8` | 32 |
| `4` | 16 | | `10` | 40 |

Not allowed: `0.5`, `1.5`, `2.5`, `3`, `3.5`, `5`, `7` and other odd steps.

**Control sizes:** 24 (`xs`), 32 (`sm`), 40 (`default`), 48 (`lg`). Icons are 16px, or 20px in the sidebar rail. Other sizes stay on the 4pt grid.

**App chrome:** top bar 56px. Below it, the workspace (`bg-dots`: warm canvas with a 16px dot grid) holds floating cards with 16px gaps: the tool rail (88px; each tool is a 40px icon tile with its label below, hover tints the tile, and a solid-ink highlight slides to the selected tile, whose label turns dark and bold), the canvas stage, and the inspector (288px, 56px header, 16px padding). The inspector is hidden, and the rail disabled, until an image is open. A floating zoom bar (− % + Fit) sits at the bottom of the stage.

**Inspector controls:** collapsible `PanelSection`s; `ScrubField` (a slider shaped like an input: label left, value right, the fill shows the value; drag, click or use the arrow keys) for numbers; `PresetTile` (a small visual preview with a caption) for frames and shadows; `Swatch` for wallpapers and colors. These live in `src/annotator/components/controls.tsx`.

**Motion:** keep it short and purposeful. Inspector content fades and slides in when the tool changes (300ms). The rail highlight springs to the active tool. Swatches scale up slightly on hover. The canvas fades and zooms in when it loads.

**Scale:** pins, note cards and mockup sizes (padding, radius, border, browser bar) are in UI px. They are multiplied by `uiScaleFor(shotWidth)` (2 for a 2560px Retina capture of a 1280px page), so annotations zoom with the image and the export looks the same at any zoom or window size.

**Canvas and export:** use `space()` and `HALF_STEP` from `src/lib/spacing.ts`. This covers pins (32px with a 40px ring), card padding (16px), the browser frame's toolbar (48px), mockup padding (24 / 48 / 80px) and shadow offsets.

Radii follow the same grid: `--radius` is 8px, and the scale runs 4 / 6 / 8 / 12 / 16 / 24 / 32.

### Enforcement

`npm run lint:spacing` (`scripts/check-spacing.mjs`) runs as part of `npm run build`. It scans `src/**/*.{ts,tsx,css}` for spacing utilities and CSS `padding` / `margin` / `gap` values that are off the grid. For a deliberate exception, put `spacing-ignore` on the same line.
