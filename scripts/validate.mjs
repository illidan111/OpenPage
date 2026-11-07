import { open } from 'node:fs/promises'
import { basename, dirname, resolve } from 'node:path'
import { limits } from '../src/model.ts'
import { checkBundle, parseProject } from '../src/validate.ts'

async function readWithin(path, limit) {
  const handle = await open(path, 'r')
  try {
    const info = await handle.stat()
    if (!info.isFile() || info.size > limit) throw new Error(basename(path) + ' exceeds its file size limit.')
    const data = Buffer.alloc(info.size + 1)
    const { bytesRead } = await handle.read(data, 0, data.length, 0)
    if (bytesRead !== info.size) throw new Error(basename(path) + ' changed during validation.')
    return data.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

try {
  const paths = process.argv.slice(2)
  if (!paths.length) throw new Error('Usage: npm run validate -- path/to/site.json [more/site.json ...]')
  for (const path of paths) {
    const project = parseProject(await readWithin(path, limits.jsonBytes))
    const files = new Map()
    let total = 0
    for (const asset of project.assets) {
      const bytes = await readWithin(resolve(dirname(path), asset.file), Math.min(limits.assetBytes, limits.totalAssetBytes - total))
      total += bytes.length
      files.set(asset.id, new Blob([bytes], { type: asset.mediaType }))
    }
    await checkBundle({ project, files })
    console.log(path + ' — valid (' + project.pages.length + ' page(s), ' + project.assets.length + ' image(s))')
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
