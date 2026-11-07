import { newId, newProject, type Bundle } from './model.ts'
import { checkBundle, projectFrom } from './validate.ts'

const documents = import.meta.glob('../examples/*/site.json', { eager: true, import: 'default' })
const assets = import.meta.glob<string>('../examples/*/assets/*', { eager: true, query: '?url&no-inline', import: 'default' })

export const templates = [
  { id: 'blank', name: 'Blank page', description: 'Start with an empty canvas.', preset: 'studio' },
  { id: 'coffee', name: 'Sunday Coffee', description: 'Warm editorial site for a neighborhood coffee bar.', preset: 'editorial' },
  { id: 'portfolio', name: 'Alex Rivera', description: 'High-contrast portfolio for an independent developer.', preset: 'signal' },
  { id: 'services', name: 'Northline Studio', description: 'A polished service business site with pricing and FAQ.', preset: 'studio' },
] as const
export type TemplateId = (typeof templates)[number]['id']
const cached = new Map<Exclude<TemplateId, 'blank'>, Promise<Bundle>>()

async function fetchTemplate(id: Exclude<TemplateId, 'blank'>): Promise<Bundle> {
  const root = '../examples/' + id + '/'
  const project = projectFrom(structuredClone(documents[root + 'site.json']))
  const files = new Map<string, Blob>()
  for (const asset of project.assets) {
    const path = assets[root + asset.file]
    if (!path) throw new Error('Template image “' + asset.file + '” is unavailable.')
    const response = await fetch(path)
    if (!response.ok) throw new Error('Could not load template image “' + asset.file + '”.')
    files.set(asset.id, new Blob([await response.arrayBuffer()], { type: asset.mediaType }))
  }
  return checkBundle({ project, files })
}

export function previewTemplate(id: Exclude<TemplateId, 'blank'>): Promise<Bundle> {
  const existing = cached.get(id)
  if (existing) return existing
  const pending = fetchTemplate(id).catch((error) => {
    cached.delete(id)
    throw error
  })
  cached.set(id, pending)
  return pending
}

export async function loadTemplate(id: TemplateId): Promise<Bundle> {
  if (id === 'blank') return { project: newProject(), files: new Map() }
  const { project, files } = await previewTemplate(id)
  return { project: { ...structuredClone(project), id: newId('site') }, files }
}
