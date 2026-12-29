import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/** DSH 0.4.0 core sources: the plugin's dev baseline. Tests resolve the
 *  core's TypeScript source (not bundled lib) so contract drift shows at once. */
const core = fileURLToPath(new URL('./.dev/core-0.4.0', import.meta.url))
const primitivesStub = fileURLToPath(new URL('./tests/stubs/ui-primitives.tsx', import.meta.url))

/** Resolve @deepseek-ai/* to the 0.4.0 source tree (package /client, /types and /src/* shapes). */
function dshCoreSource() {
  const candidates = (pkg: string, rest: string): string[] => {
    if (rest === 'client') return [join(core, pkg, 'src/client/index.ts')]
    if (rest === 'types') return [join(core, pkg, 'src/types.ts')]
    if (rest.startsWith('src/')) return [join(core, pkg, rest)]
    if (rest !== '') return []
    return [join(core, pkg, 'src/client/index.ts'), join(core, pkg, 'src/index.ts')]
  }
  return {
    name: 'dsh-core-source',
    enforce: 'pre' as const,
    resolveId(id: string) {
      if (id === '@deepseek-ai/dsh-client-ui-primitives/client') return primitivesStub
      if (!id.startsWith('@deepseek-ai/')) return null
      const parts = id.slice('@deepseek-ai/'.length).split('/')
      const pkg = parts[0] as string
      const rest = parts.slice(1).join('/')
      for (const path of candidates(pkg, rest)) {
        if (existsSync(path)) return path
      }
      return null
    },
  }
}

export default defineConfig({
  test: {
    include: ['tests/**/*.spec.ts', 'tests/**/*.spec.tsx'],
    environment: 'node',
    pool: 'threads',
  },
  plugins: [dshCoreSource()],
  resolve: {
    // Single react across the plugin tree and the linked core sources: two
    // module instances would null the hooks dispatcher.
    dedupe: ['react', 'react-dom', 'react/jsx-runtime'],
  },
})