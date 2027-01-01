/**
 * dsh-split-panes — a native multi-pane split view for the main conversation
 * area. The plugin owns exactly one thing: a split tree of panes.
 *
 * Everything a pane shows is the core's own Conversation:
 *   - the framework's `SessionProvider` seat binds a subtree to an explicit
 *     SessionReference (ctx.sessions.retain), so a pane renders a real Session
 *     instead of the one global current binding;
 *   - the core's `main.conversation` slot renders the whole original
 *     conversation page (ConversationRoot → ConversationMainPanel: header,
 *     view tabs, content, composer, hero) for that binding.
 *
 * No vendored renderer, no synthetic SlotRendererHost, no store sharing.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import { createPaneLayoutStore, focusedLeafOf, focusedPaneIdOf, type PaneLayoutActions, type PaneLayoutState, type PaneStoreInstance } from './pane-layout-store.ts'
import { PaneWorkspace, type PaneWorkspaceInjected } from './PaneWorkspace.tsx'
import { ClosePaneButton, FullscreenPaneButton, SplitPaneButton, SplitVerticalButton } from './PaneButtons.tsx'
import { en, zh, type PaneKey } from './locales.ts'
import { mainSessionIdOf } from './session-model.ts'

/**
 * Close one pane, then hand the main view to the newly focused pane's Session.
 * The pointerdown that preceded the close made the CLOSED pane's Session the
 * main view (sidebar highlight), so re-select the remaining focused pane's.
 */
export function closePaneWithSync(
  paneStore: PaneStoreInstance,
  paneActions: PaneLayoutActions,
  openSession: (sessionId: SessionId) => void,
  paneId: string,
): void {
  paneActions.closePane(paneId)
  const next = paneStore.getSnapshot()
  const focused = focusedLeafOf(next)
  if (focused?.sessionId != null) openSession(focused.sessionId)
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Pane chrome and split-pane copy. */
    panes: PaneKey
  }
}

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    /** Split panes retain the Sessions they show and follow their conversation. */
    splitPanes: unknown
  }
}

/** Dictionary namespace owned by this plugin (pane chrome copy). */
const NS = 'panes'

/** Priority of the `main` keyed slot's `conversation` cell: lowest wins. */
const TAKEOVER_PRIORITY = -1

/** Services required by the panes plugin. */
export const inject = ['slots', 'locale', 'sessions', 'uiSession']

/**
 * Register the pane workspace as the `main` keyed slot's `conversation`
 * occupant (priority -1 shadows ui-conversation's ConversationPanel), plus the
 * Session-bound pane Conversation body and the global split shortcuts.
 * @param ctx - Client root context.
 */
export function apply(ctx: ClientContext): void {
  // Pre-1.0.3 builds injected CSS as manual <style data-plugin-css> tags that
  // DSH's DocumentStyles never owned, so they survived HMR with stale rules.
  // Styles now ride module meta.stylesheets; drop any legacy tags on load.
  if (typeof document !== 'undefined') {
    for (const tag of document.querySelectorAll('style[data-plugin-css^="@dsh-external/dsh-split-panes/"]')) tag.remove()
  }

  const paneStore = createPaneLayoutStore().create()
  const paneActions = paneStore.actions
  const paneTree = (): PaneLayoutState => paneStore.getSnapshot()

  const openSession = (sessionId: SessionId): void => {
    ctx.get('uiWorkspace')?.openSession(sessionId)
  }
  const retainSession = (sessionId: SessionId): SessionReference =>
    ctx.sessions.retain(sessionId, { source: 'splitPanes', facets: { conversation: true } })

  const startNewSession = (): void => {
    ctx.get('uiWorkspace')?.startSession()
  }
  // Close a pane; the just-closed pane's Session was made the main view by the
  // pointerdown, so after the close put the main view on the new focused leaf.
  const closePane = (paneId: string): void => closePaneWithSync(paneStore, paneActions, openSession, paneId)
  const operations: PaneWorkspaceInjected = { openSession, paneStore, paneActions, retainSession, startNewSession, closePane }
  const injectOperations = (): PaneWorkspaceInjected => operations

  const splitFocused = (direction: 'horizontal' | 'vertical'): void => {
    const state = paneTree()
    const paneId = focusedPaneIdOf(state)
    if (paneId === undefined) return
    // Splitting anchors the main-view Session on a single pane; inside the
    // split tree the original pane keeps its own nature.
    const anchor = state.root.type === 'leaf' ? (mainSessionIdOf(ctx.sessions.list.getSnapshot()) ?? null) : null
    paneActions.splitPane(paneId, direction, anchor)
    startNewSession()
  }
  const closeFocused = (): void => {
    const state = paneTree()
    if (state.root.type === 'leaf') return
    const paneId = focusedPaneIdOf(state)
    if (paneId !== undefined) closePane(paneId)
  }
  const toggleFullscreen = (): void => {
    const state = paneTree()
    const paneId = focusedPaneIdOf(state)
    if (paneId !== undefined) paneActions.toggleFullscreen(paneId)
  }

  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-panes: dictionaries')

  // The main-panel occupant. `main` is a keyed root slot; the reserved key
  // `conversation` hosts the official ConversationPanel. Shadow it at
  // priority -1 to make the pane workspace the default main panel. The entry
  // starts with an empty children table; below it borrows the core's
  // `main.conversation` outlet for each pane.

  ctx.slots.register({
    name: 'main',
    key: 'conversation',
    priority: TAKEOVER_PRIORITY,
    locale: NS,
    children: {},
    inject: injectOperations,
  } as never, PaneWorkspace as never)

  // Borrow the core's `main.conversation` render authorization for the pane
  // workspace entry: the slot is already declared by ui-conversation's
  // ConversationPanel entry (SlotCore allows one declaration per key), so a
  // normal child declaration would throw. Adding the declared key to this
  // entry's children table lets the whole stock conversation page
  // (ConversationRoot → ConversationMainPanel) render through the normal
  // outlet under each pane's SessionProvider binding.
  type BorrowedEntry = { component?: unknown; children?: Record<string, unknown> }
  const mainEntry = ctx.slots.entries('main')
    .find(entry => (entry as unknown as BorrowedEntry).component === PaneWorkspace) as unknown as BorrowedEntry | undefined
  if (mainEntry !== undefined) {
    const children: Record<string, unknown> = {
      ...mainEntry.children,
      'main.conversation': { kind: 'single', scope: 'session-maybe' },
    }
    mainEntry.children = children
    // SlotCore releases every key in entry.children when the entry is
    // disposed. 'main.conversation' is declared by ui-conversation, so drop
    // our borrowed copy first: effects dispose in reverse registration order,
    // which runs this cleanup before the slot registration's own disposer.
    // Without it an HMR reload / plugin disable would wipe the stock
    // declaration and all entries, and the page could not come back until
    // the Host restarted.
    ctx.effect(() => () => {
      delete children['main.conversation']
    }, 'ui-panes: release borrowed main.conversation')
  }

  // The split / fullscreen / close affordances live in the core's own
  // session-header UTILITIES row — the right-aligned group right before the
  // right-sidebar expand control (the corner seat). Order 1000+ puts ours at
  // the end of that list, immediately left of it.
  ctx.slots.inject('conversation.session.header.utilities' as never, function* () {
    yield ctx.slots.register({
      name: 'conversation.session.header.utilities',
      id: 'panes-split',
      order: 1000,
      locale: NS,
      inject: injectOperations,
    } as never, SplitPaneButton as never)
    yield ctx.slots.register({
      name: 'conversation.session.header.utilities',
      id: 'panes-split-v',
      order: 1001,
      locale: NS,
      inject: injectOperations,
    } as never, SplitVerticalButton as never)
    yield ctx.slots.register({
      name: 'conversation.session.header.utilities',
      id: 'panes-fullscreen',
      order: 1002,
      locale: NS,
      inject: injectOperations,
    } as never, FullscreenPaneButton as never)
    yield ctx.slots.register({
      name: 'conversation.session.header.utilities',
      id: 'panes-close',
      order: 1003,
      locale: NS,
      inject: injectOperations,
    } as never, ClosePaneButton as never)
  })

  // Global split-pane shortcuts (mod+shift+arrows split, mod+shift+w close)
  // plus Escape leaving pane fullscreen. Editable targets are exempt: the
  // chords are text-selection shortcuts there.
  ctx.effect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && paneTree().fullscreenPaneId !== null) {
        event.preventDefault()
        toggleFullscreen()
        return
      }
      if (!(event.metaKey || event.ctrlKey) || !event.shiftKey) return
      const target = event.target as HTMLElement | null
      if (target !== null
        && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      switch (event.key) {
        case 'ArrowRight':
          event.preventDefault()
          splitFocused('horizontal')
          break
        case 'ArrowDown':
          event.preventDefault()
          splitFocused('vertical')
          break
        case 'w':
        case 'W':
          event.preventDefault()
          closeFocused()
          break
        default:
          return
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { window.removeEventListener('keydown', onKeyDown) }
  }, 'ui-panes: shortcuts')
}

export type { PaneWorkspaceProps, PaneWorkspaceInjected } from './PaneWorkspace.tsx'
export type { PaneKey } from './locales.ts'
export type { PaneLayoutState, PaneLeaf, PaneNode, PaneSplit } from './pane-layout-store.ts'