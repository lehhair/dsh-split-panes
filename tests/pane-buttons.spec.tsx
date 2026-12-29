// @vitest-environment jsdom
/** PaneContext: header utilities act on the pane they render in, not on the global focused pane. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { createPaneLayoutStore, allLeaves, type PaneLayoutState } from '../src/client/pane-layout-store.ts'
import { PaneContext } from '../src/client/pane-context.ts'
import { ClosePaneButton, SplitPaneButton, type PaneHeaderActionProps } from '../src/client/PaneButtons.tsx'

afterEach(cleanup)

function props(store: ReturnType<ReturnType<typeof createPaneLayoutStore>['create']>) {
  return {
    paneStore: store,
    paneActions: store.actions,
    useSessions: (sel: (s: unknown) => unknown) => sel({ ids: [], byId: {} }),
    startNewSession: vi.fn(),
    closePane: (id: string) => { store.actions.closePane(id) },
    t: (key: string) => key,
  } as never
}

describe('pane header button context', () => {
  it('close closes the pane whose header was clicked, not the focused one', () => {
    const store = createPaneLayoutStore().create()
    const firstId = store.getSnapshot().root.id
    store.actions.splitPane(firstId, 'horizontal', null)
    const split = store.getSnapshot().root as { first: { id: string }; second: { id: string } }
    // the new (second) pane is focused; click close in the first pane's header
    expect(store.getSnapshot().focusedPaneId).toBe(split.second.id)
    const view = render(<PaneContext.Provider value={split.first.id}><ClosePaneButton {...(props(store) as unknown as PaneHeaderActionProps)} /></PaneContext.Provider>)
    fireEvent.click(view.getByRole('button'))
    expect(allLeaves(store.getSnapshot().root).map(leaf => leaf.id)).toEqual([split.second.id])
  })

  it('split splits the pane whose header was clicked, not the focused one', () => {
    const store = createPaneLayoutStore().create()
    const firstId = store.getSnapshot().root.id
    store.actions.splitPane(firstId, 'horizontal', null)
    const split = store.getSnapshot().root as { first: { id: string } }
    const view = render(<PaneContext.Provider value={split.first.id}><SplitPaneButton {...(props(store) as unknown as PaneHeaderActionProps)} /></PaneContext.Provider>)
    fireEvent.click(view.getByRole('button'))
    const after = store.getSnapshot().root as { first: { type: string } }
    expect(after.first.type).toBe('split')
    expect(allLeaves(store.getSnapshot().root)).toHaveLength(3)
  })
})