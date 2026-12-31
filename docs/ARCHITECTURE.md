# dsh-split-panes 架构（0.4.0-rc.2 重写）

> 2026-12 重写：删掉 0.1.5-alpha.2 时代为「没有 SessionProvider」而生的全部绕行层；
> 每个 pane 直接渲染原版 `main.conversation` 整页。

## 一、旧实现有多糟（review）

旧版按 **0.1.5-alpha.2** 写，而现在的核心是 **0.4.0-rc.2**。当年的核心没有
「按任意 session 渲染」的公开能力，插件于是自己造了一整套：

| 旧文件 | 体量 | 它是干什么的 | 为什么现在不需要 |
|---|---:|---|---|
| `vendor/renderer/{bind,bindings,scoped-slots}.tsx` | ~39 KB | 把核心 slot 渲染器 **逐字节抄** 进仓库 | 0.4.0 公开了 `SessionProvider` + `SessionReference` |
| `pane-host.ts` | 265 行 | 合成 `SlotRendererHost` | 渲染器是核心的，host 由框架提供 |
| `root-binding.ts` | 94 行 | 手拼 root standard-source | `SlotRegistry` 自己组装 |
| `pane-store.ts` | 160 行 | monkey-patch `handle.create` 做 store sharing | 只有一个渲染器，天然一个实例 |
| `pane-session.ts` | 37 行 | 调私有 `session.open()` 打开 pinned 会话窗口 | `sessions.retain()` 一条路 |
| `PaneRoot.tsx` | 31 行 | 合成 root entry 去 `renderSlot('main.conversation')` | 直接借核心已声明的 `main.conversation` outlet |
| `session-row.ts` | 66 行 | 用标题文本反查 session id | 0.4.0 行带 `data-row-key="session:<id>"`，drag 自带 dataTransfer |
| index.ts 的 dragstart 捕获 | ~15 行 | 补 dataTransfer | 0.4.0 `Rows.tsx` 已 `setData(SESSION_DRAG_TYPE, id)` |
| scripts / tests / workflows | 20+ 文件 | vendor 漂移守门、图标同步、upgrade-core、upstream 跟踪 | 无需同步（不再 vendor） |

一句话：**为了补 0.1.5 缺的一个缝，造了 15 个文件、~1800 行脚手架。**
而 0.4.0 的那条缝已经有了：`SlotScopeAdapter.bindingSource(target)` +
`SessionAreaProps.session: SessionReference`（`SessionProvider` seat）。

## 二、0.4.0 的原生能力（改造依据）

- `ctx.sessions.retain(target, { source, facets: { conversation: true } })` → `SessionReference`
- 标准 seat **`SessionProvider`**（`SessionAreaProps { session?: SessionReference; children }`）：
  任意 slot entry 声明了非 root 作用域的子槽，就自动拿到这个 seat；传 `session={reference}`
  就把子树作用域绑到该 Session（省略=继承，显式 `undefined`=无 Session）。
- **原版对话页面的整体入口就是 `main.conversation` 槽**：
  `ConversationRoot → ConversationMainPanel` = `conversation.header` + `conversation.content` Factory。
  整页 `renderSlot('main.conversation', {})` 即可（header/view tabs/内容/composer/hero 全含），
  不需要拆成 header + content 自己拼（那是上一轮的错）。
- 「当前主视图 Session」：`sessions.list.byId[*].retainedBy.mainView > 0`；
  导航：`ctx.uiWorkspace.openSession(id)` / `openWorkspace(workspaceId, adopt)`。
- 侧栏：`data-row-key="session:<id>"`；dragstart 已 `setData('application/x-dsh-session', id)`。
- `dsh-client-ui-dockkit` 只是 internal engine（非稳定 API、无 service 面），不依赖；
  纯分屏自己一棵小树。

## 三、新结构

```
main (keyed, root)  key='conversation'  ← 本插件 priority -1 shadow ConversationPanel
└─ PaneWorkspace (root scope)                [entry.children 借用 main.conversation]
    ├─ 单个 leaf → SinglePane                 渲染 mainSessionId（mainView 持有者）
    └─ split → SplitContainer → PaneFrame × N
         └─ <SessionProvider session={reference}>
              └─ renderSlot('main.conversation')       ← 原版整页 ConversationRoot
                   └─ ConversationMainPanel (header + content + composer + hero)
```

### children 借用（与声明独占）

SlotCore 「声明即归属」：一个 slot key 只能有一个声明（`main.conversation` 已由
ui-conversation 的 `main` key `conversation` entry 声明），再声明会 throw。
我们的 `main` entry 的 children 表初始为空（`{}`），注册后把已声明的
`'main.conversation'` key 补进该表 —— 这不是第二次声明（spec 来自原声明），只是
让本 entry 的 `boundRenderSlot` 通过 `entry.children[key]` 的授权检查，走正常
SlotOutlet 渲染原版整页。核心没有跨 entry 借用的公开 API，这是唯一不用 vendoring
就能复用原版页面的方式。

- `useSessionReference(retain, sessionId)`：`ctx.sessions.retain` 的引用在组件生命周期内
  持/放（`facets: { conversation: true }`）。`SessionReferenceSourceMap` 声明 source `splitPanes`。
- 焦点模型：焦点窗格=主视图镜像（`mainView` retention 的 id）；点窗格→openSession；
  侧栏点击/拖拽同理。快捷键仍是 window keydown（`mod+shift+方向`，`mod+shift+w`，`Esc`）。
- 分屏/全屏/关闭按钮：注册进原版 header 的 `conversation.session.header.utilities` list 槽（order 1000+ 排最后，紧邻 corner 的右侧栏展开按钮；utilities 是 flex 容器且 More(contextMenu.button) 在列表之后渲染，故给我们的按钮 `order:1` 让它落到 More 与展开按钮之间，同款 28px 按钮；图标直接用成品：dockkit SplitGlyph（上下=rotate90）、SidebarRight 的 FullscreenGlyph/ExitFullscreenGlyph、ui-primitives 的 IconCloseFillRegular）
  （0.4.0 原版 header 还在，走的正是它）；blank/无 Session pane 原版无 chrome，才渲染
  我们的小占位条（`PaneHeader`）。
- 分屏动作之后调用 `uiWorkspace.startSession()`（侧栏「新会话」同一条路），新 pane
  立刻是新会话；若 mainView 原本就是空白会话（复用同 id 不会触发 main 变化），
  `PaneWorkspace` 的 blank-main 效应会把焦点新 pane 直接绑上它。
- 删除的：vendor renderer / pane-host / root-binding / pane-store / pane-session / PaneRoot /
  session-row / icons(手抄) / store sharing / root binding 重建 / PaneConversation 层 …
- 保留的纯交互：`pane-layout-store.ts`、`SplitContainer.tsx`、`PaneDropOverlay.tsx`。

## 四、文件地图

```
src/client/index.ts          apply: main shadow、借用 main.conversation、按钮注册、shortcuts
src/client/PaneWorkspace.tsx 分屏树 UI、焦点、拖拽
src/client/PaneButtons.tsx   原版 header actions 行的分屏/全屏/关闭按钮
src/client/session-model.ts  mainView / blank id 派生
src/client/pane-context.ts   PaneContext：paneId 传进 header utilities（按钮认自己那个 pane）
src/client/use-pane-state.ts useSyncExternalStore 包 paneStore
locale/ + icon.svg          插件市场展示元数据与图标
.github/workflows/           ci（push/PR check）与 release（v* tag → tarball + GitHub Release）
src/client/pane-layout-store.ts / SplitContainer.tsx / PaneDropOverlay.tsx / icons.tsx / locales.ts
tests/                       store、apply 注册、workspace、真实 SlotRegistry 渲染集成
```