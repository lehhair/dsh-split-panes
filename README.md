# dsh-split-panes

DSH 对话分屏插件：把主对话列分成多个窗格，每个窗格绑定自己的 Session。

![分屏窗格](screenshots/split-panes.png)

## 在 0.4.0 上它只剩一件事

插件只拥有一棵「分屏树」（PaneLayout store + 分隔条 + 焦点路由 + 拖拽）。
**窗格里就是原版整个对话页面**：

- 每个窗格用 framework 的 **`SessionProvider`** seat 绑定一个显式的 **`SessionReference`**
  （`ctx.sessions.retain(id, { source: 'splitPanes', facets: { conversation: true } })`），
  所以窗格渲染的是指定 Session，而不是那个全局 current 绑定；
- 窗格内容直接是核心原生的 **`main.conversation` 槽整页**
  （ConversationRoot → ConversationMainPanel：原版 header、view tabs、内容、composer、hero
  全部原样），我们只把它 `renderSlot('main.conversation', {})` 进 pane。
- 分屏/全屏/关闭按钮注册进原版 header 的 `conversation.session.header.utilities` 行（更多操作按钮右边、右侧栏展开按钮左边，同款按钮）；
  空白/新对话 pane（原版此处无 chrome）才用我们的占位小条。

没有 vendored 渲染器，没有合成的 SlotRendererHost，没有 store sharing，
没有 root binding 重建，没有 DOM 文本反查。旧实现（0.1.5-alpha.2 时代）的
全部绕行层已删除，原因写在 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 功能

- **分屏**：原版 header 右侧栏展开按钮左边的一个「左右分屏」按钮，或 `mod+shift+←/→`（`mod+shift+w` 关闭）
- **窗格全屏**：全屏按钮 / `Esc` 退出；树不动，退出即回到原分屏
- **每窗格独立会话**：新分出的窗格直接开一页新会话（分屏动作内部调用 `uiWorkspace.startSession()`，
  与侧栏「新会话」同一条路），不用再去侧栏点
- **焦点即主视图（OpenCode 模型）**：点窗格 → 焦点 + `uiWorkspace.openSession`（侧栏高亮跟随）；
  点侧边栏会话 → 改焦点窗格的内容（其余窗格 pinned）
- **侧边栏拖拽**：拖会话到窗格中心=替换，四条边缘=向该侧分屏（0.4.0 的侧栏行已带
  `application/x-dsh-session` 与 `data-row-key="session:<id>"`，不再需要 DOM 反查）
- **分隔条**：可拖拽、可键盘调节（比例 0.1–0.9）

## 安装

### 从 GitHub Release 安装（推荐）

把 `v1.0.2` / `1.0.2` 换成你需要的版本：

```sh
dsh plugin --profile <profile> add https://github.com/lehhair/dsh-split-panes/releases/download/v1.0.2/dsh-external-dsh-split-panes-1.0.2.tgz
```

Release 里的 tarball 已带编译好的 `lib/`，不需要本地构建；资产名是 npm pack 的
标准命名（`<包名去 scope>-<version>.tgz`），与 tag `v<version>` 一一对应，社区安装器
（dshfind 等）可以直接识别。

### 本地 checkout link

```sh
dsh plugin --profile <profile> add link:/path/to/dsh-split-panes
```

**基线**：DSH **0.4.0-rc.2**（`package.json` 的 `engines.dsh` 为 `^0.4.0-rc.2`）。
更早的 0.1.x 核心没有 `SessionProvider`，本插件不兼容（旧版本见 git history）。

## 开发

```sh
pnpm install
pnpm run check     # typecheck + test + build
```

依赖全部来自 npm registry（DSH `0.4.0-rc.2`）；类型检查与测试直接解析安装包内的
DSH 类型和源码，不需要额外 checkout 或抽取核心源码。`pnpm run build` 产出
`lib/index.js` 与 `lib/client.js`（harness 以 `/plugins/<id>/client.js` 提供）。

## 发版

1. 改 `package.json` 的 `version`（semver），提交到 `main`。
2. 打 tag 并 push：`git tag v<version> && git push origin v<version>`。
3. [`.github/workflows/release.yml`](.github/workflows/release.yml) 会校验 tag 与
   `package.json` 版本一致、`pnpm install --frozen-lockfile`、`pnpm run check`、
   `npm pack` 生成 `dsh-external-dsh-split-panes-<version>.tgz`，创建 GitHub Release 并上传该 tarball。
   [`.github/workflows/ci.yml`](.github/workflows/ci.yml) 在 push/PR 时跑同一套 check。

## 布局

```
src/client/
  index.ts             # apply(): main 槽 shadow + 借用 main.conversation outlet + 快捷键
  PaneWorkspace.tsx    # 分屏树 UI + 焦点路由 + 拖拽（不含任何对话布局）
  PaneButtons.tsx      # 原版 header actions 行里的分屏/全屏/关闭按钮
  pane-layout-store.ts # 分屏树 store（模块单例）
  SplitContainer.tsx   # 分隔条容器
  PaneDropOverlay.tsx  # 拖拽 drop-zone 高亮
  icons.tsx / locales.ts / session-model.ts
  pane-context.ts / use-pane-state.ts  # PaneContext（header 按钮→paneId）与 store 订阅 hook
locale/                # 插件市场的标题/描述（en、zh）
icon.svg               # 插件市场图标
tests/                 # store、apply 注册、workspace、真实 SlotRegistry 渲染集成
.github/workflows/     # ci / release
```

## License

BSD-3-Clause
