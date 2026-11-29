import { strToU8, zipSync, type Zippable } from 'fflate'
import { agentMetadata } from './agentHandoff.ts'
import { limits, type Bundle, type Project } from './model.ts'
import { renderPage, renderStyles } from './render.ts'
import { themeInfo, themeTokens } from './themes.ts'
import { checkBundle, parseProject, serializeProject } from './validate.ts'
import { readZip } from './zip.ts'

export function designMarkdown(project: Project): string {
  const preset = themeInfo[project.theme.preset]
  const tokens = themeTokens(project.theme)
  const lines = [
    '# OpenPage design guide', '',
    'Edit `site.json` to change this site. It is the authoritative editable document. Preserve the version, stable IDs, and asset paths.', '',
    '## Theme', '',
    '- Preset: ' + preset.label + ' — ' + preset.description,
    '- Background: `' + tokens.background + '`',
    '- Surface: `' + tokens.surface + '`',
    '- Text: `' + tokens.text + '`',
    '- Accent: `' + tokens.accent + '`',
    '- Display font: `' + tokens.display + '`',
    '- Body font: `' + tokens.body + '`',
    '- Spacing multiplier: `' + tokens.spacing + '`',
    '- Corner radius: `' + tokens.radius + '`',
    '', '## Page structure', '',
  ]
  for (const page of project.pages) {
    lines.push('### `' + page.slug + '.html`', '')
    for (const section of page.sections) {
      lines.push('- `' + section.id + '` · `' + section.type + '`'
        + (section.hidden ? ' · hidden' : '')
        + (section.style?.flow ? ' · flow ' + section.style.flow : '')
        + (section.style?.gap !== undefined ? ' · gap ' + section.style.gap + ' px' : '')
        + (section.style ? ' · alignment ' + (section.style.align ?? 'default')
          + ', padding ' + (section.style.padding ?? 'default') + ', tone ' + (section.style.tone ?? 'default') : ''))
    }
    lines.push('')
  }
  lines.push(
    '## Editing rules', '',
    '- Use plain text and descriptive image alt text.',
    '- Use existing section types, theme tokens, and supported link formats.',
    '- Review the rendered site at desktop and mobile widths.',
    '- Keep referenced images under `assets/` and leave IDs stable across revisions.', '',
    '## External agent handoff', '',
    'The editable project ZIP includes `AGENTS.md`, `FORMAT.md`, and `project.schema.json`. Read those files before changing `site.json`. The schema describes the document structure. OpenPage import also checks links, asset references, and image files.', '',
    'If you have the OpenPage source repository, its optional validator can check the extracted project from the repository directory.', '',
    '```sh',
    'npm run validate -- "/path/to/extracted/site.json"',
    '```', '',
    'Put `site.json` at the root of the new ZIP and keep its referenced files under `assets/`. Import that ZIP in the OpenPage editor to verify the result.', '',
  )
  return lines.join('\n')
}

export async function exportArchive(bundle: Bundle, kind: 'editable' | 'static'): Promise<Uint8Array<ArrayBuffer>> {
  await checkBundle(bundle)
  const { project, files } = bundle
  const content: Zippable = {
    'site.json': strToU8(serializeProject(project)),
    'DESIGN.md': strToU8(designMarkdown(project)),
  }
  if (kind === 'editable') {
    for (const [file, value] of Object.entries(agentMetadata)) content[file] = strToU8(value)
  }
  if (kind === 'static') {
    content['styles.css'] = strToU8(renderStyles(project))
    const assets = new Map(project.assets.map((asset) => [asset.id, './' + asset.file]))
    for (const page of project.pages) {
      content[page.slug + '.html'] = strToU8(renderPage(project, page, { mode: 'static', assetUrl: (id) => assets.get(id) }))
    }
  }
  for (const asset of project.assets) content[asset.file] = [new Uint8Array(await files.get(asset.id)!.arrayBuffer()), { level: 0 }]
  const zipped = zipSync(content, { mtime: new Date(1980, 0, 1) })
  if (zipped.length > limits.archiveBytes) throw new Error('The ZIP archive exceeds 36 MB.')
  return new Uint8Array(zipped)
}

export async function importArchive(file: Blob, name: string, current?: Bundle): Promise<Bundle> {
  if (/\.json$/i.test(name)) {
    if (file.size > limits.jsonBytes) throw new Error('site.json exceeds 1 MB.')
    const project = parseProject(new Uint8Array(await file.arrayBuffer()))
    const available = new Map(current?.project.assets.map((asset) => [asset.file, asset]))
    const files = new Map<string, Blob>()
    for (const asset of project.assets) {
      const existing = available.get(asset.file)
      const blob = existing && existing.mediaType === asset.mediaType ? current?.files.get(existing.id) : undefined
      if (!blob) throw new Error('Image “' + asset.file + '” is unavailable. Import a ZIP containing site.json and its images.')
      files.set(asset.id, blob)
    }
    return checkBundle({ project, files })
  }
  if (!/\.zip$/i.test(name)) throw new Error('Choose a ZIP archive or a site.json file.')
  if (file.size > limits.archiveBytes) throw new Error('ZIP archive exceeds 36 MB.')
  const archive = readZip(new Uint8Array(await file.arrayBuffer()))
  const project = parseProject(archive.extract('site.json'))
  const expected = new Set(project.assets.map((asset) => asset.file))
  for (const path of archive.paths) {
    if (path.startsWith('assets/') && path !== 'assets/' && !expected.has(path)) throw new Error('Unexpected image “' + path + '” is not listed in site.json.')
  }
  const files = new Map<string, Blob>()
  for (const asset of project.assets) {
    files.set(asset.id, new Blob([archive.extract(asset.file)], { type: asset.mediaType }))
  }
  return checkBundle({ project, files }, true)
}
