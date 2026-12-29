window.__ModuleLoader__.load({
	id: "@dsh-external/dsh-split-panes",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		let _deepseek_ai_dsh_client_ui_primitives_client = require("@deepseek-ai/dsh-client-ui-primitives/client");
		//#region src/client/pane-layout-store.ts
		/**
		* Pane-layout store: one split-pane tree for the main conversation column.
		* Splitting keeps the original pane's session and gives the new pane a fresh
		* new-conversation entry (null session) that binds the session it starts.
		* Pane state is viewing state — sessions themselves live in the object layer,
		* never here.
		*/
		/** Ratio bounds for the divider drag/keyboard (PiUI parity: a pane can shrink to 10% but never collapse). */
		const MIN_RATIO = .1;
		const MAX_RATIO = .9;
		let paneSeq = 0;
		let splitSeq = 0;
		const genPaneId = () => `pane-${++paneSeq}`;
		const genSplitId = () => `split-${++splitSeq}`;
		/** Collect every leaf id in tree order. */
		function allLeaves(node) {
			if (node.type === "leaf") return [node];
			return [...allLeaves(node.first), ...allLeaves(node.second)];
		}
		/** The focused pane id, falling back to the first leaf when none is recorded. */
		function focusedPaneIdOf(state) {
			return state.focusedPaneId ?? allLeaves(state.root)[0]?.id;
		}
		/** Locate one leaf by id. */
		function findLeaf(node, paneId) {
			if (node.type === "leaf") return node.id === paneId ? node : null;
			return findLeaf(node.first, paneId) ?? findLeaf(node.second, paneId);
		}
		/** Replace one node by id (identity-preserving). */
		function replaceNode(node, paneId, next) {
			if (node.type === "leaf") return node.id === paneId ? next : node;
			const first = replaceNode(node.first, paneId, next);
			const second = replaceNode(node.second, paneId, next);
			if (first === node.first && second === node.second) return node;
			return {
				...node,
				first,
				second
			};
		}
		/**
		* The pane-layout store factory (one handle per registration site; the two
		* panes-plugin surfaces share one instance through the handle).
		* @returns the store pair (create/define).
		*/
		function createPaneLayoutStore() {
			return (0, _deepseek_ai_dsh_client_store.defineStore)({
				init: () => {
					const id = genPaneId();
					return {
						root: {
							type: "leaf",
							id,
							sessionId: null
						},
						focusedPaneId: id,
						fullscreenPaneId: null
					};
				},
				actions: {
					focusPane: (d, paneId) => {
						if (d.focusedPaneId === paneId) return;
						d.focusedPaneId = paneId;
					},
					splitPane: (d, paneId, direction, currentSessionId) => {
						const leaf = findLeaf(d.root, paneId);
						if (leaf === null) return;
						d.fullscreenPaneId = null;
						const newLeaf = {
							type: "leaf",
							id: genPaneId(),
							sessionId: null
						};
						d.root = replaceNode(d.root, paneId, {
							type: "split",
							id: genSplitId(),
							direction,
							ratio: .5,
							first: {
								...leaf,
								sessionId: leaf.sessionId ?? currentSessionId
							},
							second: newLeaf
						});
						d.focusedPaneId = newLeaf.id;
					},
					splitPaneToSide: (d, paneId, side, sessionId, currentSessionId) => {
						const leaf = findLeaf(d.root, paneId);
						if (leaf === null) return;
						d.fullscreenPaneId = null;
						const original = {
							...leaf,
							sessionId: leaf.sessionId ?? currentSessionId
						};
						const dropped = {
							type: "leaf",
							id: genPaneId(),
							sessionId
						};
						const horizontal = side === "left" || side === "right";
						const first = side === "left" || side === "top" ? dropped : original;
						const second = side === "left" || side === "top" ? original : dropped;
						d.root = replaceNode(d.root, paneId, {
							type: "split",
							id: genSplitId(),
							direction: horizontal ? "horizontal" : "vertical",
							ratio: .5,
							first,
							second
						});
						d.focusedPaneId = dropped.id;
					},
					closePane: (d, paneId) => {
						if (d.root.type === "leaf") return;
						if (allLeaves(d.root).length === 1) return;
						const prune = (node) => {
							if (node.type === "leaf") return node.id === paneId ? null : node;
							const first = prune(node.first);
							const second = prune(node.second);
							if (first === null && second === null) return null;
							if (first === null) return second;
							if (second === null) return first;
							if (first === node.first && second === node.second) return node;
							return {
								...node,
								first,
								second
							};
						};
						const next = prune(d.root);
						if (next === null) return;
						d.root = next;
						if (d.focusedPaneId === paneId || findLeaf(d.root, d.focusedPaneId ?? "") === null) d.focusedPaneId = allLeaves(d.root)[0]?.id ?? null;
						if (d.fullscreenPaneId === paneId || d.root.type === "leaf") d.fullscreenPaneId = null;
					},
					setRatio: (d, splitId, ratio) => {
						const clamp = Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio));
						const set = (node) => {
							if (node.type === "leaf") return node;
							if (node.id === splitId) return node.ratio === clamp ? node : {
								...node,
								ratio: clamp
							};
							const first = set(node.first);
							const second = set(node.second);
							if (first === node.first && second === node.second) return node;
							return {
								...node,
								first,
								second
							};
						};
						d.root = set(d.root);
					},
					setPaneSession: (d, paneId, sessionId) => {
						const set = (node) => {
							if (node.type === "leaf") {
								if (node.id !== paneId || node.sessionId === sessionId) return node;
								return {
									...node,
									sessionId
								};
							}
							const first = set(node.first);
							const second = set(node.second);
							if (first === node.first && second === node.second) return node;
							return {
								...node,
								first,
								second
							};
						};
						d.root = set(d.root);
					},
					toggleFullscreen: (d, paneId) => {
						if (d.fullscreenPaneId === paneId) {
							d.fullscreenPaneId = null;
							return;
						}
						if (findLeaf(d.root, paneId) === null) return;
						if (d.root.type === "leaf") return;
						d.fullscreenPaneId = paneId;
						d.focusedPaneId = paneId;
					}
				}
			});
		}
		//#endregion
		//#region src/client/icons.tsx
		/**
		* The dockkit split control glyph (dsh-client-ui-dockkit TabPanel SplitGlyph):
		* the pane frame with its center divider. The vertical split rotates the same
		* glyph 90 degrees.
		*/
		function SplitGlyph({ rotated = false }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: "15",
				height: "15",
				viewBox: "0 0 16 16",
				fill: "none",
				"aria-hidden": "true",
				style: rotated ? { transform: "rotate(90deg)" } : void 0,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M13.5 1.5H2.5C1.94772 1.5 1.5 1.94772 1.5 2.5V13.5C1.5 14.0523 1.94772 14.5 2.5 14.5H13.5C14.0523 14.5 14.5 14.0523 14.5 13.5V2.5C14.5 1.94772 14.0523 1.5 13.5 1.5Z",
					stroke: "currentColor"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M8 1.5V14.5",
					stroke: "currentColor"
				})]
			});
		}
		/** Split the pane side by side (the dockkit split control glyph). */
		function IconSplitHorizontal16() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SplitGlyph, {});
		}
		/** Split the pane top over bottom (the same glyph, rotated 90 degrees). */
		function IconSplitVertical16() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SplitGlyph, { rotated: true });
		}
		/** Expand-to-viewport glyph — verbatim from ui-sidebar-right SidebarRight.tsx FullscreenGlyph. */
		function IconFullscreen16() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("svg", {
				width: "15",
				height: "15",
				viewBox: "0 0 16 16",
				fill: "none",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M2.33203 10.4054V13.1681C2.33229 13.444 2.55605 13.6681 2.83203 13.6681H5.49512V14.6681H2.83203C2.00376 14.6681 1.33229 13.9963 1.33203 13.1681V10.4054H2.33203ZM14.6689 13.1681C14.6687 13.996 13.9968 14.6676 13.1689 14.6681H10.4951V13.6681H13.1689C13.4445 13.6676 13.6687 13.4437 13.6689 13.1681V10.4054H14.6689V13.1681ZM13.1689 1.33118C13.9969 1.33163 14.6688 2.00315 14.6689 2.83118V5.4054H13.6689V2.83118C13.6688 2.55544 13.4446 2.33162 13.1689 2.33118H10.4951V1.33118H13.1689ZM5.49512 2.33118H2.83203C2.55598 2.33118 2.33218 2.55516 2.33203 2.83118V5.4054H1.33203V2.83118C1.33218 2.00288 2.00369 1.33118 2.83203 1.33118H5.49512V2.33118Z",
					fill: "currentColor"
				})
			});
		}
		/** Restore-from-fullscreen glyph — verbatim from ui-sidebar-right SidebarRight.tsx ExitFullscreenGlyph. */
		function IconFullscreenExit16() {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
				width: "15",
				height: "15",
				viewBox: "0 0 16 16",
				fill: "none",
				"aria-hidden": "true",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M9 2.5V6C9 6.26522 9.10536 6.51957 9.29289 6.70711C9.48043 6.89464 9.73478 7 10 7H13.5",
					stroke: "currentColor"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
					d: "M7 13.5V10C7 9.73478 6.89464 9.48043 6.70711 9.29289C6.51957 9.10536 6.26522 9 6 9H2.5",
					stroke: "currentColor"
				})]
			});
		}
		//#endregion
		//#region \0dsh-css:src/client/SplitContainer.module.css.mjs
		const css$2 = ".XkLICG_host{flex:1;min-width:0;min-height:0;display:flex}.XkLICG_split{flex:1;min-width:0;min-height:0;display:grid}.XkLICG_paneSide{min-width:0;min-height:0;display:flex}.XkLICG_paneSide>*{flex:1;min-width:0;min-height:0}.XkLICG_divider{z-index:1;touch-action:none;cursor:col-resize;background:0 0;outline:none;position:relative}.XkLICG_split[data-direction=vertical] .XkLICG_divider{cursor:row-resize}.XkLICG_divider:focus-visible{outline:2px solid var(--dsw-static-deepseek-500);outline-offset:-1px;border-radius:2px}";
		const tagId$2 = "@dsh-external/dsh-split-panes/SplitContainer.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$2) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@dsh-external/dsh-split-panes";
			tag.dataset.pluginCss = tagId$2;
			tag.textContent = css$2;
			document.head.appendChild(tag);
		}
		var SplitContainer_module_css_default = {
			"divider": "XkLICG_divider",
			"host": "XkLICG_host",
			"paneSide": "XkLICG_paneSide",
			"split": "XkLICG_split"
		};
		//#endregion
		//#region src/client/SplitContainer.tsx
		/**
		* Recursive split-pane container: renders a grid with a draggable +
		* keyboard-resizable divider between the two sides (role=separator, arrow
		* keys step the ratio).
		*
		* Drag follows the PiUI model: while dragging, the divider writes the grid
		* template directly on the DOM element (no store traffic per move, so large
		* conversation trees do not re-render); on release it commits the final
		* ratio to the store once. The divider's hit area extends past its 6px
		* visual gap (generous negative margins), and the ratio clamps to [0.1, 0.9]
		* so a pane can never collapse to zero.
		*/
		const STEP = .05;
		/** Visual gap between panes in px (PiUI parity). */
		const SPLIT_GAP = 6;
		/** Build a CSS grid-template value like "49.5fr 6px 50.5fr". */
		function buildGridTemplate(ratio) {
			const r = Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio));
			return `${r}fr ${SPLIT_GAP}px ${1 - r}fr`;
		}
		/**
		* Render the pane tree as nested grids with labeled dividers.
		* @param node - the tree node to render.
		* @param dividerLabel - accessible divider label (also the keyboard hint).
		* @param onSetRatio - ratio commit (drag end / keyboard step).
		* @param renderLeaf - leaf renderer.
		* @returns the nested split surface.
		*/
		function SplitContainer(props) {
			if (props.node.type === "leaf") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: props.renderLeaf(props.node) });
			const { node, dividerLabel, onSetRatio, renderLeaf } = props;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: SplitContainer_module_css_default.host,
				"data-direction": node.direction,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SplitView, {
					node,
					dividerLabel,
					onSetRatio,
					renderLeaf
				})
			});
		}
		function SplitView(props) {
			const { node, dividerLabel, onSetRatio, renderLeaf } = props;
			const containerRef = (0, react.useRef)(null);
			const dragging = (0, react.useRef)(false);
			const isHorizontal = node.direction === "horizontal";
			const startDrag = (event) => {
				if (dragging.current) return;
				const container = containerRef.current;
				if (container === null) return;
				event.preventDefault();
				dragging.current = true;
				const splitId = node.id;
				const rect = container.getBoundingClientRect();
				const base = {
					left: rect.left,
					top: rect.top,
					width: rect.width,
					height: rect.height
				};
				const apply = (clientX, clientY) => {
					const size = isHorizontal ? base.width : base.height;
					if (size === 0) return;
					const offset = isHorizontal ? clientX - base.left : clientY - base.top;
					const tpl = buildGridTemplate(Math.min(MAX_RATIO, Math.max(MIN_RATIO, offset / size)));
					if (isHorizontal) container.style.gridTemplateColumns = tpl;
					else container.style.gridTemplateRows = tpl;
				};
				const onMove = (moveEvent) => {
					apply(moveEvent.clientX, moveEvent.clientY);
				};
				const onUp = (upEvent) => {
					window.removeEventListener("pointermove", onMove);
					window.removeEventListener("pointerup", onUp);
					document.body.style.cursor = "";
					document.body.style.userSelect = "";
					dragging.current = false;
					container.style.gridTemplateColumns = "";
					container.style.gridTemplateRows = "";
					const size = isHorizontal ? base.width : base.height;
					if (size > 0) {
						const offset = isHorizontal ? upEvent.clientX - base.left : upEvent.clientY - base.top;
						onSetRatio(splitId, Math.min(MAX_RATIO, Math.max(MIN_RATIO, offset / size)));
					}
				};
				document.body.style.cursor = isHorizontal ? "col-resize" : "row-resize";
				document.body.style.userSelect = "none";
				window.addEventListener("pointermove", onMove);
				window.addEventListener("pointerup", onUp);
			};
			const onKeyDown = (event) => {
				if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
				event.preventDefault();
				const delta = (event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1) * STEP;
				onSetRatio(node.id, node.ratio + delta);
			};
			const gridTemplate = buildGridTemplate(node.ratio);
			const hitSize = 14;
			const negMargin = -10;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: containerRef,
				className: SplitContainer_module_css_default.split,
				"data-direction": node.direction,
				style: isHorizontal ? {
					gridTemplateColumns: gridTemplate,
					gridTemplateRows: "1fr"
				} : {
					gridTemplateRows: gridTemplate,
					gridTemplateColumns: "1fr"
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: SplitContainer_module_css_default.paneSide,
						children: node.first.type === "split" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SplitView, {
							node: node.first,
							dividerLabel,
							onSetRatio,
							renderLeaf
						}) : renderLeaf(node.first)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: SplitContainer_module_css_default.divider,
						role: "separator",
						"aria-label": dividerLabel,
						"aria-orientation": isHorizontal ? "vertical" : "horizontal",
						"aria-valuemin": Math.round(MIN_RATIO * 100),
						"aria-valuemax": Math.round(MAX_RATIO * 100),
						"aria-valuenow": Math.round(node.ratio * 100),
						tabIndex: 0,
						style: isHorizontal ? {
							width: hitSize,
							marginLeft: negMargin,
							marginRight: negMargin
						} : {
							height: hitSize,
							marginTop: negMargin,
							marginBottom: negMargin
						},
						onPointerDown: startDrag,
						onKeyDown
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: SplitContainer_module_css_default.paneSide,
						children: node.second.type === "split" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SplitView, {
							node: node.second,
							dividerLabel,
							onSetRatio,
							renderLeaf
						}) : renderLeaf(node.second)
					})
				]
			});
		}
		//#endregion
		//#region src/client/pane-context.ts
		/** Which split pane a conversation subtree belongs to (read by its header utilities). */
		/** The pane id of the surrounding PaneWorkspace leaf; null outside a pane. */
		const PaneContext = (0, react.createContext)(null);
		//#endregion
		//#region src/client/session-model.ts
		/**
		* The Session the main view shows: the one whose `mainView` retention is held.
		* The Session Controller owns selection; `ui-session` publishes the same fact
		* as the current Session binding (its `publishMain`).
		* @param state - the Session list snapshot.
		* @returns the current main-view Session id, or undefined while none is selected.
		*/
		function mainSessionIdOf(state) {
			for (const id of state.ids) if ((state.byId[id]?.retainedBy.mainView ?? 0) > 0) return id;
		}
		/**
		* The Session ids whose Session is still a blank new-conversation entry.
		* @param state - the Session list snapshot.
		* @returns the blank Session ids.
		*/
		function blankSessionIdsOf(state) {
			const ids = /* @__PURE__ */ new Set();
			for (const id of state.ids) if (state.byId[id]?.blank === true) ids.add(id);
			return ids;
		}
		//#endregion
		//#region src/client/use-pane-state.ts
		/** The shared pane store read as an external-store snapshot. */
		/**
		* Subscribe one component to the shared pane tree. The subscribe/getSnapshot
		* closures are stable per store, so uSES neither re-subscribes nor re-reads
		* on every render.
		* @param paneStore - the shared split-tree store instance.
		* @returns the pane layout snapshot.
		*/
		function usePaneState(paneStore) {
			const subscribe = (0, react.useCallback)((listener) => paneStore.subscribe(listener), [paneStore]);
			const getSnapshot = (0, react.useCallback)(() => paneStore.getSnapshot(), [paneStore]);
			return (0, react.useSyncExternalStore)(subscribe, getSnapshot);
		}
		//#endregion
		//#region \0dsh-css:src/client/PaneWorkspace.module.css.mjs
		const css$1 = "._0n3KuW_host{flex:1;min-width:0;min-height:0;padding:8px;display:flex}._0n3KuW_singleSurface{--drop-pad:8px;flex-direction:column;flex:1;min-width:0;min-height:0;display:flex;position:relative}._0n3KuW_pane{background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);border-radius:10px;flex-direction:column;flex:1;min-width:0;min-height:0;display:flex;position:relative;overflow:hidden}._0n3KuW_pane>*{flex:1;min-width:0;min-height:0}._0n3KuW_pane[data-focused]{border-color:var(--dsw-static-deepseek-500)}._0n3KuW_fullscreenHost{flex-direction:column;flex:1;min-width:0;min-height:0;display:flex;position:relative}._0n3KuW_pane._0n3KuW_paneFullscreen{background:0 0;border-color:#0000;border-radius:0}._0n3KuW_heroHeader{z-index:2;align-items:center;display:flex;position:absolute;top:11px;right:48px}._0n3KuW_heroActions{flex:none;align-items:center;gap:8px;display:flex}._0n3KuW_headerButton{box-sizing:border-box;border-radius:var(--dsw-radius-sm);cursor:pointer;width:28px;height:28px;color:var(--dsw-alias-label-secondary);background:0 0;border:none;flex:none;order:1;justify-content:center;align-items:center;gap:4px;padding:0;font-size:12px;line-height:18px;display:inline-flex}._0n3KuW_headerButton svg{width:15px;height:15px}@media (hover:hover){._0n3KuW_headerButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}._0n3KuW_headerButton:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active)}._0n3KuW_headerButton:disabled{cursor:not-allowed;opacity:.4}";
		const tagId$1 = "@dsh-external/dsh-split-panes/PaneWorkspace.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$1) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@dsh-external/dsh-split-panes";
			tag.dataset.pluginCss = tagId$1;
			tag.textContent = css$1;
			document.head.appendChild(tag);
		}
		var PaneWorkspace_module_css_default = {
			"fullscreenHost": "_0n3KuW_fullscreenHost",
			"headerButton": "_0n3KuW_headerButton",
			"heroActions": "_0n3KuW_heroActions",
			"heroHeader": "_0n3KuW_heroHeader",
			"host": "_0n3KuW_host",
			"pane": "_0n3KuW_pane",
			"paneFullscreen": "_0n3KuW_paneFullscreen",
			"singleSurface": "_0n3KuW_singleSurface"
		};
		//#endregion
		//#region src/client/PaneButtons.tsx
		/**
		* The pane-header affordances registered into the core's own
		* `conversation.session.header.utilities` list: split horizontal, fullscreen
		* and close — the right-aligned utility group, immediately left of the
		* right-sidebar expand control (the corner seat). They reuse that control's
		* compact 28px button face (see .headerButton). They operate the ONE shared
		* pane tree through the plugin's injected store.
		*/
		/** The pane whose header this button renders in — never the global focused pane. */
		function useHeaderPaneId(state) {
			return (0, react.useContext)(PaneContext) ?? focusedPaneIdOf(state);
		}
		/** One header icon button: the same compact Button + Tooltip the sidebar chrome uses. */
		function PaneIconButton(props) {
			const { label, onClick, pressed, children } = props;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Tooltip, {
				label,
				side: "bottom",
				delayMs: 500,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {
					size: "sm",
					className: PaneWorkspace_module_css_default.headerButton,
					style: {
						width: 28,
						height: 28,
						padding: 0
					},
					"aria-label": label,
					"aria-pressed": pressed,
					onClick,
					children
				})
			});
		}
		/** Split the focused pane left | right. The one split entry. */
		function SplitPaneButton({ paneStore, paneActions, useSessions, startNewSession, t }) {
			const state = usePaneState(paneStore);
			const paneId = useHeaderPaneId(state);
			const main = useSessions(mainSessionIdOf);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneIconButton, {
				label: t("pane.split.horizontal"),
				onClick: () => {
					if (paneId === void 0) return;
					paneActions.splitPane(paneId, "horizontal", state.root.type === "leaf" ? main ?? null : null);
					startNewSession();
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconSplitHorizontal16, {})
			});
		}
		/** Split the focused pane top over bottom: the same glyph rotated 90 degrees. */
		function SplitVerticalButton({ paneStore, paneActions, useSessions, startNewSession, t }) {
			const state = usePaneState(paneStore);
			const paneId = useHeaderPaneId(state);
			const main = useSessions(mainSessionIdOf);
			if (state.root.type === "leaf") return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneIconButton, {
				label: t("pane.split.vertical"),
				onClick: () => {
					if (paneId === void 0) return;
					paneActions.splitPane(paneId, "vertical", state.root.type === "leaf" ? main ?? null : null);
					startNewSession();
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconSplitVertical16, {})
			});
		}
		/** Show this pane alone while the split tree stays intact. */
		function FullscreenPaneButton({ paneStore, paneActions, t }) {
			const state = usePaneState(paneStore);
			const paneId = useHeaderPaneId(state);
			if (state.root.type === "leaf" || paneId === void 0) return null;
			const full = state.fullscreenPaneId === paneId;
			const label = full ? t("pane.fullscreen.exit") : t("pane.fullscreen");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneIconButton, {
				label,
				pressed: full,
				onClick: () => {
					paneActions.toggleFullscreen(paneId);
				},
				children: full ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconFullscreenExit16, {}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconFullscreen16, {})
			});
		}
		/** Close this pane (no-op on a single pane). */
		function ClosePaneButton({ paneStore, closePane, t }) {
			const state = usePaneState(paneStore);
			const paneId = useHeaderPaneId(state);
			if (state.root.type === "leaf" || paneId === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneIconButton, {
				label: t("pane.close"),
				onClick: () => {
					closePane(paneId);
				},
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconCloseFillRegular, { size: 14 })
			});
		}
		//#endregion
		//#region \0dsh-css:src/client/PaneDropOverlay.module.css.mjs
		const css = ".H5V95q_layer{z-index:30;pointer-events:none;position:absolute;inset:0}.H5V95q_center,.H5V95q_left,.H5V95q_right,.H5V95q_top,.H5V95q_bottom{border:1px solid var(--dsw-static-deepseek-500);background:color-mix(in srgb, var(--dsw-static-deepseek-500) 12%, transparent);border-radius:10px;position:absolute}.H5V95q_center{inset:20%}.H5V95q_left{left:var(--drop-pad,0px);right:calc(50% + 3px);top:var(--drop-pad,0px);bottom:var(--drop-pad,0px)}.H5V95q_right{left:calc(50% + 3px);right:var(--drop-pad,0px);top:var(--drop-pad,0px);bottom:var(--drop-pad,0px)}.H5V95q_top{left:var(--drop-pad,0px);right:var(--drop-pad,0px);top:var(--drop-pad,0px);bottom:calc(50% + 3px)}.H5V95q_bottom{left:var(--drop-pad,0px);right:var(--drop-pad,0px);top:calc(50% + 3px);bottom:var(--drop-pad,0px)}.H5V95q_center,.H5V95q_left,.H5V95q_right,.H5V95q_top,.H5V95q_bottom{transition:left .15s ease-out,right .15s ease-out,top .15s ease-out,bottom .15s ease-out}";
		const tagId = "@dsh-external/dsh-split-panes/PaneDropOverlay.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@dsh-external/dsh-split-panes";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var PaneDropOverlay_module_css_default = {
			"bottom": "H5V95q_bottom",
			"center": "H5V95q_center",
			"layer": "H5V95q_layer",
			"left": "H5V95q_left",
			"right": "H5V95q_right",
			"top": "H5V95q_top"
		};
		//#endregion
		//#region src/client/PaneDropOverlay.tsx
		/**
		* Drop-zone overlay for session drag & drop (PiUI parity): while a session is
		* dragged over a pane, a ref-driven leaf overlay highlights the drop target —
		* the CENTER rectangle replaces the pane's session, the four EDGE halves
		* split to that side. The overlay owns its zone state so high-frequency
		* dragover events never re-render the expensive pane subtree; the pane calls
		* `setZone` through an imperative handle.
		*/
		/** Inner half-size of the central hit zone, normalized (40% x 40% area). */
		const PANE_CENTER_HALF = .2;
		/**
		* Resolve which drop zone a normalized point inside a pane falls into.
		* @param xRel - normalized X relative to the pane, 0-1.
		* @param yRel - normalized Y relative to the pane, 0-1.
		* @returns the zone, or null outside the pane.
		*/
		function resolveDropZone(xRel, yRel) {
			if (xRel < 0 || xRel > 1 || yRel < 0 || yRel > 1) return null;
			if (Math.abs(xRel - .5) < PANE_CENTER_HALF && Math.abs(yRel - .5) < PANE_CENTER_HALF) return "center";
			const dLeft = xRel;
			const dRight = 1 - xRel;
			const dTop = yRel;
			const dBottom = 1 - yRel;
			const min = Math.min(dLeft, dRight, dTop, dBottom);
			if (min === dLeft) return "left";
			if (min === dRight) return "right";
			if (min === dTop) return "top";
			return "bottom";
		}
		/** The overlay itself: pointer-transparent so it never blocks pane clicks. */
		const PaneDropOverlay = (0, react.forwardRef)(function PaneDropOverlay(_props, ref) {
			const [zone, setZone] = (0, react.useState)(null);
			(0, react.useImperativeHandle)(ref, () => ({ setZone(next) {
				setZone((prev) => prev === next ? prev : next);
			} }), []);
			return zone === null ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DropZoneVisual, { zone });
		});
		/** The pure highlight: center box or edge half, brand blue, 150ms morph. */
		const DropZoneVisual = (0, react.memo)(function DropZoneVisual({ zone }) {
			const area = (() => {
				switch (zone) {
					case "center": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: PaneDropOverlay_module_css_default.center });
					case "left": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: PaneDropOverlay_module_css_default.left });
					case "right": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: PaneDropOverlay_module_css_default.right });
					case "top": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: PaneDropOverlay_module_css_default.top });
					case "bottom": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: PaneDropOverlay_module_css_default.bottom });
				}
			})();
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: PaneDropOverlay_module_css_default.layer,
				"data-drop-zone": zone,
				children: area
			});
		});
		//#endregion
		//#region src/client/PaneWorkspace.tsx
		/**
		* PaneWorkspace — the plugin's occupant of the `main` keyed slot's
		* `conversation` cell (priority -1). It owns the split tree, focus routing and
		* drag & drop only — no conversation markup, no session data.
		*
		* Every pane renders the core's own `main.conversation` slot — the whole
		* original conversation page — under the framework's `SessionProvider` seat:
		* the pane's SessionReference (ctx.sessions.retain) is the scope binding. The
		* outlet is borrowed through this entry's children table (see index.ts). One
		* path covers both states — the single full-bleed pane is the tree with one leaf.
		*
		* FOCUS MODEL (OpenCode): the focused pane mirrors the main-view Session.
		*   - the main view selects the Session (Session Controller mainView retention);
		*     with one leaf the workspace just shows it — no routing at all;
		*   - clicking a pane focuses it and selects its Session as the main view;
		*   - clicking a side-bar Session binds the focused pane (other panes stay
		*     pinned); a Session drag onto a pane replaces it or splits to that side.
		*/
		/** HTML5 data-transfer type the side-bar session rows carry. */
		const SESSION_DRAG_TYPE = "application/x-dsh-session";
		/** The side-bar row behind a DOM event target, or null. */
		function sessionRowOf(target) {
			return target?.closest?.("[data-row-key^=\"session:\"]");
		}
		/** The session id a side-bar row stands for (data-row-key="session:<id>"). */
		function sessionIdFromRow(row) {
			const key = row.getAttribute("data-row-key") ?? "";
			return key.startsWith("session:") ? key.slice(8) : null;
		}
		/**
		* The blank/hero pane bar: the core hides its header chrome for a blank
		* Session (hideChrome) and renders none without a Session. These panes still
		* need the split entry: the same compact button face as the header utilities,
		* absolutely placed immediately LEFT of the right-sidebar expand control.
		*/
		function PaneHeader(props) {
			const { paneId, split, fullscreen, current, actions, closePane, t } = props;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: PaneWorkspace_module_css_default.heroHeader,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: PaneWorkspace_module_css_default.heroActions,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneIconButton, {
							label: t("pane.split.horizontal"),
							onClick: () => {
								actions.splitPane(paneId, "horizontal", split ? null : current ?? null);
							},
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconSplitHorizontal16, {})
						}),
						split && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneIconButton, {
							label: t("pane.split.vertical"),
							onClick: () => {
								actions.splitPane(paneId, "vertical", split ? null : current ?? null);
							},
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconSplitVertical16, {})
						}),
						split && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneIconButton, {
							label: fullscreen ? t("pane.fullscreen.exit") : t("pane.fullscreen"),
							pressed: fullscreen,
							onClick: () => {
								actions.toggleFullscreen(paneId);
							},
							children: fullscreen ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconFullscreenExit16, {}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconFullscreen16, {})
						}),
						split && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneIconButton, {
							label: t("pane.close"),
							onClick: () => {
								closePane(paneId);
							},
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconCloseFillRegular, { size: 14 })
						})
					]
				})
			});
		}
		/**
		* Retain a SessionReference for the lifetime of the pane session and hand it
		* to the SessionProvider seat. Undefined = the explicitly absent (hero) binding.
		*/
		function useSessionReference(retain, sessionId) {
			const [reference, setReference] = (0, react.useState)(void 0);
			(0, react.useEffect)(() => {
				if (sessionId === void 0) {
					setReference(void 0);
					return;
				}
				const held = retain(sessionId);
				setReference(held);
				return () => {
					held.release();
					setReference((current) => current === held ? void 0 : current);
				};
			}, [retain, sessionId]);
			return reference !== void 0 && reference.sessionId === sessionId ? reference : void 0;
		}
		/** The SessionProvider-wrapped body of one leaf. */
		function PaneLeafConversation(props) {
			const { paneId, sessionId, SessionProvider, renderSlot, retainSession } = props;
			const reference = useSessionReference(retainSession, sessionId);
			if (sessionId !== void 0 && reference === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SessionProvider, {
				session: reference,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneContext.Provider, {
					value: paneId,
					children: renderSlot("main.conversation", {})
				})
			});
		}
		/**
		* Session drag & drop wiring for one pane (PiUI drop model): while a session is
		* dragged over the pane, a ref-driven overlay highlights the target zone —
		* CENTER replaces the pane's session, the four EDGE halves split to that side
		* with the dropped session landing in the NEW pane (focus follows the drop).
		*/
		function usePaneDrop(leaf, single, current, actions, openSession) {
			const overlayRef = (0, react.useRef)(null);
			const zoneRef = (0, react.useRef)(null);
			const writeZone = (zone) => {
				if (zoneRef.current === zone) return;
				zoneRef.current = zone;
				overlayRef.current?.setZone(zone);
			};
			const zoneAt = (event) => {
				const rect = event.currentTarget.getBoundingClientRect();
				if (rect.width <= 0 || rect.height <= 0) return null;
				return resolveDropZone((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
			};
			const onDragOver = (event) => {
				if (!Array.from(event.dataTransfer.types).includes("application/x-dsh-session")) return;
				event.preventDefault();
				event.dataTransfer.dropEffect = "move";
				writeZone(zoneAt(event));
			};
			const onDragLeave = (event) => {
				const related = event.relatedTarget;
				if (related !== null && event.currentTarget.contains(related)) return;
				writeZone(null);
			};
			const onDrop = (event) => {
				const sessionId = event.dataTransfer.getData(SESSION_DRAG_TYPE);
				if (sessionId === "") return;
				event.preventDefault();
				const zone = zoneAt(event);
				writeZone(null);
				if (zone === null) return;
				if (zone === "center") {
					if (single) {
						if (current !== sessionId) openSession(sessionId);
					} else if (leaf.sessionId !== sessionId) {
						actions.setPaneSession(leaf.id, sessionId);
						actions.focusPane(leaf.id);
						openSession(sessionId);
					}
					return;
				}
				const anchor = single ? current ?? null : null;
				actions.splitPaneToSide(leaf.id, zone, sessionId, anchor);
				openSession(sessionId);
			};
			return {
				onDragOver,
				onDragLeave,
				onDrop,
				overlay: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneDropOverlay, { ref: overlayRef })
			};
		}
		/** One split leaf: focus frame + pane header + the native Conversation body. */
		function PaneFrame(props) {
			const { leaf, focused, fullscreen = false, current, blankIds, SessionProvider, renderSlot, retainSession, actions, openSession, closePane, t } = props;
			const { onDragOver, onDragLeave, onDrop, overlay } = usePaneDrop(leaf, false, current, actions, openSession);
			const needsOwnHeader = leaf.sessionId === null || blankIds.has(leaf.sessionId);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: fullscreen ? `${PaneWorkspace_module_css_default.pane} ${PaneWorkspace_module_css_default.paneFullscreen}` : PaneWorkspace_module_css_default.pane,
				"data-focused": focused || void 0,
				onPointerDown: () => {
					actions.focusPane(leaf.id);
					if (leaf.sessionId !== null) openSession(leaf.sessionId);
				},
				onDragOver,
				onDragLeave,
				onDrop,
				children: [
					needsOwnHeader && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneHeader, {
						paneId: leaf.id,
						split: true,
						fullscreen,
						current,
						actions,
						closePane,
						t
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneLeafConversation, {
						paneId: leaf.id,
						sessionId: leaf.sessionId ?? void 0,
						SessionProvider,
						renderSlot,
						retainSession
					}),
					overlay
				]
			});
		}
		/** The single full-bleed surface: the main-view Session's Conversation. */
		function SinglePane(props) {
			const { leaf, current, blankIds, SessionProvider, renderSlot, retainSession, actions, openSession, closePane, t } = props;
			const { onDragOver, onDragLeave, onDrop, overlay } = usePaneDrop(leaf, true, current, actions, openSession);
			const needsOwnHeader = current === void 0 || blankIds.has(current);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: PaneWorkspace_module_css_default.singleSurface,
				onDragOver,
				onDragLeave,
				onDrop,
				children: [
					needsOwnHeader && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneHeader, {
						paneId: leaf.id,
						split: false,
						fullscreen: false,
						current,
						actions,
						closePane,
						t
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneLeafConversation, {
						paneId: leaf.id,
						sessionId: current,
						SessionProvider,
						renderSlot,
						retainSession
					}),
					overlay
				]
			});
		}
		/**
		* Render the conversation column: one full-bleed pane, or the split tree.
		* @param props - composed slot props (see PaneWorkspaceProps).
		* @returns the pane surface wrapping the native conversation.
		*/
		function PaneWorkspace({ useSessions, paneStore, paneActions, openSession, closePane, retainSession, SessionProvider, renderSlot, t }) {
			const state = usePaneState(paneStore);
			const mainSessionId = useSessions(mainSessionIdOf);
			const blankKey = useSessions((s) => [...blankSessionIdsOf(s)].join(","));
			const blankIds = (0, react.useMemo)(() => new Set(blankKey === "" ? [] : blankKey.split(",")), [blankKey]);
			const stateRef = (0, react.useRef)(state);
			stateRef.current = state;
			(0, react.useEffect)(() => {
				if (mainSessionId === void 0) return;
				const tree = stateRef.current;
				if (tree.root.type === "leaf") return;
				const paneId = focusedPaneIdOf(tree);
				if (paneId === void 0) return;
				const focused = allLeaves(tree.root).find((leaf) => leaf.id === paneId);
				if (focused === void 0 || focused.sessionId === mainSessionId) return;
				paneActions.setPaneSession(paneId, mainSessionId);
			}, [mainSessionId, paneActions]);
			(0, react.useEffect)(() => {
				if (mainSessionId === void 0 || !blankIds.has(mainSessionId)) return;
				const tree = stateRef.current;
				if (tree.root.type === "leaf") return;
				const paneId = focusedPaneIdOf(tree);
				if (paneId === void 0) return;
				const focused = allLeaves(tree.root).find((leaf) => leaf.id === paneId);
				if (focused !== void 0 && focused.sessionId === null) paneActions.setPaneSession(paneId, mainSessionId);
			}, [
				mainSessionId,
				blankIds,
				state,
				paneActions
			]);
			(0, react.useEffect)(() => {
				const onClick = (event) => {
					const row = sessionRowOf(event.target);
					if (row === null) return;
					const tree = stateRef.current;
					if (tree.root.type === "leaf") return;
					const sessionId = sessionIdFromRow(row);
					if (sessionId === null) return;
					const paneId = focusedPaneIdOf(tree);
					if (paneId === void 0) return;
					paneActions.setPaneSession(paneId, sessionId);
				};
				document.addEventListener("click", onClick, true);
				return () => {
					document.removeEventListener("click", onClick, true);
				};
			}, [paneActions]);
			const root = state.root;
			const fullscreenLeaf = state.fullscreenPaneId === null ? null : allLeaves(root).find((leaf) => leaf.id === state.fullscreenPaneId) ?? null;
			if (fullscreenLeaf !== null) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: PaneWorkspace_module_css_default.fullscreenHost,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneFrame, {
					leaf: fullscreenLeaf,
					focused: true,
					fullscreen: true,
					current: mainSessionId,
					blankIds,
					SessionProvider,
					renderSlot,
					retainSession,
					actions: paneActions,
					openSession,
					closePane,
					t
				})
			});
			if (root.type === "leaf") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SinglePane, {
				leaf: root,
				current: mainSessionId,
				blankIds,
				SessionProvider,
				renderSlot,
				retainSession,
				actions: paneActions,
				openSession,
				closePane,
				t
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: PaneWorkspace_module_css_default.host,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SplitContainer, {
					node: root,
					dividerLabel: t("pane.split.divider"),
					onSetRatio: (splitId, ratio) => {
						paneActions.setRatio(splitId, ratio);
					},
					renderLeaf: (leaf) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PaneFrame, {
						leaf,
						focused: state.focusedPaneId === leaf.id,
						current: mainSessionId,
						blankIds,
						SessionProvider,
						renderSlot,
						retainSession,
						actions: paneActions,
						openSession,
						closePane,
						t
					}, leaf.id)
				})
			});
		}
		//#endregion
		//#region src/client/locales.ts
		const zh = {
			"pane.split.horizontal": "左右分屏",
			"pane.split.vertical": "上下分屏",
			"pane.close": "关闭窗格",
			"pane.fullscreen": "窗格全屏",
			"pane.fullscreen.exit": "退出全屏",
			"pane.split.divider": "调整分屏比例"
		};
		const en = {
			"pane.split.horizontal": "Split horizontal",
			"pane.split.vertical": "Split vertical",
			"pane.close": "Close pane",
			"pane.fullscreen": "Fullscreen pane",
			"pane.fullscreen.exit": "Exit fullscreen",
			"pane.split.divider": "Resize split"
		};
		//#endregion
		//#region src/client/index.ts
		/**
		* Close one pane, then hand the main view to the newly focused pane's Session.
		* The pointerdown that preceded the close made the CLOSED pane's Session the
		* main view (sidebar highlight), so re-select the remaining focused pane's.
		*/
		function closePaneWithSync(paneStore, paneActions, openSession, paneId) {
			paneActions.closePane(paneId);
			const next = paneStore.getSnapshot();
			const focused = allLeaves(next.root).find((leaf) => leaf.id === focusedPaneIdOf(next));
			if (focused?.sessionId != null) openSession(focused.sessionId);
		}
		/** Dictionary namespace owned by this plugin (pane chrome copy). */
		const NS = "panes";
		/** Priority of the `main` keyed slot's `conversation` cell: lowest wins. */
		const TAKEOVER_PRIORITY = -1;
		/** Services required by the panes plugin. */
		const inject = [
			"slots",
			"locale",
			"sessions",
			"uiSession"
		];
		/**
		* Register the pane workspace as the `main` keyed slot's `conversation`
		* occupant (priority -1 shadows ui-conversation's ConversationPanel), plus the
		* Session-bound pane Conversation body and the global split shortcuts.
		* @param ctx - Client root context.
		*/
		function apply(ctx) {
			const paneStore = createPaneLayoutStore().create();
			const paneActions = paneStore.actions;
			const paneTree = () => paneStore.getSnapshot();
			const openSession = (sessionId) => {
				ctx.get("uiWorkspace")?.openSession(sessionId);
			};
			const retainSession = (sessionId) => ctx.sessions.retain(sessionId, {
				source: "splitPanes",
				facets: { conversation: true }
			});
			const startNewSession = () => {
				ctx.get("uiWorkspace")?.startSession();
			};
			const closePane = (paneId) => closePaneWithSync(paneStore, paneActions, openSession, paneId);
			const operations = {
				openSession,
				paneStore,
				paneActions,
				retainSession,
				startNewSession,
				closePane
			};
			const splitFocused = (direction) => {
				const state = paneTree();
				const paneId = focusedPaneIdOf(state);
				if (paneId === void 0) return;
				const anchor = state.root.type === "leaf" ? mainSessionIdOf(ctx.sessions.list.getSnapshot()) ?? null : null;
				paneActions.splitPane(paneId, direction, anchor);
				startNewSession();
			};
			const closeFocused = () => {
				const state = paneTree();
				if (state.root.type === "leaf") return;
				const paneId = focusedPaneIdOf(state);
				if (paneId !== void 0) closePane(paneId);
			};
			const toggleFullscreen = () => {
				const paneId = focusedPaneIdOf(paneTree());
				if (paneId !== void 0) paneActions.toggleFullscreen(paneId);
			};
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "ui-panes: dictionaries");
			ctx.slots.register({
				name: "main",
				key: "conversation",
				priority: TAKEOVER_PRIORITY,
				locale: NS,
				children: {},
				inject: () => operations
			}, PaneWorkspace);
			const mainEntry = ctx.slots.entries("main").find((entry) => entry.component === PaneWorkspace);
			const mainChildren = mainEntry?.children;
			if (mainEntry !== void 0) mainEntry.children = {
				...mainChildren ?? {},
				"main.conversation": {
					kind: "single",
					scope: "session-maybe"
				}
			};
			ctx.slots.inject("conversation.session.header.utilities", function* () {
				yield ctx.slots.register({
					name: "conversation.session.header.utilities",
					id: "panes-split",
					order: 1e3,
					locale: NS,
					inject: () => operations
				}, SplitPaneButton);
				yield ctx.slots.register({
					name: "conversation.session.header.utilities",
					id: "panes-split-v",
					order: 1001,
					locale: NS,
					inject: () => operations
				}, SplitVerticalButton);
				yield ctx.slots.register({
					name: "conversation.session.header.utilities",
					id: "panes-fullscreen",
					order: 1002,
					locale: NS,
					inject: () => operations
				}, FullscreenPaneButton);
				yield ctx.slots.register({
					name: "conversation.session.header.utilities",
					id: "panes-close",
					order: 1003,
					locale: NS,
					inject: () => operations
				}, ClosePaneButton);
			});
			ctx.effect(() => {
				const onKeyDown = (event) => {
					if (event.key === "Escape" && paneTree().fullscreenPaneId !== null) {
						event.preventDefault();
						toggleFullscreen();
						return;
					}
					if (!(event.metaKey || event.ctrlKey) || !event.shiftKey) return;
					const target = event.target;
					if (target !== null && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
					switch (event.key) {
						case "ArrowRight":
							event.preventDefault();
							splitFocused("horizontal");
							break;
						case "ArrowDown":
							event.preventDefault();
							splitFocused("vertical");
							break;
						case "w":
						case "W":
							event.preventDefault();
							closeFocused();
							break;
						default: return;
					}
				};
				window.addEventListener("keydown", onKeyDown);
				return () => {
					window.removeEventListener("keydown", onKeyDown);
				};
			}, "ui-panes: shortcuts");
		}
		//#endregion
		exports.apply = apply;
		exports.closePaneWithSync = closePaneWithSync;
		exports.inject = inject;
		return module.exports;
	}
});
