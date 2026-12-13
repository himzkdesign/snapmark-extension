import logoUrl from "@/assets/logo.svg"
import { cn } from "@/lib/utils"

/** Snappd app mark: crop corners with a pair of eyes on a dark squircle. */
export function Logo({ className }: { className?: string }) {
  return <img src={logoUrl} alt="" aria-hidden className={cn("size-8 shrink-0 select-none", className)} draggable={false} />
}
