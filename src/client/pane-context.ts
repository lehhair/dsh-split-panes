/** Which split pane a conversation subtree belongs to (read by its header utilities). */
import { createContext } from 'react'

/** The pane id of the surrounding PaneWorkspace leaf; null outside a pane. */
export const PaneContext = createContext<string | null>(null)
