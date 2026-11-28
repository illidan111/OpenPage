// Overlay-only frames are assets of a screen. Keep them out of sequential playback.
export function primaryScreens<
  T extends { id: string; startsFlow?: boolean; links: { action?: string; target: string }[] }
>(screens: T[]) {
  const overlays = new Set<string>(),
    destinations = new Set<string>()
  for (const screen of screens)
    for (const link of screen.links) {
      if (link.action === 'overlay') overlays.add(link.target)
      else if (!link.action || link.action === 'navigate') destinations.add(link.target)
    }
  const visible = screens.filter((s) => s.startsFlow || !overlays.has(s.id) || destinations.has(s.id))
  const ordinary = visible.length ? visible : screens
  return [...ordinary.filter((s) => s.startsFlow), ...ordinary.filter((s) => !s.startsFlow)]
}
