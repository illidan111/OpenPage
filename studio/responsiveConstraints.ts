import type { ConstraintType, SceneGraph } from '@open-pencil/scene-graph'
import { isConstraintEligible } from '@open-pencil/scene-graph/constraints'
import { lockedFrame, type EdgeFinding } from './responsiveLayout'
export type TrialPin = 'MIN' | 'MAX' | 'STRETCH'
export interface ConstraintTrial {
  id: string
  name: string
  before: ConstraintType
  after: TrialPin
}

export function suggestConstraint(
  graph: SceneGraph,
  frameId: string,
  width: number,
  finding: EdgeFinding
): ConstraintTrial | undefined {
  const frame = graph.getNode(frameId),
    node = graph.getNode(finding.id)
  if (
    !frame ||
    !node ||
    node.parentId !== frameId ||
    !node.visible ||
    node.rotation ||
    node.flipX ||
    !['FRAME', 'RECTANGLE', 'TEXT', 'INSTANCE'].includes(node.type) ||
    lockedFrame(graph, node.id) ||
    !isConstraintEligible(graph, node) ||
    frame.width === width
  )
    return
  const margin = frame.width - (node.x + node.width)
  if (node.x < -0.5 || margin < -0.5) return
  let after: TrialPin
  if (node.width >= frame.width / 2 && width - node.x - margin >= 1) after = 'STRETCH'
  else if (finding.right && !finding.left && width - margin >= node.width) after = 'MAX'
  else if (finding.left && !finding.right && node.x + node.width <= width) after = 'MIN'
  else return
  if (after === node.horizontalConstraint) return
  return { id: node.id, name: node.name, before: node.horizontalConstraint, after }
}

export function trialAvailable(graph: SceneGraph, frameId: string, trial: ConstraintTrial) {
  const node = graph.getNode(trial.id)
  return (
    !!node &&
    node.visible &&
    node.parentId === frameId &&
    node.horizontalConstraint === trial.before &&
    isConstraintEligible(graph, node) &&
    !lockedFrame(graph, node.id)
  )
}
