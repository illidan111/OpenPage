import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('.', import.meta.url)),
  out = resolve(process.argv[2])
await mkdir(out, { recursive: true })
await build({
  entryPoints: [join(root, 'entry.mjs')],
  outfile: join(out, 'quickjs.mjs'),
  bundle: true,
  platform: 'browser',
  format: 'esm',
  minify: true,
  target: 'es2022'
})
const packages = [
  'quickjs-emscripten-core',
  '@jitl/quickjs-ffi-types',
  '@jitl/quickjs-singlefile-browser-release-sync'
]
let licenses = ''
for (const name of packages)
  licenses += name + '\n' + (await readFile(join(root, 'node_modules', name, 'LICENSE'), 'utf8')) + '\n'
await writeFile(join(out, 'LICENSE.txt'), licenses)
