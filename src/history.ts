import { limits, type Bundle, type Project } from './model.ts'

export type History = {
  past: Project[]
  present: Project
  future: Project[]
  files: Map<string, Blob>
  group?: object
}

export function startHistory(bundle: Bundle): History {
  return { past: [], present: bundle.project, future: [], files: bundle.files }
}

function retainedFiles(projects: Project[], files: Map<string, Blob>): Map<string, Blob> {
  const ids = new Set(projects.flatMap((project) => project.assets.map((asset) => asset.id)))
  return new Map([...files].filter(([id]) => ids.has(id)))
}

export function record(history: History, project: Project, addedFiles?: Map<string, Blob>, group?: object): History {
  const serialized = JSON.stringify(project)
  if (project === history.present || serialized === JSON.stringify(history.present)) return history
  const coalescing = Boolean(group && group === history.group && history.past.length)
  const past = coalescing ? [...history.past] : [...history.past, history.present].slice(-60)
  if (coalescing && serialized === JSON.stringify(past.at(-1))) {
    past.pop()
    group = undefined
  }
  const available = addedFiles ? new Map([...history.files, ...addedFiles]) : history.files
  let files = retainedFiles([...past, project], available)
  while (past.length && [...files.values()].reduce((total, blob) => total + blob.size, 0) > limits.totalAssetBytes * 2) {
    past.shift()
    files = retainedFiles([...past, project], available)
  }
  return { past, present: project, future: [], files, group }
}

export function undo(history: History): History {
  const previous = history.past.at(-1)
  if (!previous) return history
  return { ...history, past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future], group: undefined }
}

export function redo(history: History): History {
  const [next, ...future] = history.future
  if (!next) return history
  return { ...history, past: [...history.past, history.present], present: next, future, group: undefined }
}

export function currentBundle(history: History): Bundle {
  return { project: history.present, files: history.files }
}
