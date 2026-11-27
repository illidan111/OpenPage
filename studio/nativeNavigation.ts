type Guid = { sessionID: number; localID: number }
type Navigation = {
  id?: Guid
  isDeleted?: boolean
  event?: { interactionType?: string }
  actions?: { connectionType?: string; navigationType?: string; transitionNodeID?: Guid }[]
}

// Manage simple on-click navigation while preserving overlays, variables and compound actions.
function navigation(entry: unknown): entry is Navigation {
  if (!entry || typeof entry !== 'object') return false
  const reaction = entry as Navigation
  const action = reaction.actions?.[0]
  return !reaction.isDeleted && reaction.event?.interactionType === 'ON_CLICK' &&
    reaction.actions?.length === 1 && action?.connectionType === 'INTERNAL_NODE' &&
    (action.navigationType ?? 'NAVIGATE') === 'NAVIGATE' && !!action.transitionNodeID
}

export function importedTarget(reactions: unknown): string | undefined {
  if (!Array.isArray(reactions)) return
  const guid = reactions.find(navigation)?.actions?.[0]?.transitionNodeID
  if (guid) return guid.sessionID + ':' + guid.localID
}

export function replaceNavigation(original: unknown[], target: Guid | undefined, newId: () => Guid) {
  const keep = original.filter(entry => !navigation(entry))
  if (!target) return keep
  const previous = original.find(navigation)
  return [...keep, {
    id: previous?.id ?? newId(),
    event: { interactionType: 'ON_CLICK' },
    actions: [{ connectionType: 'INTERNAL_NODE', navigationType: 'NAVIGATE',
      transitionType: 'INSTANT_TRANSITION', transitionNodeID: target }]
  }]
}
