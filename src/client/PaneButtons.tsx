/**
 * The pane-header affordances registered into the core's own
 * `conversation.session.header.utilities` list: split horizontal, fullscreen
 * and close — the right-aligned utility group, immediately left of the
 * right-sidebar expand control (the corner seat). They reuse that control's
 * compact 28px button face (see .headerButton). They operate the ONE shared
 * pane tree through the plugin's injected store.
 */
import { useSyncExternalStore } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { PaneWorkspaceInjected } from './PaneWorkspace.tsx'
import { allLeaves, type PaneLayoutState } from './pane-layout-store.ts'
import { mainSessionIdOf } from './session-model.ts'
import { IconClose16, IconFullscreen16, IconFullscreenExit16, IconSplitHorizontal16, IconSplitVertical16 } from './icons.tsx'
import css from './PaneWorkspace.module.css'

/** Full composed props: session header utility kit + shared inject + locale. */
export type PaneHeaderActionProps =
  & PropsRuntime<'conversation.session.header.utilities'>
  & InjectFace<PaneWorkspaceInjected>
  & PropsLocale<'panes'>

/** Subscribe one header button to the shared pane tree. */
function usePaneState(paneStore: PaneWorkspaceInjected['paneStore']): PaneLayoutState {
  return useSyncExternalStore(
    listener => paneStore.subscribe(listener),
    () => paneStore.getSnapshot(),
  )
}

function focusedPaneId(state: PaneLayoutState): string | undefined {
  return state.focusedPaneId ?? allLeaves(state.root)[0]?.id
}

/** Split the focused pane left | right. The one split entry. */
export function SplitPaneButton({ paneStore, paneActions, useSessions, startNewSession, t }: PaneHeaderActionProps) {
  const state = usePaneState(paneStore)
  const main = useSessions(mainSessionIdOf)
  return (
    <button
      type="button"
      className={css.headerButton}
      aria-label={t('pane.split.horizontal')}
      title={t('pane.split.horizontal')}
      onClick={() => {
        const paneId = focusedPaneId(state)
        if (paneId === undefined) return
        paneActions.splitPane(paneId, 'horizontal', state.root.type === 'leaf' ? (main ?? null) : null)
        startNewSession()
      }}
    >
      <IconSplitHorizontal16 />
    </button>
  )
}

/** Split the focused pane top over bottom: the same glyph rotated 90 degrees. */
export function SplitVerticalButton({ paneStore, paneActions, useSessions, startNewSession, t }: PaneHeaderActionProps) {
  const state = usePaneState(paneStore)
  const main = useSessions(mainSessionIdOf)
  // Before split mode only ONE split entry is shown (SplitPaneButton).
  if (state.root.type === 'leaf') return null
  return (
    <button
      type="button"
      className={css.headerButton}
      aria-label={t('pane.split.vertical')}
      title={t('pane.split.vertical')}
      onClick={() => {
        const paneId = focusedPaneId(state)
        if (paneId === undefined) return
        paneActions.splitPane(paneId, 'vertical', state.root.type === 'leaf' ? (main ?? null) : null)
        startNewSession()
      }}
    >
      <IconSplitVertical16 />
    </button>
  )
}

/** Show the focused pane alone while the split tree stays intact. */
export function FullscreenPaneButton({ paneStore, paneActions, t }: PaneHeaderActionProps) {
  const state = usePaneState(paneStore)
  if (state.root.type === 'leaf') return null
  const paneId = focusedPaneId(state)
  if (paneId === undefined) return null
  const full = state.fullscreenPaneId === paneId
  const label = full ? t('pane.fullscreen.exit') : t('pane.fullscreen')
  return (
    <button
      type="button"
      className={css.headerButton}
      aria-label={label}
      title={label}
      aria-pressed={full}
      onClick={() => { paneActions.toggleFullscreen(paneId) }}
    >
      {full ? <IconFullscreenExit16 /> : <IconFullscreen16 />}
    </button>
  )
}

/** Close the focused pane (no-op on a single pane). */
export function ClosePaneButton({ paneStore, paneActions, t }: PaneHeaderActionProps) {
  const state = usePaneState(paneStore)
  if (state.root.type === 'leaf') return null
  const paneId = focusedPaneId(state)
  if (paneId === undefined) return null
  return (
    <button
      type="button"
      className={css.headerButton}
      aria-label={t('pane.close')}
      title={t('pane.close')}
      onClick={() => { paneActions.closePane(paneId) }}
    >
      <IconClose16 />
    </button>
  )
}