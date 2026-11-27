import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { starterSection, type Bundle, type Project, type SectionType, type Theme } from './model.ts'
import { renderPage } from './render.ts'

const noAsset = () => undefined

export function usePreviewAssets(bundle: Bundle | undefined) {
  const [urls, setUrls] = useState<Map<string, string>>(() => new Map())
  useLayoutEffect(() => {
    const assets = new Map<string, string>()
    for (const [id, file] of bundle?.files ?? []) assets.set(id, URL.createObjectURL(file))
    setUrls(assets)
    return () => { for (const url of assets.values()) URL.revokeObjectURL(url) }
  }, [bundle])
  return urls
}

export function VisualPreview({ html, kind = 'section' }: { html: string; kind?: 'section' | 'template' }) {
  const container = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [height, setHeight] = useState(0)
  const [bodyHeight, setBodyHeight] = useState(0)
  const viewport = kind === 'template' ? 850 : 740

  useEffect(() => {
    const node = container.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry.contentRect.width)
      setHeight(entry.contentRect.height)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const scale = kind === 'section' && bodyHeight ? Math.min(width / viewport, height / bodyHeight) : width / viewport
  const left = Math.max(0, (width - viewport * scale) / 2)
  return <div ref={container} className={'visual-preview ' + kind + '-miniature'} aria-hidden="true">
    <iframe title="Decorative site sample" scrolling="no" tabIndex={-1} sandbox="allow-same-origin" srcDoc={html}
      style={{ width: viewport, height: kind === 'template' ? 640 : Math.max(500, bodyHeight), left, transform: 'scale(' + scale + ')' }}
      onLoad={(event) => setBodyHeight(event.currentTarget.contentDocument?.body?.scrollHeight ?? 0)} />
  </div>
}

export function SectionPreview({ theme, type }: { theme: Theme; type: SectionType }) {
  const html = useMemo(() => {
    const page = { id: 'sample', slug: 'index', title: 'Sample', sections: [starterSection(type)] }
    const project: Project = { version: 1, id: 'sample', name: 'Sample', theme, pages: [page], assets: [] }
    return renderPage(project, page, { mode: 'preview', assetUrl: noAsset, placeholders: true })
  }, [theme, type])
  return <VisualPreview html={html} />
}
