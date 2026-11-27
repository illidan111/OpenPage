import { newId, newProject, type Bundle } from './model.ts'
import { checkBundle, projectFrom } from './validate.ts'

const documents = import.meta.glob('../examples/*/site.json', { import: 'default' })
const assets = import.meta.glob<string>('../examples/*/assets/*', { eager: true, query: '?url&no-inline', import: 'default' })

export const templates = [
  { id: 'coffee', name: 'Sunday Coffee', category: 'Business', description: 'Neighbourhood café' },
  { id: 'portfolio', name: 'Alex Rivera', category: 'Portfolio', description: 'Developer' },
  { id: 'services', name: 'Northline Studio', category: 'Studio', description: 'Interior design' },
  { id: 'festival', name: 'Design Festival', category: 'Events', description: 'Design festival' },
  { id: 'lattice', name: 'Lattice Studio', category: 'Studio', description: 'Brand design' },
  { id: 'type', name: 'The Type Magazine', category: 'Editorial', description: 'Magazine' },
  { id: 'clay', name: 'Kiln House', category: 'Studio', description: 'Ceramics' },
  { id: 'table', name: 'Tavola', category: 'Business', description: 'Restaurant' },
  { id: 'stage', name: 'After Hours', category: 'Events', description: 'Live performance' },
  { id: 'ridge', name: 'Ridge Notes', category: 'Editorial', description: 'Travel journal' },
  { id: 'wave', name: 'Shortwave', category: 'Business', description: 'Product' },
  { id: 'mira', name: 'Mira Vale', category: 'Portfolio', description: 'Illustration' },
  { id: 'margin', name: 'Margin Office', category: 'Business', description: 'Consulting' },
  { id: 'verse', name: 'Verse Night', category: 'Events', description: 'Reading series' },
  { id: 'atlas', name: 'Atlas Mono', category: 'Portfolio', description: 'Writing' },
] as const

export type Template = (typeof templates)[number]
export type TemplateId = Template['id'] | 'blank'
const cached = new Map<Exclude<TemplateId, 'blank'>, Promise<Bundle>>()

async function fetchTemplate(id: Exclude<TemplateId, 'blank'>): Promise<Bundle> {
  const root = '../examples/' + id + '/'
  const project = projectFrom(structuredClone(await documents[root + 'site.json']()))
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
