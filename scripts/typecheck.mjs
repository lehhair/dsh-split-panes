#!/usr/bin/env node
/**
 * Typecheck the plugin's own sources against the DSH 0.4.0 core sources.
 *
 * The core sources in .dev/core-0.4.0 are read as TypeScript in this repo, and
 * the installed core was not compiled with this repo's strictness flags — so
 * tsc reports its own pre-existing strictness noise. Only diagnostics whose
 * path is ours (src/, tests/) fail the check.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const tsc = resolve(root, 'node_modules/typescript/bin/tsc')
const owns = line => /^(?:src|tests)[/\\]/.test(line)

let failed = false
for (const config of ['tsconfig.json', 'tsconfig.client.json']) {
  const result = spawnSync(process.execPath, [tsc, '-p', config, '--noEmit'], { cwd: root, encoding: 'utf8' })
  const own = (result.stdout ?? '').split(/\r?\n/).filter(owns)
  if (own.length > 0) {
    failed = true
    console.error(own.join('\n'))
  }
}
process.exit(failed ? 1 : 0)
