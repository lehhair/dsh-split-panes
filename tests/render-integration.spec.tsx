// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { createElement, useContext } from 'react'
import { render, cleanup, act } from '@testing-library/react'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { createSlotRenderer } from '@deepseek-ai/dsh-client-ui-renderer/src/client/scoped-slots.tsx'
import { apply as applyPanes } from '../src/client/index.ts'
import { PaneContext } from '../src/client/pane-context.ts'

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
    renderArea: (_binding: any, props: any) => props.children,
  }
  slots.installScope('session', adapter as never)
  ctx.provide('sessions' as any, { list: sessionsSource, retain: (id: string) => ({ sessionId: id, release() {} }) } as any)
  ctx.provide('uiSession' as any, {} as any)
  // ui-layout's root frame declares main; our harness root entry does the same.
  slots.register({ name: 'root', children: { main: { kind: 'keyed', scope: 'root' } } }, ({ renderSlot }: any) => renderSlot('main', {}, { entryKey: 'conversation' }))
  // ui-conversation: main/conversation entry declares and renders main.conversation; one stock page entry lives there.
  slots.register({ name: 'main', key: 'conversation', children: { 'main.conversation': { kind: 'single', scope: 'session-maybe' } } }, ({ renderSlot }: any) => renderSlot('main.conversation', {}))
  slots.register({ name: 'main.conversation' }, () => {
    const paneId = useContext(PaneContext)
    return createElement('div', { 'data-testid': 'stock-page', 'data-pane-context': paneId ?? 'null' }, paneId ?? 'null')
  })
  const panes = (ctx as any).plugin({
    name: 'test-panes',
    inject: ['slots', 'locale', 'sessions', 'uiSession'],
    apply: applyPanes as never,
  } as never)
  await panes.await()
  return { ctx, slots, panes }
}

describe('pane page render (real SlotRegistry + renderer)', () => {
  it('renders the borrowed main.conversation page inside the pane via SessionProvider', async () => {
    const { ctx } = await bench()
    const view = render(createElement('div', null, (ctx.get('slots') as any).renderSlot('root', {})))
    expect(view.getByTestId('stock-page')).not.toBeNull()
    const mainEntry = (ctx.get('slots') as any).entries('main').find((e: any) => e.options.priority === -1)
    const ops = mainEntry.inject()
    expect(view.getByTestId('stock-page').getAttribute('data-pane-context')).toBe(ops.paneStore.getSnapshot().root.id)

    // after splitting, each pane's probe sees its own leaf id.
    const firstId = ops.paneStore.getSnapshot().root.id
    act(() => { ops.paneActions.splitPane(firstId, 'horizontal', 's1') })
    const probes = [...view.getAllByTestId('stock-page')].map(el => el.getAttribute('data-pane-context'))
    const leaves = ops.paneStore.getSnapshot().root
    const ids = leaves.type === 'split' ? [leaves.first.id, leaves.second.id] : []
    expect(probes.sort()).toEqual([...ids].sort())
  })

  it('unloading leaves the stock main.conversation declaration alive and can remount (HMR)', async () => {
    const { ctx, slots, panes } = await bench()
    const view = render(createElement('div', null, slots.renderSlot('root', {})))
    expect(view.getAllByTestId('stock-page')).toHaveLength(1)
    expect(view.getByTestId('stock-page').getAttribute('data-pane-context')).not.toBe('null')

    await act(async () => { await panes.dispose() })

    // The borrowed key is gone from our entry; the stock declaration and its
    // conversation page entry survive, and the original main panel renders.
    expect(slots.spec('main.conversation')).toBeDefined()
    expect(slots.entries('main.conversation')).toHaveLength(1)
    expect(slots.entries('main').some((entry: any) => entry.options.priority === -1)).toBe(false)
    expect(slots.entries('main').some((entry: any) => entry.options.priority === undefined)).toBe(true)

    // Remounting (HMR reload) registers a fresh shadow without conflicts.
    const remount = (ctx as any).plugin({
      name: 'test-panes-remount',
      inject: ['slots', 'locale', 'sessions', 'uiSession'],
      apply: applyPanes as never,
    } as never)
    await remount.await()
    expect(slots.entries('main').some((entry: any) => entry.options.priority === -1)).toBe(true)
    expect(slots.spec('main.conversation')).toBeDefined()
    expect(slots.entries('main.conversation')).toHaveLength(1)
  })
})