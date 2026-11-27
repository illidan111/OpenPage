// Self-contained so the same player can travel in a downloaded HTML prototype.
export async function playTransition(stage, from, to, frames, motion, signal) {
  if (!motion || motion.mode === 'instant' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const images = await Promise.all(
    [from, ...frames, to].map(
      (src) =>
        new Promise((resolve, reject) => {
          const image = new Image()
          image.onload = () => resolve(image)
          image.onerror = () => reject(new Error('Could not load animation frame'))
          image.src = src
        })
    )
  )
  if (signal?.aborted) return
  const bounds = stage.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const canvas = document.createElement('canvas')
  Object.assign(canvas.style, {
    position: 'fixed',
    left: bounds.left + 'px',
    top: bounds.top + 'px',
    width: bounds.width + 'px',
    height: bounds.height + 'px',
    pointerEvents: 'none',
    zIndex: '2'
  })
  const ratio = Math.min(devicePixelRatio || 1, 2, 2048 / Math.max(bounds.width, bounds.height))
  canvas.width = Math.max(1, Math.round(bounds.width * ratio))
  canvas.height = Math.max(1, Math.round(bounds.height * ratio))
  canvas.setAttribute('aria-hidden', 'true')
  stage.append(canvas)
  const ctx = canvas.getContext('2d')
  const last = images.length - 1
  const style = getComputedStyle(stage)
  const availableWidth = bounds.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  const availableHeight = bounds.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
  const fit = (image) => {
    const scale = Math.min(1, availableWidth / image.naturalWidth, availableHeight / image.naturalHeight)
    return [image.naturalWidth * scale, image.naturalHeight * scale]
  }
  const start = fit(images[0]),
    end = fit(images[last])
  function ease(t) {
    // Invert the cubic timing curve's x coordinate before evaluating y.
    if (motion.easing === 'linear') return t
    const x1 = motion.easing === 'ease-out' ? 0 : 0.42,
      x2 = motion.easing === 'ease-in' ? 1 : 0.58
    let lo = 0,
      hi = 1
    for (let i = 0; i < 12; i++) {
      const u = (lo + hi) / 2,
        s = 1 - u
      if (3 * s * s * u * x1 + 3 * s * u * u * x2 + u * u * u < t) lo = u
      else hi = u
    }
    const u = (lo + hi) / 2
    return (3 - 2 * u) * u * u
  }
  try {
    if (!ctx) return
    ctx.scale(ratio, ratio)
    await new Promise((resolve) => {
      let raf = 0
      const startTime = performance.now()
      function finish() {
        cancelAnimationFrame(raf)
        signal?.removeEventListener('abort', finish)
        resolve()
      }
      signal?.addEventListener('abort', finish, { once: true })
      function draw(now) {
        if (signal?.aborted) {
          finish()
          return
        }
        const t = Math.min(1, (now - startTime) / motion.duration),
          p = ease(Math.max(0, t))
        const w = start[0] + (end[0] - start[0]) * p,
          h = start[1] + (end[1] - start[1]) * p
        const x = (bounds.width - w) / 2,
          y = (bounds.height - h) / 2
        ctx.globalAlpha = 1
        ctx.fillStyle = getComputedStyle(stage).backgroundColor
        if (ctx.fillStyle === 'rgba(0, 0, 0, 0)') ctx.fillStyle = '#f1f2f4'
        ctx.fillRect(0, 0, bounds.width, bounds.height)
        if (motion.mode === 'push') {
          ctx.save()
          ctx.beginPath()
          ctx.rect(x, y, w, h)
          ctx.clip()
          ctx.drawImage(images[0], x - w * p, y, w, h)
          ctx.drawImage(images[last], x + w * (1 - p), y, w, h)
          ctx.restore()
        } else {
          const pos = p * last,
            index = Math.min(last - 1, Math.floor(pos))
          ctx.drawImage(images[index], x, y, w, h)
          ctx.globalAlpha = pos - index
          ctx.drawImage(images[index + 1], x, y, w, h)
        }
        if (t === 1) finish()
        else raf = requestAnimationFrame(draw)
      }
      draw(startTime)
    })
  } finally {
    canvas.remove()
  }
}
