// @vitest-environment jsdom
/** The registration surface against a minimal SlotCore: the main shadow exists
 * and has borrowed the already-declared main.conversation outlet. */
import { describe, expect, it } from 'vitest'
import { SlotCore } from '@deepseek-ai/dsh-client-ui-slots/client'
import { apply, inject } from '../src/client/index.ts'

function fakeCtx(core: SlotCore) {
  const effects: Array<() => void> = []
  const ctx: any = {
    slots: {
      register: (options: any, component: any) => core.register(options, component as never),
      inject: (_key: string, callback: any) => {
        const result = callback()
        if (result !== undefined && typeof result[Symbol.iterator] === 'function') {
          for (const d of result) if (typeof d === 'function') effects.push(d)
        } else if (typeof result === 'function') effects.push(result)
        return () => {}
      },
      entries: (key: string) => core.entries(key),
      entriesOfSlot: (key: string) => core.entriesOfSlot(key),
      spec: (key: string) => core.spec(key as never),
      subscribe: () => () => {},
      getVersion: () => 0,
    },
    effect: (fn: () => any) => { const d = fn(); if (typeof d === 'function') effects.push(d); return () => {} },
    locale: { register: () => () => {} },
    sessions: { list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} }, retain: () => ({ release() {} }) },
    uiSession: {},
    get: () => undefined,
  }
  return ctx
}

describe('ui-panes registration (SlotCore)', () => {
  it('shadows main/conversation and borrows the declared main.conversation outlet', () => {
    const core = new SlotCore()
    // ui-layout's root frame declares main; ui-conversation declares main.conversation.
    core.register({ name: 'root', children: { main: { kind: 'keyed', scope: 'root' }, 'conversation.session.header.utilities': { kind: 'list', scope: 'session' } } } as never, (() => null) as never)
    core.register({ name: 'main', key: 'conversation', children: { 'main.conversation': { kind: 'single', scope: 'session-maybe' } } } as never, (() => null) as never)
    core.register({ name: 'main.conversation' } as never, (() => null) as never)

    apply(fakeCtx(core) as never)
    expect(inject).toEqual(['slots', 'locale', 'sessions', 'uiSession'])

    const entries = core.entries('main').filter(e => (e as any).options.key === 'conversation')
    const ours = entries.find(e => (e as any).options.priority === -1)
    expect(ours).toBeDefined()
    expect(core.entriesOfSlot('main').length).toBe(1)
    // the borrowed key is now renderable by our entry's children table
    expect((ours as any).children?.['main.conversation']).toEqual({ kind: 'single', scope: 'session-maybe' })
    // the original ConversationRoot entry is still on the same slot (not replaced)
    expect(core.entries('main.conversation').length).toBeGreaterThan(0)
  })
})