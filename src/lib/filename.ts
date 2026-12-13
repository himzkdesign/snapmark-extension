export function defaultExportFilename(date = new Date()): string {
  const month = date.toLocaleString("en-US", { month: "long" })
  return `Screenshot – ${month} ${date.getDate()}`
}

export function sanitizeFilename(name: string | undefined): string {
  const trimmed = (name ?? "").trim() || defaultExportFilename()
  return (
    trimmed
      // eslint-disable-next-line no-control-regex
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || "Screenshot"
  )
}
