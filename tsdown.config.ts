/**
 * Build for dsh-split-panes (DSH 0.4.0): a Node half with declarations plus a
 * browser half (lib/client.js) wrapped for the harness client-plugin loader.
 * The browser half leaves the module-table externals to require() and inlines
 * everything else; CSS Modules compile through lightningcss and are declared
 * through the module registration's `meta.stylesheets` so DSH's DocumentStyles
 * owns them (refreshed on HMR, removed with the record on unload).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { transform } from 'lightningcss'
import type { UserConfig } from 'tsdown'

const PLUGIN_ID = '@dsh-external/dsh-split-panes'
const PLUGIN_ROOT = fileURLToPath(new URL('.', import.meta.url))

/** Repo-relative, slash-separated id: stable across checkouts (CSS class hashes key on it). */
function stableId(abs: string): string {
  return relative(PLUGIN_ROOT, abs).split(sep).join('/')
}

/** Shared module-table ids a client bundle may require. */
const CLIENT_EXTERNALS = [
  'react', 'react/jsx-runtime', 'react-dom', 'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-slots/client',
  '@deepseek-ai/dsh-client-ui-primitives/client',
  '@deepseek-ai/dsh-client-ui-conversation/client',
  '@deepseek-ai/dsh-client-ui-session/client',
  '@deepseek-ai/dsh-client-ui-layout/client',
  '@deepseek-ai/dsh-client-ui-workspace/client',
  '@deepseek-ai/dsh-client-ui-renderer/client',
  '@deepseek-ai/dsh-client-locale/client',
  '@deepseek-ai/dsh-api-session-controller/client',
  '@deepseek-ai/dsh-session/types',
  '@deepseek-ai/dsh-client-store',
]

const CSS_VIRTUAL_PREFIX = '\0dsh-css:'
const CSS_VIRTUAL_SUFFIX = '.mjs'

interface CompiledCss {
  css: string
  classMap: Record<string, string>
}

/** Compile one CSS Module with the stable, repo-relative path used for its hash and registration key. */
function compileCss(stableName: string): CompiledCss {
  const source = readFileSync(resolve(PLUGIN_ROOT, stableName))
  const { code, exports: cssExports } = transform({
    filename: stableName,
    code: source,
    cssModules: { pattern: '[hash]_[local]' },
    minify: true,
  })
  const classMap: Record<string, string> = {}
  const exports0 = cssExports ?? {}
  for (const local of Object.keys(exports0).sort()) classMap[local] = exports0[local]!.name
  return { css: code.toString(), classMap }
}

/** Scan the client source tree: the registration metadata needs every stylesheet before JS runs. */
function collectCss(dir: string, out: Map<string, CompiledCss>): Map<string, CompiledCss> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = resolve(dir, entry.name)
    if (entry.isDirectory()) collectCss(abs, out)
    else if (entry.name.endsWith('.module.css')) {
      const stableName = stableId(abs)
      out.set(stableName, compileCss(stableName))
    }
  }
  return out
}

const CSS_MODULES = collectCss(resolve(PLUGIN_ROOT, 'src/client'), new Map())
const STYLESHEETS_LITERAL = [...CSS_MODULES]
  .map(([path, { css }]) => `${JSON.stringify(path)}: { text: () => ${JSON.stringify(css)} }`)
  .join(', ')

export default [
  {
    entry: { index: 'src/index.ts' },
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: true,
    clean: true,
    deps: { neverBundle: ['schemastery', 'cordis'] },
  },
  {
    entry: { client: 'src/client/index.ts' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    dts: false,
    clean: false,
    deps: { neverBundle: CLIENT_EXTERNALS, alwaysBundle: (id: string) => !CLIENT_EXTERNALS.includes(id) },
    define: { 'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production') },
    plugins: [{
      name: 'dsh-css-modules-inline',
      resolveId(source: string, importer: string | undefined) {
        if (!source.endsWith('.module.css')) return null
        const abs = importer !== undefined ? resolve(dirname(importer), source) : source
        return CSS_VIRTUAL_PREFIX + stableId(abs) + CSS_VIRTUAL_SUFFIX
      },
      async load(virtualId: string) {
        if (!virtualId.startsWith(CSS_VIRTUAL_PREFIX)) return null
        const stableName = virtualId.slice(CSS_VIRTUAL_PREFIX.length, -CSS_VIRTUAL_SUFFIX.length)
        this.addWatchFile(resolve(PLUGIN_ROOT, stableName))
        const compiled = CSS_MODULES.get(stableName) ?? compileCss(stableName)
        return `export default ${JSON.stringify(compiled.classMap)};`
      },
    }],
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `(() => { const __stylesheets = { ${STYLESHEETS_LITERAL} }; const __meta = { stylesheets: __stylesheets }; window.__ModuleLoader__.load({ id: ${JSON.stringify(PLUGIN_ID)}, meta: () => __meta, factory: (require) => {`,
      footer: `return module.exports; } }); })();`,
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
] satisfies UserConfig[]