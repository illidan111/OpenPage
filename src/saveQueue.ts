import type { Bundle, Project } from './model.ts'

export function createSaveQueue<T extends Bundle>(write: (bundle: T) => Promise<void>) {
  let stored: Project | undefined
  let pending: { project: Project; result: Promise<void> } | undefined
  let tail = Promise.resolve()

  return {
    markStored(project: Project) { stored = project },
    settled() { return tail },
    isStored(project: Project) { return !pending && project === stored },
    enqueue(bundle: T): Promise<void> {
      const { project } = bundle
      if (pending?.project === project) return pending.result
      if (!pending && stored === project) return Promise.resolve()
      const result = tail.then(async () => {
        await write(bundle)
        stored = project
      }).finally(() => {
        if (pending?.result === result) pending = undefined
      })
      pending = { project, result }
      tail = result.catch(() => {})
      return result
    },
  }
}

export async function flushLatest(read: () => Bundle | undefined, write: (bundle: Bundle) => Promise<void>, prepare?: () => boolean): Promise<void> {
  let written: Project | undefined
  for (;;) {
    if (prepare && !prepare()) throw new Error('Resolve the current text edit before switching projects.')
    const current = read()
    if (!current || current.project === written) return
    await write(current)
    written = current.project
  }
}
