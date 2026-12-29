/** The shared pane store read as an external-store snapshot. */
import { useCallback, useSyncExternalStore } from 'react'
import type { PaneLayoutState, PaneStoreInstance } from './pane-layout-store.ts'

/**
 * Subscribe one component to the shared pane tree. The subscribe/getSnapshot
 * closures are stable per store, so uSES neither re-subscribes nor re-reads
 * on every render.
 * @param paneStore - the shared split-tree store instance.
 * @returns the pane layout snapshot.
 */
export function usePaneState(paneStore: PaneStoreInstance): PaneLayoutState {
  const subscribe = useCallback((listener: () => void) => paneStore.subscribe(listener), [paneStore])
  const getSnapshot = useCallback(() => paneStore.getSnapshot(), [paneStore])
  return useSyncExternalStore(subscribe, getSnapshot)
}
