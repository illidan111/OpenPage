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
    action?.connectionType === 'INTERNAL_NODE' &&
    (action.navigationType ?? 'NAVIGATE') === 'NAVIGATE' &&
    !!action.transitionNodeID
  )
}
function actionOf(reactions: unknown) {
  return Array.isArray(reactions)
    ? (reactions.find(navigation)?.actions?.[0] as Action | undefined)
    : undefined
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
  settings?: Motion
) {
  const keep = original.filter((entry) => !navigation(entry))
  if (!target) return keep
  const previous = original.find(navigation)
  const options = settings ?? linkMotion(undefined, original)
  return [
    ...keep,
    {
      id: previous?.id ?? newId(),
      event: { interactionType: 'ON_CLICK' },
      stateManagementVersion: 1,
      actions: [
        {
          connectionType: 'INTERNAL_NODE',
          navigationType: 'NAVIGATE',
          transitionNodeID: target,
          transitionType: transitions[options.mode],
          easingType: curves[options.easing],
          transitionDuration: options.duration / 1000
        }
      ]
    }
  ]
}
