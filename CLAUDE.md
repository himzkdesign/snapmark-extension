# Snappd — notes for Claude

Chrome extension (Manifest V3) built with React 19, Vite, Tailwind v4 and shadcn/ui. See `README.md` for architecture and `DESIGN.md` for the design system.

## Git workflow: commit and push automatically

The owner wants GitHub to always hold the latest working version. Do not wait to be asked.

- When a task is finished and `npm run build` passes, commit with a clear message and push.
- Small or medium changes (fixes, features, docs): commit and push straight to `main`.
- Big or risky changes (rewrites, broad behaviour changes): push to a new branch and open a pull request. Tell the owner it needs testing and merging.
- Don't push half-finished work in the middle of a task.
- Ask first before force-pushing, deleting branches, merging pull requests or rewriting history.
- Never commit `dist/`, `node_modules/`, `legacy/` or `*.zip` (they're gitignored).
- Say in the reply what was pushed and where.

`privacy-policy.html` is served by GitHub Pages from `main`, so changes to it go live as soon as they're pushed.

## Design rules

- Use shadcn/ui components (`npx shadcn@latest add <name>`), then bring their spacing onto the grid.
- 8pt spacing: padding, margin and gap must be 0, 4px or a multiple of 8px. Control heights are 24, 32, 40 or 48px. `npm run lint:spacing` enforces this and runs inside `npm run build`.
- Colors: shadcn neutral palette, with Snappd violet `#6d28d9` as `primary`.

## Commands

- `npm run dev`: rebuild `dist/` on every change; load `dist/` via `chrome://extensions`.
- `npm run build`: spacing check, typecheck, production build.
- `npm run lint`: ESLint.
- `npm run zip`: build and package `snappd-<version>.zip` for the Chrome Web Store. Increase the `version` in `public/manifest.json` before each store upload.
