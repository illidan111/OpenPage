import type { Theme } from './model.ts'

export function selectPreset(theme: Theme, preset: Theme['preset']): Theme {
  return { ...theme, preset }
}

export function resetThemeOverrides(theme: Theme): Theme {
  return { preset: theme.preset }
}

export function hasThemeOverrides(theme: Theme): boolean {
  return Boolean(Object.keys(theme.colors ?? {}).length || theme.font || theme.spacing || theme.radius)
}

const sans = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
const serif = 'Georgia, "Times New Roman", serif'
const mono = '"SFMono-Regular", Consolas, "Liberation Mono", monospace'

export const themeInfo = {
  studio: {
    label: 'Studio', description: 'Clean, confident, and spacious',
    background: '#f6f8fc', surface: '#ffffff', text: '#142539', accent: '#165c68',
    display: sans, body: sans, radius: '1.15rem', spacing: 1, tracking: '-0.055em', weight: 720,
  },
  editorial: {
    label: 'Editorial', description: 'Warm paper and classic type',
    background: '#faf7f0', surface: '#f0eadc', text: '#251812', accent: '#20593d',
    display: serif, body: sans, radius: '.35rem', spacing: 1.04, tracking: '-0.043em', weight: 400,
  },
  signal: {
    label: 'Signal', description: 'Graphic contrast and sharp edges',
    background: '#111417', surface: '#1b2025', text: '#f4f6f8', accent: '#c6f262',
    display: mono, body: sans, radius: '0px', spacing: .91, tracking: '-0.07em', weight: 700,
  },
} as const

export function themeTokens(theme: Theme) {
  const preset = themeInfo[theme.preset]
  const display = theme.font ? { sans, serif, mono }[theme.font] : preset.display
  const body = theme.font === 'mono' ? mono : preset.body
  const colors = { background: preset.background, surface: preset.surface, text: preset.text, accent: preset.accent, ...theme.colors }
  const radius = theme.radius ? { square: '0px', soft: '.7rem', round: '1.8rem' }[theme.radius] : preset.radius
  const spacing = theme.spacing ? { compact: .72, normal: 1, airy: 1.34 }[theme.spacing] : preset.spacing
  return { ...colors, display, body, radius, spacing, tracking: preset.tracking, weight: preset.weight }
}

function contrastText(color: string): string {
  const channels = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16) / 255)
  const [red, green, blue] = channels.map((channel) => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
  return .2126 * red + .7152 * green + .0722 * blue > .179 ? '#101311' : '#ffffff'
}

export function themeCss(theme: Theme): string {
  const tokens = themeTokens(theme)
  const properties = { ...tokens, 'on-accent': contrastText(tokens.accent) }
  return ':root{' + Object.entries(properties).map(([name, value]) => '--' + name + ':' + value).join(';') + '}'
}
