import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { templates } from '../src/templates.ts'
import { describe, expect, it } from 'vitest'
import { exportArchive, importArchive } from '../src/archives.ts'
import { renderStyles } from '../src/render.ts'
import { checkBundle, parseProject } from '../src/validate.ts'
import { readZip } from '../src/zip.ts'

describe('bundled example sites', () => {
  for (const { id: name } of templates) {
    it('validates and exports ' + name, async () => {
      const root = resolve('examples', name)
      const project = parseProject(await readFile(join(root, 'site.json')))
      const files = new Map<string, Blob>()
      for (const asset of project.assets) files.set(asset.id, new Blob([await readFile(join(root, asset.file))], { type: asset.mediaType }))
      const bundle = await checkBundle({ project, files })
      for (const format of ['editable', 'static'] as const) {
        const bytes = await exportArchive(bundle, format)
        const roundTrip = await importArchive(new Blob([bytes]), name + '.zip')
        expect(roundTrip.project).toEqual(project)
        for (const [id, original] of files) {
          expect(Buffer.compare(Buffer.from(await roundTrip.files.get(id)!.arrayBuffer()), Buffer.from(await original.arrayBuffer()))).toBe(0)
        }
        const archive = readZip(bytes)
        expect(archive.paths.has('DESIGN.md')).toBe(true)
        const guide = new TextDecoder().decode(archive.extract('DESIGN.md'))
        expect(guide).toContain('npm run validate -- "/path/to/extracted/site.json"')
        expect(guide).toContain('project.schema.json')
        if (format === 'editable') {
          expect(archive.paths.has('AGENTS.md')).toBe(true)
          expect(archive.paths.has('FORMAT.md')).toBe(true)
          expect(archive.paths.has('project.schema.json')).toBe(true)
        }
        expect(archive.paths.has('index.html')).toBe(format === 'static')
        if (format === 'static') {
          const css = new TextDecoder().decode(archive.extract('styles.css'))
          expect(css).toBe(renderStyles(project))
          expect(css).toContain('.hero.has-image .hero-inner')
          expect(css).toMatch(/@media\s*\(max-width:\s*620px\)/)
        }
        const destination = process.env.OPENPAGE_QA_DIR
        if (destination) {
          const output = resolve(destination)
          await mkdir(output, { recursive: true })
          await writeFile(join(output, name + '-' + format + '.zip'), bytes)
          if (format === 'static') {
            for (const path of archive.paths) {
              const file = join(output, name, path)
              await mkdir(dirname(file), { recursive: true })
              await writeFile(file, archive.extract(path))
            }
          }
        }
      }
    })
  }
})
