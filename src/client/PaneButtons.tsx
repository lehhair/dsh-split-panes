/**
 * The pane-header affordances registered into the core's own
 * `conversation.session.header.utilities` list: split horizontal, fullscreen
 * and close — the right-aligned utility group, immediately left of the
 * right-sidebar expand control (the corner seat). They reuse that control's
 * compact 28px button face (see .headerButton). They operate the ONE shared
 * pane tree through the plugin's injected store.
 */
import { useContext, type ReactNode } from 'react'
import { Button, IconCloseFillRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { PaneWorkspaceInjected } from './PaneWorkspace.tsx'
import { PaneContext } from './pane-context.ts'
import { mainSessionIdOf } from './session-model.ts'
import { usePaneState } from './use-pane-state.ts'
import { IconFullscreen16, IconFullscreenExit16, IconSplitHorizontal16, IconSplitVertical16 } from './icons.tsx'
import css from './PaneWorkspace.module.css'

/** One header icon button: the same compact Button + Tooltip the sidebar chrome uses. */
export function PaneIconButton(props: {
  label: string
  onClick: () => void
  pressed?: boolean | undefined
  children: ReactNode
}) {
  const { label, onClick, pressed, children } = props
  return (
    <Tooltip label={label} side="bottom" delayMs={500}>
      <Button
        size="sm"
        className={css.headerButton}
        style={{ width: 28, height: 28, padding: 0 }}
        aria-label={label}
        aria-pressed={pressed}
        onClick={onClick}
      >
        {children}
      </Button>
    </Tooltip>
  )
}

/** Full composed props: session header utility kit + shared inject + locale. */
export type PaneHeaderActionProps =
  & PropsRuntime<'conversation.session.header.utilities'>
  & InjectFace<PaneWorkspaceInjected>
  & PropsLocale<'panes'>

/** Split this pane left | right. The one split entry. */
export function SplitPaneButton({ paneStore, paneActions, useSessions, startNewSession, t }: PaneHeaderActionProps) {
  const state = usePaneState(paneStore)
  const paneId = useContext(PaneContext) ?? undefined
  const main = useSessions(mainSessionIdOf)
  return (
    <PaneIconButton
      label={t('pane.split.horizontal')}
      onClick={() => {
        if (paneId === undefined) return
        paneActions.splitPane(paneId, 'horizontal', state.root.type === 'leaf' ? (main ?? null) : null)
        startNewSession()
      }}
    >
      <IconSplitHorizontal16 />
    </PaneIconButton>
  )
}

/** Split this pane top over bottom: the same glyph rotated 90 degrees. */
export function SplitVerticalButton({ paneStore, paneActions, startNewSession, t }: PaneHeaderActionProps) {
  const state = usePaneState(paneStore)
  const paneId = useContext(PaneContext) ?? undefined
  // Before split mode only ONE split entry is shown (SplitPaneButton).
  if (state.root.type === 'leaf') return null
  return (
    <PaneIconButton
      label={t('pane.split.vertical')}
      onClick={() => {
        if (paneId === undefined) return
        paneActions.splitPane(paneId, 'vertical', null)
        startNewSession()
      }}
    >
      <IconSplitVertical16 />
    </PaneIconButton>
  )
}

/** Show this pane alone while the split tree stays intact. */
export function FullscreenPaneButton({ paneStore, paneActions, t }: PaneHeaderActionProps) {
  const state = usePaneState(paneStore)
  const paneId = useContext(PaneContext) ?? undefined
  if (state.root.type === 'leaf' || paneId === undefined) return null
  const full = state.fullscreenPaneId === paneId
  const label = full ? t('pane.fullscreen.exit') : t('pane.fullscreen')
  return (
    <PaneIconButton label={label} pressed={full} onClick={() => { paneActions.toggleFullscreen(paneId) }}>
      {full ? <IconFullscreenExit16 /> : <IconFullscreen16 />}
    </PaneIconButton>
  )
}

/** Close this pane (no-op on a single pane). */
export function ClosePaneButton({ paneStore, closePane, t }: PaneHeaderActionProps) {
  const state = usePaneState(paneStore)
  const paneId = useContext(PaneContext) ?? undefined
  if (state.root.type === 'leaf' || paneId === undefined) return null
  return (
    <PaneIconButton label={t('pane.close')} onClick={() => { closePane(paneId) }}>
      <IconCloseFillRegular size={14} />
    </PaneIconButton>
  )
}