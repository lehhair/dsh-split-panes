/** The pane header glyphs (16px, stroke currentColor). */
import type { ReactNode } from 'react'

/**
 * The dockkit split control glyph (dsh-client-ui-dockkit TabPanel SplitGlyph):
 * the pane frame with its center divider. The vertical split rotates the same
 * glyph 90 degrees.
 */
function SplitGlyph({ rotated = false }: { rotated?: boolean }): ReactNode {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={rotated ? { transform: 'rotate(90deg)' } : undefined}>
      <path d="M13.5 1.5H2.5C1.94772 1.5 1.5 1.94772 1.5 2.5V13.5C1.5 14.0523 1.94772 14.5 2.5 14.5H13.5C14.0523 14.5 14.5 14.0523 14.5 13.5V2.5C14.5 1.94772 14.0523 1.5 13.5 1.5Z" stroke="currentColor" />
      <path d="M8 1.5V14.5" stroke="currentColor" />
    </svg>
  )
}

/** Split the pane side by side (the dockkit split control glyph). */
export function IconSplitHorizontal16(): ReactNode {
  return <SplitGlyph />
}

/** Split the pane top over bottom (the same glyph, rotated 90 degrees). */
export function IconSplitVertical16(): ReactNode {
  return <SplitGlyph rotated />
}

/** Expand-to-viewport glyph — verbatim from ui-sidebar-right SidebarRight.tsx FullscreenGlyph. */
export function IconFullscreen16(): ReactNode {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2.33203 10.4054V13.1681C2.33229 13.444 2.55605 13.6681 2.83203 13.6681H5.49512V14.6681H2.83203C2.00376 14.6681 1.33229 13.9963 1.33203 13.1681V10.4054H2.33203ZM14.6689 13.1681C14.6687 13.996 13.9968 14.6676 13.1689 14.6681H10.4951V13.6681H13.1689C13.4445 13.6676 13.6687 13.4437 13.6689 13.1681V10.4054H14.6689V13.1681ZM13.1689 1.33118C13.9969 1.33163 14.6688 2.00315 14.6689 2.83118V5.4054H13.6689V2.83118C13.6688 2.55544 13.4446 2.33162 13.1689 2.33118H10.4951V1.33118H13.1689ZM5.49512 2.33118H2.83203C2.55598 2.33118 2.33218 2.55516 2.33203 2.83118V5.4054H1.33203V2.83118C1.33218 2.00288 2.00369 1.33118 2.83203 1.33118H5.49512V2.33118Z" fill="currentColor" />
    </svg>
  )
}

/** Restore-from-fullscreen glyph — verbatim from ui-sidebar-right SidebarRight.tsx ExitFullscreenGlyph. */
export function IconFullscreenExit16(): ReactNode {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M9 2.5V6C9 6.26522 9.10536 6.51957 9.29289 6.70711C9.48043 6.89464 9.73478 7 10 7H13.5" stroke="currentColor" />
      <path d="M7 13.5V10C7 9.73478 6.89464 9.48043 6.70711 9.29289C6.51957 9.10536 6.26522 9 6 9H2.5" stroke="currentColor" />
    </svg>
  )
}

/** Tab-close glyph — the dockkit tab close button's IconCloseFillRegular (close-fill artwork). */
export function IconClose16(): ReactNode {
  return (
    <svg width="14" height="14" viewBox="1 1 14 14" fill="none" aria-hidden="true">
      <path d="M3.5 3.5L12.5 12.5" stroke="currentColor" />
      <path d="M12.5 3.5L3.5 12.5" stroke="currentColor" />
    </svg>
  )
}
