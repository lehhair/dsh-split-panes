/** The shared pane store read as an external-store snapshot. */
import { useSyncExternalStore } from 'react'
import type { PaneLayoutState, PaneStoreInstance } from './pane-layout-store.ts'

/**
 * Subscribe one component to the shared pane tree. The store instance's
 * subscribe/getSnapshot are stable per instance, so uSES does not re-subscribe
 * or re-read on every render.
 * @param paneStore - the shared split-tree store instance.
 * @returns the pane layout snapshot.
 */
export function usePaneState(paneStore: PaneStoreInstance): PaneLayoutState {
  return useSyncExternalStore(paneStore.subscribe, paneStore.getSnapshot)
}