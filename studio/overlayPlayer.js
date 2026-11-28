// Shared by the studio and the standalone HTML presentation.
export function mountOverlay(anchor, baseWidth, view, activate, closed) {
  const opener = document.activeElement
  const dialog = document.createElement('dialog')
  dialog.className = 'op-proto-overlay'
  dialog.setAttribute('aria-label', view.name)
  Object.assign(dialog.style, {
    position: 'fixed',
    inset: '0',
    margin: '0',
    width: '100%',
    height: '100%',
    maxWidth: 'none',
    maxHeight: 'none',
    border: '0',
    padding: '0',
    background: 'transparent',
    overflow: 'hidden'
  })
  const region = document.createElement('div')
  const box = document.createElement('div')
  const image = document.createElement('img')
  image.src = view.image
  image.alt = view.name
  image.draggable = false
  const { color, position, dismiss } = view.overlay
  Object.assign(region.style, {
    position: 'absolute',
    overflow: 'hidden',
    display: 'flex',
    justifyContent: position.endsWith('LEFT')
      ? 'flex-start'
      : position.endsWith('RIGHT')
        ? 'flex-end'
        : 'center',
    alignItems: position.startsWith('TOP')
      ? 'flex-start'
      : position.startsWith('BOTTOM')
        ? 'flex-end'
        : 'center',
    backgroundColor: 'rgba(' + [color.r * 255, color.g * 255, color.b * 255, color.a].join(',') + ')'
  })
  Object.assign(box.style, { position: 'relative', flex: 'none', overflow: 'hidden' })
  Object.assign(image.style, {
    display: 'block',
    width: '100%',
    height: '100%',
    maxWidth: 'none',
    maxHeight: 'none'
  })
  box.append(image)
  for (const link of view.links) {
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute('aria-label', link.name)
    Object.assign(button.style, {
      position: 'absolute',
      border: '0',
      background: 'transparent',
      padding: '0',
      cursor: 'pointer',
      left: link.left + '%',
      top: link.top + '%',
      width: link.width + '%',
      height: link.height + '%'
    })
    button.addEventListener('click', () => activate(link))
    box.append(button)
  }
  function resize() {
    const rect = anchor.getBoundingClientRect()
    const scale = Math.min(
      rect.width / Math.max(baseWidth, 1),
      rect.width / Math.max(view.width, 1),
      rect.height / Math.max(view.height, 1)
    )
    Object.assign(region.style, {
      left: rect.left + 'px',
      top: rect.top + 'px',
      width: rect.width + 'px',
      height: rect.height + 'px'
    })
    Object.assign(box.style, { width: view.width * scale + 'px', height: view.height * scale + 'px' })
  }
  region.append(box)
  dialog.append(region)
  document.body.append(dialog)
  dialog.showModal()
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(anchor)
  window.addEventListener('resize', resize)
  let outside = false,
    finished = false
  dialog.addEventListener('pointerdown', (event) => {
    outside = !box.contains(event.target)
  })
  dialog.addEventListener('click', (event) => {
    if (dismiss && outside && !box.contains(event.target)) close()
  })
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    close()
  })
  function close() {
    if (finished) return
    finished = true
    observer.disconnect()
    window.removeEventListener('resize', resize)
    dialog.close()
    dialog.remove()
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    closed()
  }
  if (
    view.motion &&
    view.motion.mode !== 'instant' &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    const start =
      view.motion.mode === 'push' ? { transform: 'translateX(100%)', opacity: 0 } : { opacity: 0 }
    box.animate([start, { transform: 'translateX(0)', opacity: 1 }], {
      duration: view.motion.duration,
      easing: view.motion.easing
    })
  }
  return close
}
