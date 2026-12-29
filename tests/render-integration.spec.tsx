// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { createElement } from 'react'
import { render, cleanup } from '@testing-library/react'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { createSlotRenderer } from '@deepseek-ai/dsh-client-ui-renderer/src/client/scoped-slots.tsx'
import { apply as applyPanes } from '../src/client/index.ts'

afterEach(cleanup)

const absent = { key: undefined, hooks: {}, keyedHooks: {}, props: {} }

async function bench() {
  const ctx = new Context()
  const fiber = ctx.plugin(SlotRegistry)
  await fiber.await()
  const slots: any = ctx.get('slots')
  slots.install(createSlotRenderer())
  slots.installLocale({ getSnapshot: () => ({ revision: 1 }), subscribe: () => () => {}, bind: () => (k: string) => k })
  ctx.provide('locale' as any, { register: () => () => {}, bind: () => (k: string) => k, getSnapshot: () => ({ revision: 1 }), subscribe: () => () => {} } as any)
  const listState = { ids: ['s1'], byId: { s1: { blank: false, retainedBy: { mainView: 1 } } }, phase: 'ready', projectionsBySession: {} }
  const sessionsSource = { getSnapshot: () => listState, subscribe: () => () => {} }
  slots.provideRoot({ hooks: { sessions: sessionsSource } })
  const adapter = {
    current: { getSnapshot: () => absent, subscribe: () => () => {} },
    bindingSource: () => ({ getSnapshot: () => absent, subscribe: () => () => {} }),
    renderArea: (binding: any, props: any) => props.children,
  }
  slots.installScope('session', adapter as never)
  ctx.provide('sessions' as any, { list: sessionsSource, retain: (id: string) => ({ sessionId: id, release() {} }) } as any)
  ctx.provide('uiSession' as any, {} as any)
  // ui-layout's root frame declares main; our harness root entry does the same.
  slots.register({ name: 'root', children: { main: { kind: 'keyed', scope: 'root' } } }, ({ renderSlot }: any) => renderSlot('main', {}, { entryKey: 'conversation' }))
  // ui-conversation: main/conversation entry declares and renders main.conversation; one stock page entry lives there.
  slots.register({ name: 'main', key: 'conversation', children: { 'main.conversation': { kind: 'single', scope: 'session-maybe' } } }, ({ renderSlot }: any) => renderSlot('main.conversation', {}))
  slots.register({ name: 'main.conversation' }, () => createElement('div', { 'data-testid': 'stock-page' }, 'STOCK PAGE'))
  applyPanes(ctx)
  return { ctx, slots }
}

describe('pane page render (real SlotRegistry + renderer)', () => {
  it('renders the borrowed main.conversation page inside the pane via SessionProvider', async () => {
    const { ctx } = await bench()
    const view = render(createElement('div', null, (ctx.get('slots') as any).renderSlot('root', {})))
    expect(view.getByTestId('stock-page')).not.toBeNull()
  })
})