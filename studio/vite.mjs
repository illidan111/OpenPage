import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'

const archive = new URL('./vendor/studio-0.17.0.zip', import.meta.url)
const types = { html:'text/html', js:'application/javascript', mjs:'application/javascript', css:'text/css', wasm:'application/wasm',
  json:'application/json', webmanifest:'application/manifest+json', png:'image/png', svg:'image/svg+xml', ico:'image/x-icon',
  ttf:'font/ttf', woff2:'font/woff2', md:'text/plain', txt:'text/plain' }

function storageEntry(bytes, entry) {
  return Buffer.from(bytes).toString('utf8').replace('</head>', '<link rel="stylesheet" href="../backup.css"><script type="module" src="' + entry + '"></script></head>')
}
export function designStudio() {
  return {
    name: 'openpage-local-design-studio',
    configureServer(server) {
      let files
      server.middlewares.use(async (request, response, next) => {
        const path = (request.url ?? '').split('?')[0]
        if (path === '/studio') { response.writeHead(308, {Location:'/studio/'}).end(); return }
        if (!path.startsWith('/studio/') || path === '/studio/versionStore.ts') return next()
        files ??= unzipSync(readFileSync(archive))
        const name = path.slice('/studio/'.length) || 'index.html'
        if (!Object.hasOwn(files, name)) { response.writeHead(404).end(); return }
        response.setHeader('Content-Type', types[name.split('.').at(-1)] ?? 'application/octet-stream')
        if (request.method === 'HEAD') return response.end()
        if (name !== 'index.html') return response.end(Buffer.from(files[name]))
        try { response.end(await server.transformIndexHtml(path, storageEntry(files[name], '/src/studioStorage.tsx'))) }
        catch (error) { next(error) }
      })
    },
    generateBundle(_options, bundle) {
      const runtime = unzipSync(readFileSync(archive))
      const html = storageEntry(runtime['index.html'], '../assets/studio-storage.js')
      const revision = value => createHash('sha256').update(value).digest('hex').slice(0, 32)
      const entries = [{url:'../backup.css', revision:revision(readFileSync(new URL('../public/backup.css', import.meta.url)))}]
      const visited = new Set()
      function include(name) {
        if (visited.has(name)) return
        visited.add(name)
        const chunk = bundle[name]
        if (!chunk || chunk.type !== 'chunk') throw Error('Missing backup module: ' + name)
        entries.push({url:'../' + name, revision:revision(chunk.code)})
        for (const dep of [...chunk.imports, ...chunk.dynamicImports]) if (bundle[dep]) include(dep)
      }
      include('assets/studio-storage.js')
      const original = Buffer.from(runtime['sw.js']).toString('utf8')
      if (!original.includes('precacheAndRoute([')) throw Error('Unsupported studio precache format.')
      const sw = original.replace('precacheAndRoute([', 'precacheAndRoute([' + entries.map(e=>JSON.stringify(e)).join(',') + ',')
        .replace(/url:"index\.html",revision:"[a-f0-9]+"/, 'url:"index.html",revision:"' + revision(html) + '"')
      for (const [name, source] of Object.entries(runtime)) {
        this.emitFile({ type:'asset', fileName:'studio/' + name, source: name === 'index.html' ? html : name === 'sw.js' ? sw : source })
      }
    },
  }
}
