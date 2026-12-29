/**
 * PaneWorkspace — the plugin's occupant of the `main` keyed slot's
 * `conversation` cell (priority -1). It owns the split tree, focus routing and
 * drag & drop only — no conversation markup, no session data.
 *
 * Every pane renders the core's own `main.conversation` slot — the whole
 * original conversation page — under the framework's `SessionProvider` seat:
 * the pane's SessionReference (ctx.sessions.retain) is the scope binding. The
 * outlet is borrowed through this entry's children table (see index.ts). One
 * path covers both states — the single full-bleed pane is the tree with one leaf.
 *
 * FOCUS MODEL (OpenCode): the focused pane mirrors the main-view Session.
 *   - the main view selects the Session (Session Controller mainView retention);
 *     with one leaf the workspace just shows it — no routing at all;
 *   - clicking a pane focuses it and selects its Session as the main view;
 *   - clicking a side-bar Session binds the focused pane (other panes stay
 *     pinned); a Session drag onto a pane replaces it or splits to that side.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { DragEvent as ReactDragEvent, ReactNode } from 'react'
import type { InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import { IconFullscreen16, IconFullscreenExit16, IconSplitHorizontal16, IconSplitVertical16 } from './icons.tsx'
import type { PaneLayoutState, PaneLeaf, PaneStoreInstance, PaneLayoutActions } from './pane-layout-store.ts'
import { allLeaves, focusedPaneIdOf } from './pane-layout-store.ts'
import { SplitContainer } from './SplitContainer.tsx'
import { PaneIconButton } from './PaneButtons.tsx'
import { IconCloseFillRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { PaneDropOverlay, resolveDropZone, type DropZone, type PaneDropOverlayHandle } from './PaneDropOverlay.tsx'
import { blankSessionIdsOf, mainSessionIdOf } from './session-model.ts'
import { PaneContext } from './pane-context.ts'
import { usePaneState } from './use-pane-state.ts'
import css from './PaneWorkspace.module.css'

/** HTML5 data-transfer type the side-bar session rows carry. */
export const SESSION_DRAG_TYPE = 'application/x-dsh-session'

/**
 * The entry's inject face: the shared tree store plus the two facts only the
 * plugin root owns (session retention and main-view navigation).
 */
export interface PaneWorkspaceInjected {
  /** Select a Session as the main view (clicking a pane opens its Session). */
  openSession: (sessionId: SessionId) => void
  /** The ONE shared split-tree store instance. */
  paneStore: PaneStoreInstance
  /** The shared split tree's bound actions. */
  paneActions: PaneLayoutActions
  /** Retain a pane Session (a SessionReference with the conversation facet). */
  retainSession: (sessionId: SessionId) => SessionReference
  /** Start a new conversation in the main view (the sidebar's New Session). */
  startNewSession: () => void
  /** Close one pane and sync the main view to the newly focused pane's Session. */
  closePane: (paneId: string) => void
}

/** Full composed props: runtime (main panel, root scope) + child slot + inject + locale. */
export type PaneWorkspaceProps =
  & PropsRuntime<'main'>
  & PropsRenderSlots<'main.conversation'>
  & InjectFace<PaneWorkspaceInjected>
  & PropsLocale<'panes'>

/** The side-bar row behind a DOM event target, or null. */
function sessionRowOf(target: EventTarget | null): HTMLElement | null {
  const element = target as Element | null
  return element?.closest?.('[data-row-key^="session:"]') as HTMLElement | null
}

/** The session id a side-bar row stands for (data-row-key="session:<id>"). */
function sessionIdFromRow(row: HTMLElement): SessionId | null {
  const key = row.getAttribute('data-row-key') ?? ''
  return key.startsWith('session:') ? key.slice('session:'.length) as SessionId : null
}

/**
 * The blank/hero pane bar: the core hides its header chrome for a blank
 * Session (hideChrome) and renders none without a Session. These panes still
 * need the split entry: the same compact button face as the header utilities,
 * absolutely placed immediately LEFT of the right-sidebar expand control.
 */
function PaneHeader(props: {
  paneId: string
  split: boolean
  fullscreen: boolean
  current: SessionId | undefined
  actions: PaneLayoutActions
  closePane: PaneWorkspaceProps['closePane']
  t: PaneWorkspaceProps['t']
}) {
  const { paneId, split, fullscreen, current, actions, closePane, t } = props
  return (
    <div className={css.heroHeader}>
      <div className={css.heroActions}>
        <PaneIconButton
          label={t('pane.split.horizontal')}
          onClick={() => { actions.splitPane(paneId, 'horizontal', split ? null : (current ?? null)) }}
        >
          <IconSplitHorizontal16 />
        </PaneIconButton>
        {split && (
          <PaneIconButton
            label={t('pane.split.vertical')}
            onClick={() => { actions.splitPane(paneId, 'vertical', split ? null : (current ?? null)) }}
          >
            <IconSplitVertical16 />
          </PaneIconButton>
        )}
        {split && (
          <PaneIconButton
            label={fullscreen ? t('pane.fullscreen.exit') : t('pane.fullscreen')}
            pressed={fullscreen}
            onClick={() => { actions.toggleFullscreen(paneId) }}
          >
            {fullscreen ? <IconFullscreenExit16 /> : <IconFullscreen16 />}
          </PaneIconButton>
        )}
        {split && (
          <PaneIconButton label={t('pane.close')} onClick={() => { closePane(paneId) }}>
            <IconCloseFillRegular size={14} />
          </PaneIconButton>
        )}
      </div>
    </div>
  )
}

/**
 * Retain a SessionReference for the lifetime of the pane session and hand it
 * to the SessionProvider seat. Undefined = the explicitly absent (hero) binding.
 */
function useSessionReference(
  retain: (sessionId: SessionId) => SessionReference,
  sessionId: SessionId | undefined,
): SessionReference | undefined {
  const [reference, setReference] = useState<SessionReference | undefined>(undefined)
  useEffect(() => {
    if (sessionId === undefined) {
      setReference(undefined)
      return
    }
    const held = retain(sessionId)
    setReference(held)
    return () => {
      held.release()
      setReference(current => current === held ? undefined : current)
    }
  }, [retain, sessionId])
  return reference !== undefined && reference.sessionId === sessionId ? reference : undefined
}

/** The SessionProvider-wrapped body of one leaf. */
function PaneLeafConversation(props: {
  paneId: string
  sessionId: SessionId | undefined
  SessionProvider: PaneWorkspaceProps['SessionProvider']
  renderSlot: PaneWorkspaceProps['renderSlot']
  retainSession: PaneWorkspaceProps['retainSession']
}): ReactNode {
  const { paneId, sessionId, SessionProvider, renderSlot, retainSession } = props
  const reference = useSessionReference(retainSession, sessionId)
  if (sessionId !== undefined && reference === undefined) return null
  return (
    <SessionProvider session={reference}>
      <PaneContext.Provider value={paneId}>
        {renderSlot('main.conversation', {})}
      </PaneContext.Provider>
    </SessionProvider>
  )
}

/**
 * Session drag & drop wiring for one pane (PiUI drop model): while a session is
 * dragged over the pane, a ref-driven overlay highlights the target zone —
 * CENTER replaces the pane's session, the four EDGE halves split to that side
 * with the dropped session landing in the NEW pane (focus follows the drop).
 */
function usePaneDrop(
  leaf: PaneLeaf,
  single: boolean,
  current: SessionId | undefined,
  actions: PaneLayoutActions,
  openSession: PaneWorkspaceProps['openSession'],
): {
  onDragOver: (event: ReactDragEvent<HTMLDivElement>) => void
  onDragLeave: (event: ReactDragEvent<HTMLDivElement>) => void
  onDrop: (event: ReactDragEvent<HTMLDivElement>) => void
  overlay: ReactNode
} {
  const overlayRef = useRef<PaneDropOverlayHandle>(null)
  const zoneRef = useRef<DropZone | null>(null)
  const writeZone = (zone: DropZone | null): void => {
    if (zoneRef.current === zone) return
    zoneRef.current = zone
    overlayRef.current?.setZone(zone)
  }
  const zoneAt = (event: ReactDragEvent<HTMLDivElement>): DropZone | null => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    return resolveDropZone((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
  }
  const onDragOver = (event: ReactDragEvent<HTMLDivElement>): void => {
    if (!Array.from(event.dataTransfer.types).includes(SESSION_DRAG_TYPE)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    writeZone(zoneAt(event))
  }
  const onDragLeave = (event: ReactDragEvent<HTMLDivElement>): void => {
    const related = event.relatedTarget as Node | null
    if (related !== null && event.currentTarget.contains(related)) return
    writeZone(null)
  }
  const onDrop = (event: ReactDragEvent<HTMLDivElement>): void => {
    const sessionId = event.dataTransfer.getData(SESSION_DRAG_TYPE)
    if (sessionId === '') return
    event.preventDefault()
    const zone = zoneAt(event)
    writeZone(null)
    if (zone === null) return
    if (zone === 'center') {
      if (single) {
        if (current !== sessionId) openSession(sessionId as SessionId)
      } else if (leaf.sessionId !== sessionId) {
        actions.setPaneSession(leaf.id, sessionId as SessionId)
        actions.focusPane(leaf.id)
        openSession(sessionId as SessionId)
      }
      return
    }
    const anchor: SessionId | null = single ? (current ?? null) : null
    actions.splitPaneToSide(leaf.id, zone, sessionId as SessionId, anchor)
    openSession(sessionId as SessionId)
  }
  return { onDragOver, onDragLeave, onDrop, overlay: <PaneDropOverlay ref={overlayRef} /> }
}

/** One split leaf: focus frame + pane header + the native Conversation body. */
function PaneFrame(props: {
  leaf: PaneLeaf
  focused: boolean
  fullscreen?: boolean | undefined
  current: SessionId | undefined
  blankIds: ReadonlySet<SessionId>
  SessionProvider: PaneWorkspaceProps['SessionProvider']
  renderSlot: PaneWorkspaceProps['renderSlot']
  retainSession: PaneWorkspaceProps['retainSession']
  actions: PaneLayoutActions
  openSession: PaneWorkspaceProps['openSession']
  closePane: PaneWorkspaceProps['closePane']
  t: PaneWorkspaceProps['t']
}) {
  const {
    leaf, focused, fullscreen = false, current, blankIds, SessionProvider, renderSlot, retainSession,
    actions, openSession, closePane, t,
  } = props
  const { onDragOver, onDragLeave, onDrop, overlay } = usePaneDrop(leaf, false, current, actions, openSession)
  // A blank Session hides the stock header chrome (core's hideChrome); a null
  // session has no Session header at all. Those panes get the pane's own bar.
  const needsOwnHeader = leaf.sessionId === null || blankIds.has(leaf.sessionId)
  return (
    <div
      className={fullscreen ? `${css.pane} ${css.paneFullscreen}` : css.pane}
      data-focused={focused || undefined}
      onPointerDown={() => {
        actions.focusPane(leaf.id)
        if (leaf.sessionId !== null) openSession(leaf.sessionId)
      }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {needsOwnHeader && (
        <PaneHeader
          paneId={leaf.id}
          split
          fullscreen={fullscreen}
          current={current}
          actions={actions}
          closePane={closePane}
          t={t}
        />
      )}
      <PaneLeafConversation
        paneId={leaf.id}
        sessionId={leaf.sessionId ?? undefined}
        SessionProvider={SessionProvider}
        renderSlot={renderSlot}
        retainSession={retainSession}
      />
      {overlay}
    </div>
  )
}

/** The single full-bleed surface: the main-view Session's Conversation. */
function SinglePane(props: {
  leaf: PaneLeaf
  current: SessionId | undefined
  blankIds: ReadonlySet<SessionId>
  SessionProvider: PaneWorkspaceProps['SessionProvider']
  renderSlot: PaneWorkspaceProps['renderSlot']
  retainSession: PaneWorkspaceProps['retainSession']
  actions: PaneLayoutActions
  openSession: PaneWorkspaceProps['openSession']
  closePane: PaneWorkspaceProps['closePane']
  t: PaneWorkspaceProps['t']
}) {
  const {
    leaf, current, blankIds, SessionProvider, renderSlot, retainSession, actions, openSession, closePane, t,
  } = props
  const { onDragOver, onDragLeave, onDrop, overlay } = usePaneDrop(leaf, true, current, actions, openSession)
  const needsOwnHeader = current === undefined || blankIds.has(current)
  return (
    <div className={css.singleSurface} onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      {needsOwnHeader && (
        <PaneHeader
          paneId={leaf.id}
          split={false}
          fullscreen={false}
          current={current}
          actions={actions}
          closePane={closePane}
          t={t}
        />
      )}
      <PaneLeafConversation
        paneId={leaf.id}
        sessionId={current}
        SessionProvider={SessionProvider}
        renderSlot={renderSlot}
        retainSession={retainSession}
      />
      {overlay}
    </div>
  )
}

/**
 * Render the conversation column: one full-bleed pane, or the split tree.
 * @param props - composed slot props (see PaneWorkspaceProps).
 * @returns the pane surface wrapping the native conversation.
 */
export function PaneWorkspace({
  useSessions, paneStore, paneActions, openSession, closePane, retainSession,
  SessionProvider, renderSlot, t,
}: PaneWorkspaceProps) {
  const state = usePaneState(paneStore)
  const mainSessionId = useSessions(mainSessionIdOf)
  const blankKey = useSessions(s => [...blankSessionIdsOf(s)].join(','))
  const blankIds = useMemo(() => new Set<SessionId>(blankKey === '' ? [] : blankKey.split(',') as SessionId[]), [blankKey])

  // Route the main-view selection to the focused pane: a side-bar click (or any
  // other selection writer) binds the focused pane while every other pane keeps
  // its pinned session. Idempotent: compares the focused pane to the selection.
  const stateRef = useRef(state)
  stateRef.current = state
  useEffect(() => {
    if (mainSessionId === undefined) return
    const tree = stateRef.current
    if (tree.root.type === 'leaf') return
    const paneId = focusedPaneIdOf(tree)
    if (paneId === undefined) return
    const focused = allLeaves(tree.root).find(leaf => leaf.id === paneId)
    if (focused === undefined || focused.sessionId === mainSessionId) return
    paneActions.setPaneSession(paneId, mainSessionId)
  }, [mainSessionId, paneActions])

  // A blank main-view Session is a reusable "new conversation": after a
  // split it may stay the same Session (startSession reuses its draft), so
  // bind the focused null pane to it directly.
  useEffect(() => {
    if (mainSessionId === undefined || !blankIds.has(mainSessionId)) return
    const tree = stateRef.current
    if (tree.root.type === 'leaf') return
    const paneId = focusedPaneIdOf(tree)
    if (paneId === undefined) return
    const focused = allLeaves(tree.root).find(leaf => leaf.id === paneId)
    if (focused !== undefined && focused.sessionId === null) paneActions.setPaneSession(paneId, mainSessionId)
  }, [mainSessionId, blankIds, state, paneActions])

  // Side-bar click channel: sessions.open() does not report a selection change
  // when the clicked session is ALREADY current, so bind the focused pane at
  // capture time (rows carry data-row-key="session:<id>").
  useEffect(() => {
    const onClick = (event: MouseEvent): void => {
      const row = sessionRowOf(event.target)
      if (row === null) return
      const tree = stateRef.current
      if (tree.root.type === 'leaf') return
      const sessionId = sessionIdFromRow(row)
      if (sessionId === null) return
      const paneId = focusedPaneIdOf(tree)
      if (paneId === undefined) return
      paneActions.setPaneSession(paneId, sessionId)
    }
    document.addEventListener('click', onClick, true)
    return () => { document.removeEventListener('click', onClick, true) }
  }, [paneActions])

  const root = state.root
  const fullscreenLeaf = state.fullscreenPaneId === null
    ? null
    : allLeaves(root).find(leaf => leaf.id === state.fullscreenPaneId) ?? null
  if (fullscreenLeaf !== null) {
    return (
      <div className={css.fullscreenHost}>
        <PaneFrame
          leaf={fullscreenLeaf}
          focused
          fullscreen
          current={mainSessionId}
          blankIds={blankIds}
          SessionProvider={SessionProvider}
          renderSlot={renderSlot}
          retainSession={retainSession}
          actions={paneActions}
          openSession={openSession}
          closePane={closePane}
          t={t}
        />
      </div>
    )
  }

  if (root.type === 'leaf') {
    return (
      <SinglePane
        leaf={root}
        current={mainSessionId}
        blankIds={blankIds}
        SessionProvider={SessionProvider}
        renderSlot={renderSlot}
        retainSession={retainSession}
        actions={paneActions}
        openSession={openSession}
          closePane={closePane}
        t={t}
      />
    )
  }

  return (
    <div className={css.host}>
      <SplitContainer
        node={root}
        dividerLabel={t('pane.split.divider')}
        onSetRatio={(splitId, ratio) => { paneActions.setRatio(splitId, ratio) }}
        renderLeaf={leaf => (
          <PaneFrame
            key={leaf.id}
            leaf={leaf}
            focused={state.focusedPaneId === leaf.id}
            current={mainSessionId}
            blankIds={blankIds}
            SessionProvider={SessionProvider}
            renderSlot={renderSlot}
            retainSession={retainSession}
            actions={paneActions}
            openSession={openSession}
          closePane={closePane}
            t={t}
          />
        )}
      />
    </div>
  )
}