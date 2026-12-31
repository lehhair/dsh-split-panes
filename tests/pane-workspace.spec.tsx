// @vitest-environment jsdom
/** PaneWorkspace: the split tree surface — one pane renders the main-view
 * Session through the SessionProvider seat; splitting adds a hero pane; the
 * main-view selection routes to the focused pane; side-bar rows and session
 * drags assign panes. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { PaneWorkspaceProps } from '../src/client/PaneWorkspace.tsx'
import { createPaneLayoutStore, allLeaves } from '../src/client/pane-layout-store.ts'
import { PaneWorkspace, SESSION_DRAG_TYPE } from '../src/client/PaneWorkspace.tsx'
import { closePaneWithSync } from '../src/client/index.ts'
import { en } from '../src/client/locales.ts'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

const t = ((key: string) => (en as Record<string, string>)[key] ?? key) as never
const sid = (value: string): SessionId => value as SessionId

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()


})

function sessionRow(id: string, main: boolean) {
  return {
    id, displayTitle: id, running: false, blank: false, updatedAt: 1,
    retainedBy: main ? { mainView: 1 } : {},
  }
}

function listState(ids: string[], mainId: string | undefined) {
  return {
    ids: ids.map(sid),
    byId: Object.fromEntries(ids.map(id => [id, sessionRow(id, id === mainId)])),
    phase: 'ready',
    projectionsBySession: {},
  }
}

function mount(initialMain: string | undefined = 's1') {
  const store = createPaneLayoutStore().create()
  let main: string | undefined = initialMain
  const openSession = vi.fn()
  const retainSession = vi.fn((id: SessionId) => ({ sessionId: id, release: vi.fn(() => {}) }))

  const SessionProvider = ({ session, children }: { session?: { sessionId: string } | undefined; children: ReactNode }) => (
    <div data-provider-session={session?.sessionId ?? 'none'}>{children}</div>
  )
  const renderSlot = vi.fn(() => <span data-testid="pane-body" />)
  const useSessions = ((selector: (s: unknown) => unknown) => selector(listState(['s1', 's2'], main))) as never

  const elementProps = () => ({
    useSessions,
    paneStore: store,
    paneActions: store.actions,
    openSession,
    retainSession,
    SessionProvider,
    renderSlot,
    t,
  })
  const element = () => <PaneWorkspace {...(elementProps() as unknown as PaneWorkspaceProps)} />
  const view = render(element())
  return {
    store,
    openSession,
    retainSession,
    view,
    get container() { return view.container },
    setMain: (next: string | undefined) => { main = next; view.rerender(element()) },
  }
}

describe('PaneWorkspace', () => {
  it('single pane renders the main-view Session through SessionProvider', () => {
    const { container } = mount('s1')
    expect(container.querySelector('[data-provider-session="s1"]')).not.toBeNull()
    expect(screen.getAllByTestId('pane-body')).toHaveLength(1)
  })

  it('split creates a hero pane; the focused pane follows the main-view selection', () => {
    const { store, container, setMain } = mount('s1')
    act(() => { store.actions.splitPane(store.getSnapshot().root.id, 'horizontal', sid('s1')) })
    expect(container.querySelectorAll('[data-testid="pane-body"]')).toHaveLength(2)
    const split = store.getSnapshot().root
    if (split.type !== 'split') throw new Error('expected split')
    expect(split.first).toMatchObject({ sessionId: 's1' })
    expect(split.second).toMatchObject({ sessionId: null })
    expect(container.querySelectorAll('[data-provider-session="none"]').length).toBeGreaterThan(0)

    setMain('s2')
    const after = store.getSnapshot()
    const focused = allLeaves(after.root).find(leaf => leaf.id === after.focusedPaneId)
    expect(focused?.sessionId).toBe('s2')
  })

  it('clicking a pane focuses it and opens its Session', () => {
    const { store, container, openSession } = mount('s1')
    act(() => { store.actions.splitPane(store.getSnapshot().root.id, 'horizontal', sid('s1')) })
    const split = store.getSnapshot().root
    if (split.type !== 'split') throw new Error('expected split')
    act(() => { store.actions.focusPane(split.first.id) })
    openSession.mockClear()
    fireEvent.pointerDown(container.querySelectorAll('[data-focused]')[0] as Element)
    expect(store.getSnapshot().focusedPaneId).toBe(split.first.id)
    expect(openSession).toHaveBeenCalledWith('s1')
  })

  it('clicking a side-bar session row binds the focused pane', () => {
    const { store } = mount('s1')
    act(() => { store.actions.splitPane(store.getSnapshot().root.id, 'horizontal', sid('s1')) })
    const row = document.createElement('div')
    row.setAttribute('data-row-key', 'session:s2')
    document.body.appendChild(row)
    fireEvent.click(row)
    const state = store.getSnapshot()
    const focused = allLeaves(state.root).find(leaf => leaf.id === state.focusedPaneId)
    expect(focused?.sessionId).toBe('s2')
    row.remove()
  })

  it('dropping a session on the center replaces the pane session', () => {
    const { store, container, openSession } = mount('s1')
    act(() => { store.actions.splitPane(store.getSnapshot().root.id, 'horizontal', sid('s1')) })
    const state = store.getSnapshot()
    const focused = state.focusedPaneId as string
    const pane = allLeaves(state.root).find(leaf => leaf.id === focused)!
    expect(pane.sessionId).toBeNull()
    const el = container.querySelector('[data-focused]') as HTMLElement
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
    const dataTransfer = { types: [SESSION_DRAG_TYPE], getData: () => 's2', dropEffect: '' }
    const dropEvent = new MouseEvent('drop', { bubbles: true, clientX: 50, clientY: 50 })
    Object.defineProperty(dropEvent, 'dataTransfer', { value: dataTransfer })
    act(() => { el.dispatchEvent(dropEvent) })
    const after = store.getSnapshot()
    const leaf = allLeaves(after.root).find(item => item.id === focused)
    expect(leaf?.sessionId).toBe('s2')
    expect(openSession).toHaveBeenCalledWith('s2')
  })
  it('closing one of three panes syncs the main view to the newly focused pane', () => {
    const store = createPaneLayoutStore().create()
    act(() => { store.actions.splitPane(store.getSnapshot().root.id, 'horizontal', sid('s1')) })
    const second = allLeaves(store.getSnapshot().root)[1]!
    act(() => { store.actions.setPaneSession(second.id, sid('s2')) })
    act(() => { store.actions.splitPane(second.id, 'horizontal', sid('s2')) })
    const third = allLeaves(store.getSnapshot().root).find(leaf => leaf.sessionId === null)
    if (third === undefined) throw new Error('expected a new leaf')
    act(() => { store.actions.setPaneSession(third.id, sid('s3')) })

    const left = allLeaves(store.getSnapshot().root)[0]!
    // pointerdown on the soon-closed pane: focus + main view land on it.
    act(() => { store.actions.focusPane(left.id) })
    const openSession = vi.fn()
    act(() => { closePaneWithSync(store, store.actions, openSession, left.id) })

    const after = store.getSnapshot()
    const focused = allLeaves(after.root).find(leaf => leaf.id === after.focusedPaneId)
    expect(focused?.sessionId).toBe('s2')
    expect(openSession).toHaveBeenCalledWith('s2')
    expect(allLeaves(after.root)).toHaveLength(2)
  })
  it('switching the main session while single-pane keeps the next split on the visible session', () => {
    const { store, setMain } = mount('s1')
    // A lone leaf can still carry an older session from a previous layout.
    act(() => { store.actions.setPaneSession(store.getSnapshot().root.id, sid('s1')) })
    setMain('s2')
    const state = store.getSnapshot()
    if (state.root.type !== 'leaf') throw new Error('expected a single leaf')
    expect(state.root.sessionId).toBe('s2')

    act(() => { store.actions.splitPane(state.root.id, 'horizontal', sid('s2')) })
    const root = store.getSnapshot().root
    if (root.type !== 'split') throw new Error('expected a split')
    expect(root.first).toMatchObject({ type: 'leaf', sessionId: 's2' })
    expect(root.second).toMatchObject({ type: 'leaf', sessionId: null })
  })
})