type Guid = { sessionID?: number; localID?: number }
export type LayerRecord = {
  guid?: Guid
  type?: string
  name?: string
  isDeleted?: boolean
  [key: string]: unknown
}
const fields = {
  name: ['name'],
  type: ['type'],
  position: ['transform', 'parentIndex'],
  size: ['size'],
  appearance: [
    'fillPaints',
    'strokePaints',
    'strokeWeight',
    'opacity',
    'visible',
    'cornerRadius',
    'rectangleTopLeftCornerRadius',
    'rectangleTopRightCornerRadius',
    'rectangleBottomLeftCornerRadius',
    'rectangleBottomRightCornerRadius',
    'effects',
    'blendMode'
  ],
  text: ['textData', 'fontSize', 'fontName', 'textAlignHorizontal', 'textAlignVertical'],
  layout: [
    'stackMode',
    'stackSpacing',
    'stackPadding',
    'stackHorizontalPadding',
    'stackVerticalPadding',
    'stackPrimaryAlignItems',
    'stackCounterAlignItems',
    'constraints'
  ],
  interaction: [
    'prototypeInteractions',
    'prototypeStartingPoint',
    'overlayPositionType',
    'overlayRelativePosition',
    'overlayBackgroundInteraction',
    'overlayBackgroundAppearance'
  ]
}
export type Change = { id: string; name: string; kind: 'added' | 'removed' | 'changed'; fields: string[] }
function layerProperty(layer: LayerRecord, key: string) {
  const value = layer[key]
  if (key !== 'prototypeInteractions' || !Array.isArray(value)) return value
  return value
    .filter((reaction) => !reaction.isDeleted)
    .map((reaction) => {
      const { id, stateManagementVersion, isDeleted, ...behavior } = reaction
      return behavior
    })
}
export function compareLayers(before: LayerRecord[], after: LayerRecord[]): Change[] {
  function index(nodes: LayerRecord[]) {
    const map = new Map<string, LayerRecord>()
    for (const n of nodes)
      if (
        n.guid &&
        !n.isDeleted &&
        n.phase !== 'REMOVED' &&
        n.type &&
        !['DOCUMENT', 'NONE'].includes(n.type)
      )
        map.set(n.guid.sessionID + ':' + n.guid.localID, n)
    return map
  }
  const a = index(before),
    b = index(after),
    changes: Change[] = []
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const old = a.get(id),
      next = b.get(id),
      name = next?.name ?? old?.name ?? id
    if (!old || !next) {
      changes.push({ id, name, kind: old ? 'removed' : 'added', fields: [] })
      continue
    }
    const changed = Object.entries(fields)
      .filter(([, keys]) =>
        keys.some((k) => JSON.stringify(layerProperty(old, k)) !== JSON.stringify(layerProperty(next, k)))
      )
      .map(([group]) => group)
    if (changed.length) changes.push({ id, name, kind: 'changed', fields: changed })
  }
  return changes
}
