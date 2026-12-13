# Snappd design system

## Components: shadcn/ui

Components come from [shadcn/ui](https://ui.shadcn.com) (`radix-nova` style, Lucide icons) and live in `src/components/ui`. Add new ones with the CLI:

```bash
npx shadcn@latest add <component>
npm run lint:spacing   # then bring its spacing onto the grid
```

The CLI copies the source into the repo, so a new component may use off-grid steps such as `px-2.5` or `gap-1.5`. Fix those before using it. The spacing check fails the build until you do.

Components used: Button, Input, Textarea, Slider, Toggle / ToggleGroup, HoverCard (tool flyouts), DropdownMenu (category picker), Tooltip, Separator, Label, Kbd, Badge, Spinner, Sonner (toasts).

## Color

shadcn's neutral palette, with Snappd violet as the brand color.

| Token | Use |
| --- | --- |
| `primary` | Snappd violet `#6d28d9`. Primary buttons, focus ring, slider fill |
| `selected` / `selected-border` / `selected-foreground` | Active tool, selected toggle options |
| `canvas` | Workspace behind the screenshot |
| `muted-foreground` | Hints, labels, inactive tools |

The popup uses the `.dark` theme. The annotator uses the light theme.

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

**App chrome:** top bar 56px, sidebar rail 88px, flyouts 256px wide (320px for Mockup) with 16px padding, workspace padding 40px.

**Canvas and export:** use `space()` and `HALF_STEP` from `src/lib/spacing.ts`. This covers pins (32px with a 40px ring), card padding (16px), the browser frame's toolbar (48px), mockup padding (24 / 48 / 80px) and shadow offsets.

Radii follow the same grid: `--radius` is 8px, and the scale runs 4 / 6 / 8 / 12 / 16 / 24 / 32.

### Enforcement

`npm run lint:spacing` (`scripts/check-spacing.mjs`) runs as part of `npm run build`. It scans `src/**/*.{ts,tsx,css}` for spacing utilities and CSS `padding` / `margin` / `gap` values that are off the grid. For a deliberate exception, put `spacing-ignore` on the same line.
