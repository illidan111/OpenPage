type Guid = { sessionID: number; localID: number }
export const modes = ['instant', 'smart', 'dissolve', 'push'] as const
export const easings = ['linear', 'ease-in', 'ease-out', 'ease-in-out'] as const
export type Motion = { mode: (typeof modes)[number]; duration: number; easing: (typeof easings)[number] }
export const defaultMotion: Motion = { mode: 'instant', duration: 300, easing: 'ease-out' }
const transitions = {
  instant: 'INSTANT_TRANSITION',
  smart: 'SMART_ANIMATE',
  dissolve: 'DISSOLVE',
  push: 'PUSH_FROM_RIGHT'
}
const curves = {
  linear: 'LINEAR',
  'ease-in': 'IN_CUBIC',
  'ease-out': 'OUT_CUBIC',
  'ease-in-out': 'INOUT_CUBIC'
}

export const actions = ['navigate', 'overlay', 'close', 'back'] as const
export type ClickAction = (typeof actions)[number]
export const placements = [
  'CENTER',
  'TOP_LEFT',
  'TOP_CENTER',
  'TOP_RIGHT',
  'BOTTOM_LEFT',
  'BOTTOM_CENTER',
  'BOTTOM_RIGHT'
] as const
export type Overlay = {
  position: (typeof placements)[number]
  dismiss: boolean
  color: { r: number; g: number; b: number; a: number }
}
export const defaultOverlay: Overlay = {
  position: 'CENTER',
  dismiss: true,
  color: { r: 0, g: 0, b: 0, a: 0.32 }
}
export function readOverlay(
  stored: string | undefined,
  raw: Record<string, unknown>,
  creating = false
): Overlay {
  let source
  try {
    source = stored && JSON.parse(stored)
  } catch {
    /* Use the native settings. */
  }
  const appearance = raw.overlayBackgroundAppearance as
    | { backgroundType?: string; backgroundColor?: Overlay['color'] }
    | undefined
  const hasNative = !!(raw.overlayPositionType || raw.overlayBackgroundInteraction || appearance)
  const defaults =
    creating && !hasNative
      ? defaultOverlay
      : { ...defaultOverlay, dismiss: false, color: { r: 0, g: 0, b: 0, a: 0 } }
  const position = source?.position ?? raw.overlayPositionType
  const color =
    source?.color ??
    (appearance?.backgroundType === 'SOLID_COLOR' ? appearance.backgroundColor : undefined) ??
    defaults.color
  const channel = (key: keyof Overlay['color']) =>
    Number.isFinite(color?.[key]) ? Math.min(1, Math.max(0, color[key])) : defaults.color[key]
  return {
    position: placements.includes(position) ? position : 'CENTER',
    dismiss:
      typeof source?.dismiss === 'boolean'
        ? source.dismiss
        : hasNative
          ? raw.overlayBackgroundInteraction === 'CLOSE_ON_CLICK_OUTSIDE'
          : defaults.dismiss,
    color: { r: channel('r'), g: channel('g'), b: channel('b'), a: channel('a') }
  }
}
export function overlayFields(settings: Overlay) {
  return {
    overlayPositionType: settings.position,
    overlayBackgroundInteraction: settings.dismiss ? 'CLOSE_ON_CLICK_OUTSIDE' : 'NONE',
    overlayBackgroundAppearance: settings.color.a
      ? { backgroundType: 'SOLID_COLOR', backgroundColor: settings.color }
      : { backgroundType: 'NONE' }
  }
}

type Action = {
  connectionType?: string
  navigationType?: string
  transitionNodeID?: Guid
  transitionType?: string
  transitionDuration?: number
  easingType?: string
}
type Navigation = {
  id?: Guid
  isDeleted?: boolean
  event?: { interactionType?: string }
  actions?: Action[]
}

export function motion(input?: Partial<Motion>): Motion {
  return {
    mode: modes.includes(input?.mode!) ? input!.mode! : defaultMotion.mode,
    duration: Number.isFinite(input?.duration)
      ? Math.max(1, Math.min(10000, Math.round(input!.duration!)))
      : 300,
    easing: easings.includes(input?.easing!) ? input!.easing! : defaultMotion.easing
  }
}
function navigation(entry: unknown): entry is Navigation {
  if (!entry || typeof entry !== 'object') return false
  const reaction = entry as Navigation
  const action = reaction.actions?.[0]
  return (
    !reaction.isDeleted &&
    reaction.event?.interactionType === 'ON_CLICK' &&
    reaction.actions?.length === 1 &&
    (action?.connectionType === 'CLOSE' ||
      action?.connectionType === 'BACK' ||
      (action?.connectionType === 'INTERNAL_NODE' &&
        ['NAVIGATE', 'OVERLAY'].includes(action.navigationType ?? 'NAVIGATE') &&
        !!action.transitionNodeID))
  )
}
function actionOf(reactions: unknown) {
  return Array.isArray(reactions)
    ? (reactions.find(navigation)?.actions?.[0] as Action | undefined)
    : undefined
}
export function clickAction(stored: string | undefined, reactions: unknown): ClickAction {
  if (actions.includes(stored as ClickAction)) return stored as ClickAction
  const action = actionOf(reactions)
  if (action?.connectionType === 'CLOSE') return 'close'
  if (action?.connectionType === 'BACK') return 'back'
  return action?.navigationType === 'OVERLAY' ? 'overlay' : 'navigate'
}
export function importedTarget(reactions: unknown) {
  const guid = actionOf(reactions)?.transitionNodeID
  if (guid) return guid.sessionID + ':' + guid.localID
}
export function linkMotion(stored: string | undefined, reactions: unknown): Motion {
  if (stored) {
    try {
      return motion(JSON.parse(stored))
    } catch {
      /* Read the native action. */
    }
  }
  const action = actionOf(reactions)
  return motion({
    mode: modes.find((m) => transitions[m] === action?.transitionType),
    easing: easings.find((e) => curves[e] === action?.easingType),
    duration: action?.transitionDuration === undefined ? undefined : action.transitionDuration * 1000
  })
}
export function replaceNavigation(
  original: unknown[],
  target: Guid | undefined,
  newId: () => Guid,
  settings?: Motion,
  kind: ClickAction = 'navigate'
) {
  const previous = original.find(navigation)
  const keep = original.filter((entry) => entry !== previous)
  const local = kind === 'close' || kind === 'back'
  if (!target && !local) return keep
  const options = settings ?? linkMotion(undefined, original)
  return [
    ...keep,
    {
      id: previous?.id ?? newId(),
      event: { interactionType: 'ON_CLICK' },
      stateManagementVersion: 1,
      actions: local
        ? [{ connectionType: kind === 'close' ? 'CLOSE' : 'BACK' }]
        : [
            {
              connectionType: 'INTERNAL_NODE',
              navigationType: kind === 'overlay' ? 'OVERLAY' : 'NAVIGATE',
              transitionNodeID: target,
              transitionType: transitions[options.mode],
              easingType: curves[options.easing],
              transitionDuration: options.duration / 1000
            }
          ]
    }
  ]
}
