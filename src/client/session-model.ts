/** Reads of the Session list the split workspace needs. */
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/**
 * The Session the main view shows: the one whose `mainView` retention is held.
 * The Session Controller owns selection; `ui-session` publishes the same fact
 * as the current Session binding (its `publishMain`).
 * @param state - the Session list snapshot.
 * @returns the current main-view Session id, or undefined while none is selected.
 */
export function mainSessionIdOf(state: SessionListState): SessionId | undefined {
  for (const id of state.ids) {
    if ((state.byId[id]?.retainedBy.mainView ?? 0) > 0) return id
  }
  return undefined
}

/**
 * The Session ids whose Session is still a blank new-conversation entry.
 * @param state - the Session list snapshot.
 * @returns the blank Session ids.
 */
export function blankSessionIdsOf(state: SessionListState): ReadonlySet<SessionId> {
  const ids = new Set<SessionId>()
  for (const id of state.ids) {
    if (state.byId[id]?.blank === true) ids.add(id)
  }
  return ids
}
