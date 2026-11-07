import { createContext, useContext } from 'react'

export type TextCommit = { group: object; report: boolean }
type DraftStatus = 'clean' | 'editing' | 'invalid'
type Draft = {
  group: object
  composing: boolean
  commit: (report: boolean) => boolean
  focus: () => void
}

export function protectPendingEdit(event: BeforeUnloadEvent, pending: boolean) {
  if (!pending) return
  event.preventDefault()
  event.returnValue = true
}

export function createTextDrafts(delay = 650) {
  let current: Draft | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let status: DraftStatus = 'clean'
  const listeners = new Set<() => void>()

  function update(next: DraftStatus) {
    if (status === next) return
    status = next
    for (const listener of listeners) listener()
  }

  function clear() {
    clearTimeout(timer)
    current = undefined
    update('clean')
  }

  function flush(report = true): boolean {
    if (!current) return true
    if (current.composing) return false
    clearTimeout(timer)
    if (!current.commit(report)) {
      update('invalid')
      return false
    }
    clear()
    return true
  }

  function refocus() {
    const draft = current
    queueMicrotask(() => { if (current === draft) draft?.focus() })
  }

  function finish(group: object): boolean {
    if (current?.group !== group || flush()) return true
    refocus()
    return false
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    snapshot: () => status,
    owns: (group: object) => current?.group === group,
    stage(draft: Draft): boolean {
      if (current && current.group !== draft.group && !finish(current.group)) return false
      clearTimeout(timer)
      current = draft
      update('editing')
      if (!draft.composing) timer = setTimeout(() => { flush(false) }, delay)
      return true
    },
    finish,
    flush,
    refocus,
    discard(group: object) {
      if (current?.group === group) clear()
    },
    dispose: clear,
  }
}

export const TextDraftContext = createContext<ReturnType<typeof createTextDrafts> | null>(null)

export function useTextDrafts() {
  const drafts = useContext(TextDraftContext)
  if (!drafts) throw new Error('The editor text draft controller is unavailable.')
  return drafts
}
