// The data and images are included in the same document as this player.
const views = JSON.parse(document.getElementById('screen-data').textContent)
const animations = JSON.parse(document.getElementById('motion-data').textContent)
const overlays = []
const trail = []
let playing
const current = () => (Object.hasOwn(views, location.hash.slice(1)) ? location.hash.slice(1) : 'screen-1')
function clearPlayback() {
  playing?.abort()
  playing = undefined
  while (overlays.length) overlays.at(-1).close()
}
function goBack() {
  if (overlays.length) {
    overlays.at(-1).close()
    return
  }
  if (trail.length) location.hash = trail.at(-1)
}
addEventListener('hashchange', (event) => {
  clearPlayback()
  const old = new URL(event.oldURL).hash.slice(1) || 'screen-1',
    next = current()
  if (old !== next && views[old]) {
    if (trail.at(-1) === next) trail.pop()
    else trail.push(old)
  }
  document.getElementById(next)?.querySelector('header a')?.focus({ preventScroll: true })
})
async function follow(link) {
  const action = link.action ?? 'navigate'
  if (action === 'close') {
    overlays.at(-1)?.close()
    return
  }
  if (action === 'back') {
    goBack()
    return
  }
  const target = views[link.target],
    source = views[current()]
  if (!target || !source) return
  const stage = document.getElementById(current()).querySelector('main')
  const image = stage.querySelector('img')
  const nextImage = document.getElementById(link.target).querySelector('main img')
  if (action === 'overlay') {
    if (overlays.some((v) => v.id === link.target)) return
    const entry = { id: link.target }
    entry.close = mountOverlay(
      image,
      source.width,
      { ...target, image: nextImage.src, motion: link.motion },
      follow,
      () => {
        const i = overlays.indexOf(entry)
        if (i >= 0) overlays.splice(i, 1)
      }
    )
    overlays.push(entry)
    return
  }
  const fromOverlay = overlays.length > 0
  clearPlayback()
  const task = new AbortController()
  playing = task
  try {
    if (!fromOverlay && link.motion)
      await playTransition(
        stage,
        image.src,
        nextImage.src,
        animations[link.key]?.frames ?? [],
        link.motion,
        task.signal
      )
  } finally {
    if (!task.signal.aborted) location.hash = link.target
  }
}
document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-link],header a')
  if (!el || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
    return
  if (!el.hasAttribute('data-link')) {
    clearPlayback()
    return
  }
  const link = views[el.closest('section').id]?.links.find((l) => l.key === el.dataset.link)
  if (link) {
    event.preventDefault()
    void follow(link)
  }
})
