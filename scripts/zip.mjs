#!/usr/bin/env node
/**
 * Packages dist/ into snappd-<version>.zip for the Chrome Web Store.
 * Run via `npm run zip`, which builds first.
 */
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dirname, "..")
const dist = join(root, "dist")
const manifestPath = join(dist, "manifest.json")

if (!existsSync(manifestPath)) {
  console.error("✖ dist/manifest.json not found. Run `npm run build` first.")
  process.exit(1)
}

const { version } = JSON.parse(readFileSync(manifestPath, "utf8"))
const zipName = `snappd-${version}.zip`
const zipPath = join(root, zipName)
rmSync(zipPath, { force: true })

// Zip the *contents* of dist/ so manifest.json sits at the root of the archive.
execFileSync("zip", ["-r", "-q", "-X", zipPath, ".", "-x", "*.DS_Store", "-x", "*.map"], {
  cwd: dist,
  stdio: "inherit",
})

console.log(`✔ ${zipName} is ready to upload to the Chrome Web Store`)
