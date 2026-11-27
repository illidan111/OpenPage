import { type Bundle, type Page } from './model.ts'
import { stageDesign } from './studioTransfer.ts'
import { renderPage, renderStyles } from './render.ts'

function dataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function designFile(bundle: Bundle, page: Page): Promise<File> {
  const images = new Map<string, string>()
  for (const section of page.sections) {
    if (section.hidden) continue
    const refs = section.type === 'gallery' ? section.content.items : section.type === 'hero' && section.content.image ? [section.content.image] : []
    for (const { assetId } of refs) {
      if (images.has(assetId)) continue
      const image = bundle.files.get(assetId)
      if (!image) throw new Error('A page image is missing.')
      images.set(assetId, await dataURL(image))
    }
  }
  const html = renderPage(bundle.project, page, { mode: 'static', assetUrl: id => images.get(id) })
    .replace('<link rel="stylesheet" href="./styles.css">', () => '<style>' + renderStyles(bundle.project) + '</style>')
  const name = page.slug === 'index' ? bundle.project.name : bundle.project.name + ' – ' + page.title
  return new File([html], name.replace(/[\\/:*?"<>|]/g, ' ').trim() + '.html', { type: 'text/html' })
}

export async function openDesignCopy(bundle: Bundle, page: Page, width: number) {
  const transfer = await stageDesign(await designFile(bundle, page), width)
  location.assign('./studio/#/?transfer=' + encodeURIComponent(transfer))
}
