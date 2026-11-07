import type { Bundle, Project } from './model.ts'

export function createSaveQueue(write: (bundle: Bundle) => Promise<void>) {
  let stored: Project | undefined
  let pending: { project: Project; result: Promise<void> } | undefined
  let tail = Promise.resolve()

  return {
    markStored(project: Project) { stored = project },
    isStored(project: Project) { return !pending && project === stored },
    enqueue(bundle: Bundle): Promise<void> {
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

export async function flushLatest(read: () => Bundle | undefined, write: (bundle: Bundle) => Promise<void>): Promise<void> {
  let current = read()
  while (current) {
    await write(current)
    const latest = read()
    if (latest?.project === current.project) return
    current = latest
  }
}
