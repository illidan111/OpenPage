import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'

const archive = new URL('./vendor/studio-0.17.0.zip', import.meta.url)
const types = { html:'text/html', js:'application/javascript', mjs:'application/javascript', css:'text/css', wasm:'application/wasm',
  json:'application/json', webmanifest:'application/manifest+json', png:'image/png', svg:'image/svg+xml', ico:'image/x-icon',
  ttf:'font/ttf', woff2:'font/woff2', md:'text/plain', txt:'text/plain' }

export function designStudio() {
  return {
    name: 'openpage-local-design-studio',
    configureServer(server) {
      let files
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? '').split('?')[0]
        if (path === '/studio') { response.writeHead(308, {Location:'/studio/'}).end(); return }
        if (!path.startsWith('/studio/')) return next()
        files ??= unzipSync(readFileSync(archive))
        const name = path.slice('/studio/'.length) || 'index.html'
        if (!Object.hasOwn(files, name)) { response.writeHead(404).end(); return }
        response.setHeader('Content-Type', types[name.split('.').at(-1)] ?? 'application/octet-stream')
        response.end(request.method === 'HEAD' ? undefined : Buffer.from(files[name]))
      })
    },
    generateBundle() {
      for (const [name, source] of Object.entries(unzipSync(readFileSync(archive)))) {
        this.emitFile({ type:'asset', fileName:'studio/' + name, source })
      }
    },
  }
}
