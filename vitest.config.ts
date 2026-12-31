import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/** Installed DSH 0.4.0 packages: tests resolve their TypeScript sources (the
 *  packages ship src/*), not the harness-wrapped lib/client.js bundles. */
const modules = fileURLToPath(new URL('./node_modules/@deepseek-ai', import.meta.url))
const primitivesStub = fileURLToPath(new URL('./tests/stubs/ui-primitives.tsx', import.meta.url))

/** Map @deepseek-ai/* imports to the installed package sources; the real
 *  ui-primitives module pulls in the whole icon set, so stub it for tests. */
function dshCoreSource() {
  const candidates = (pkg: string, rest: string): string[] => {
    if (rest === 'client') return [join(modules, pkg, 'src/client/index.ts')]
    if (rest === 'types') return [join(modules, pkg, 'src/types.ts')]
    if (rest.startsWith('src/')) return [join(modules, pkg, rest)]
    if (rest !== '') return []
    return [join(modules, pkg, 'src/client/index.ts'), join(modules, pkg, 'src/index.ts')]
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
    // Single react across the plugin tree and the core sources: two module
    // instances would null the hooks dispatcher.
    dedupe: ['react', 'react-dom', 'react/jsx-runtime'],
  },
})
