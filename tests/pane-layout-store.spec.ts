/* Pane-layout store: split clones the pane (original keeps the session, the
   new pane is the new-conversation entry), ratios clamp to [0.15, 0.85],
   closing prunes to the remaining pane, and a started conversation binds to
   its pane. */
import { describe, expect, it } from 'vitest'
import { createPaneLayoutStore, MAX_RATIO, MIN_RATIO, allLeaves } from '../src/client/pane-layout-store.ts'

const SESSION = 's1' as never

function boot() {
  const store = createPaneLayoutStore().create()
  const id = (store.getSnapshot().root as { id: string }).id
  return { store, id }
}

describe('pane-layout-store', () => {
  it('starts as a single unbound pane', () => {
    const { store, id } = boot()
    expect(store.getSnapshot().root).toEqual({ type: 'leaf', id, sessionId: null })
    expect(store.getSnapshot().focusedPaneId).toBe(id)
  })

  it('split keeps the original session and opens a fresh pane', () => {
    const { store, id } = boot()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const root = store.getSnapshot().root
    if (root.type !== 'split') throw new Error('expected a split')
    // The original pane defaulted to the current session; the new pane is fresh.
    expect(root.first).toMatchObject({ type: 'leaf', sessionId: SESSION })
    expect(root.second).toMatchObject({ type: 'leaf', sessionId: null })
    // Focus follows the new pane.
    expect(store.getSnapshot().focusedPaneId).toBe(root.second.id)
  })

  it('setPaneSession binds a started conversation to its pane', () => {
    const { store, id } = boot()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const root = store.getSnapshot().root
    if (root.type !== 'split') throw new Error('expected a split')
    const newPaneId = root.second.id
    store.actions.setPaneSession(newPaneId, 's2' as never)
    const after = store.getSnapshot().root
    if (after.type !== 'split') throw new Error('expected a split')
    expect(after.second).toMatchObject({ type: 'leaf', sessionId: 's2' })
  })

  it('toggleFullscreen shows one pane alone and toggles back, tree intact', () => {
    const { store, id } = boot()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const before = store.getSnapshot().root
    if (before.type !== 'split') throw new Error('expected a split')
    // Focus the ORIGINAL pane, then expand it.
    store.actions.focusPane(id)
    store.actions.toggleFullscreen(id)
    expect(store.getSnapshot().fullscreenPaneId).toBe(id)
    expect(store.getSnapshot().focusedPaneId).toBe(id)
    // The tree is untouched: leaving fullscreen restores both panes.
    expect(store.getSnapshot().root).toBe(before)
    store.actions.toggleFullscreen(id)
    expect(store.getSnapshot().fullscreenPaneId).toBeNull()
    expect(store.getSnapshot().root).toBe(before)
  })

  it('fullscreen is a no-op on a single pane and clears when its pane closes', () => {
    const { store, id } = boot()
    store.actions.toggleFullscreen(id)
    expect(store.getSnapshot().fullscreenPaneId).toBeNull()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const root = store.getSnapshot().root
    if (root.type !== 'split') throw new Error('expected a split')
    store.actions.toggleFullscreen(root.first.id)
    expect(store.getSnapshot().fullscreenPaneId).toBe(root.first.id)
    store.actions.closePane(root.first.id)
    expect(store.getSnapshot().fullscreenPaneId).toBeNull()
    expect(store.getSnapshot().root.type).toBe('leaf')
  })

  it('splitting out of fullscreen leaves fullscreen', () => {
    const { store, id } = boot()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const root = store.getSnapshot().root
    if (root.type !== 'split') throw new Error('expected a split')
    store.actions.toggleFullscreen(root.first.id)
    store.actions.splitPane(root.first.id, 'vertical', SESSION)
    expect(store.getSnapshot().fullscreenPaneId).toBeNull()
  })

  it('re-splitting an already-bound pane keeps its session', () => {
    const { store, id } = boot()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const firstId = (store.getSnapshot().root as Extract<ReturnType<typeof store.getSnapshot>['root'], { type: 'split' }>).first.id
    store.actions.splitPane(firstId, 'vertical', SESSION)
    const root = store.getSnapshot().root
    if (root.type !== 'split' || root.first.type !== 'split') throw new Error('expected a nested split')
    expect(root.first.first).toMatchObject({ type: 'leaf', sessionId: SESSION })
    expect(root.first.second).toMatchObject({ type: 'leaf', sessionId: null })
  })

  it('close prunes the split and refocuses when the focused pane closes', () => {
    const { store, id } = boot()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const root = store.getSnapshot().root
    if (root.type !== 'split') throw new Error('expected a split')
    const newPaneId = root.second.id
    store.actions.closePane(newPaneId)
    expect(store.getSnapshot().root.type).toBe('leaf')
    expect(store.getSnapshot().focusedPaneId).toBe(id)
  })

  it('setRatio clamps to the [MIN, MAX] band', () => {
    const { store, id } = boot()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const splitId = store.getSnapshot().root.id
    store.actions.setRatio(splitId, 0.99)
    expect((store.getSnapshot().root as Extract<ReturnType<typeof store.getSnapshot>['root'], { type: 'split' }>).ratio).toBe(MAX_RATIO)
    store.actions.setRatio(splitId, 0.01)
    expect((store.getSnapshot().root as Extract<ReturnType<typeof store.getSnapshot>['root'], { type: 'split' }>).ratio).toBe(MIN_RATIO)
  })

  it('updates a nested split ratio', () => {
    const { store, id } = boot()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const outer = store.getSnapshot().root
    if (outer.type !== 'split' || outer.first.type !== 'leaf') throw new Error('expected a split')
    store.actions.splitPane(outer.first.id, 'vertical', SESSION)
    const nested = store.getSnapshot().root
    if (nested.type !== 'split' || nested.first.type !== 'split') throw new Error('expected a nested split')
    store.actions.setRatio(nested.first.id, 0.75)
    const updated = store.getSnapshot().root
    if (updated.type !== 'split' || updated.first.type !== 'split') throw new Error('expected a nested split')
    expect(updated.first.ratio).toBe(0.75)
  })

  it('allLeaves lists every pane in tree order', () => {
    const { store, id } = boot()
    store.actions.splitPane(id, 'horizontal', SESSION)
    const firstId = (store.getSnapshot().root as Extract<ReturnType<typeof store.getSnapshot>['root'], { type: 'split' }>).first.id
    store.actions.splitPane(firstId, 'vertical', SESSION)
    const leaves = allLeaves(store.getSnapshot().root)
    expect(leaves).toHaveLength(3)
  })

  it('splitPaneToSide splits on the dropped side with the dropped session, focusing the new pane', () => {
    const { store, id } = boot()
    store.actions.focusPane(id)
    // 'right' appends the dropped pane after the original.
    store.actions.splitPaneToSide(id, 'right', 's2' as never, SESSION)
    let root = store.getSnapshot().root
    if (root.type !== 'split') throw new Error('expected a split')
    expect(root.direction).toBe('horizontal')
    expect(root.first).toMatchObject({ type: 'leaf', sessionId: SESSION })
    expect(root.second).toMatchObject({ type: 'leaf', sessionId: 's2' })
    // The single full-bleed pane anchored the current selection; the drop
    // is an act on the NEW pane, so it takes focus.
    expect(store.getSnapshot().focusedPaneId).toBe(root.second.id)
    // 'left' puts the dropped pane FIRST, the original moves to the far side.
    const originalId = root.first.id
    store.actions.splitPaneToSide(originalId, 'left', 's3' as never, null)
    root = store.getSnapshot().root
    if (root.type !== 'split' || root.first.type !== 'split') throw new Error('expected a nested split')
    expect(root.first.first).toMatchObject({ type: 'leaf', sessionId: 's3' })
    expect(root.first.second).toMatchObject({ type: 'leaf', sessionId: 's1' })
    expect(root.second).toMatchObject({ type: 'leaf', sessionId: 's2' })
    expect(root.first.direction).toBe('horizontal')
  })

  it('splitPaneToSide top/bottom stack vertically', () => {
    const { store, id } = boot()
    store.actions.splitPaneToSide(id, 'top', 's2' as never, null)
    let root = store.getSnapshot().root
    if (root.type !== 'split') throw new Error('expected a split')
    expect(root.direction).toBe('vertical')
    expect(root.first).toMatchObject({ type: 'leaf', sessionId: 's2' })
    expect(root.second).toMatchObject({ type: 'leaf', sessionId: null })
    const originalId = root.second.id
    store.actions.splitPaneToSide(originalId, 'bottom', 's3' as never, null)
    root = store.getSnapshot().root
    if (root.type !== 'split' || root.second.type !== 'split') throw new Error('expected a nested split')
    expect(root.second.direction).toBe('vertical')
    expect(root.second.first).toMatchObject({ type: 'leaf', sessionId: null })
    expect(root.second.second).toMatchObject({ type: 'leaf', sessionId: 's3' })
  })
  it('the single root leaf anchors on the supplied current session, not a stale leaf binding', () => {
    const a = boot()
    a.store.actions.setPaneSession(a.id, 'stale' as never)
    a.store.actions.splitPane(a.id, 'horizontal', 'current' as never)
    const splitA = a.store.getSnapshot().root
    if (splitA.type !== 'split') throw new Error('expected a split')
    expect(splitA.first).toMatchObject({ type: 'leaf', sessionId: 'current' })
    expect(splitA.second).toMatchObject({ type: 'leaf', sessionId: null })

    const b = boot()
    b.store.actions.setPaneSession(b.id, 'stale' as never)
    b.store.actions.splitPaneToSide(b.id, 'right', 'dropped' as never, 'current' as never)
    const splitB = b.store.getSnapshot().root
    if (splitB.type !== 'split') throw new Error('expected a split')
    expect(splitB.first).toMatchObject({ type: 'leaf', sessionId: 'current' })
    expect(splitB.second).toMatchObject({ type: 'leaf', sessionId: 'dropped' })
  })

})