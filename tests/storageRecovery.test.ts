import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { describe, expect, it, vi } from 'vitest'
import { exportArchive, importArchive } from '../src/archives.ts'
import { currentBundle, record, startHistory } from '../src/history.ts'
import { newProject, type Bundle } from '../src/model.ts'
import { createSaveQueue } from '../src/saveQueue.ts'
import {
  claimProject, currentProjectId, listProjects, loadProject, openStorage, ownsProject, ProjectConflict,
  releaseOnPageHide, releaseProject, saveProject, startWriteSession,
} from '../src/storage.ts'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => { resolve = done })
  return { promise, resolve }
}

class TestLocks {
  private readonly held = new Map<string, { terminate: () => void; released: Promise<void> }>()
  private readonly pauses = new Map<string, { entered: ReturnType<typeof deferred>; resume: ReturnType<typeof deferred> }>()
  private readonly rejected = new Set<string>()

  readonly source: Pick<LockManager, 'request'> = {
    request: (async (name: string, options: LockOptions, callback: (lock: Lock | null) => unknown) => {
      if (!options.ifAvailable || options.steal) throw new Error('Expected a nonblocking exclusive witness request.')
      const pause = this.pauses.get(name)
      if (pause) {
        this.pauses.delete(name)
        pause.entered.resolve()
        await pause.resume.promise
      }
      if (this.rejected.delete(name)) throw new Error('Web Locks unavailable.')
      if (this.held.has(name)) return callback(null)
      const stop = deferred()
      const release = deferred()
      this.held.set(name, { terminate: stop.resolve, released: release.promise })
      try {
        return await Promise.race([callback({ name, mode: 'exclusive' }), stop.promise])
      } finally {
        this.held.delete(name)
        release.resolve()
      }
    }) as LockManager['request'],
  }

  isHeld(owner: string) { return this.held.has('openpage-owner:' + owner) }
  rejectNext(owner: string) { this.rejected.add('openpage-owner:' + owner) }
  pauseNext(owner: string) {
    const entered = deferred()
    const resume = deferred()
    this.pauses.set('openpage-owner:' + owner, { entered, resume })
    return { entered: entered.promise, resume: resume.resolve }
  }
  async terminate(owner: string) {
    const lock = this.held.get('openpage-owner:' + owner)
    if (lock) { lock.terminate(); await lock.released }
  }
}

function bundle(name: string): Bundle {
  const project = newProject(name)
  project.pages[0].sections = [{ id: 'hero', type: 'hero', content: { heading: name, body: 'Body', image: { assetId: 'photo', alt: 'Photo' } } }]
  project.assets = [{ id: 'photo', file: 'assets/photo.png', mediaType: 'image/png' }]
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV2sAAAAASUVORK5CYII=', 'base64')
  return { project, files: new Map([['photo', new Blob([bytes], { type: 'image/png' })]]) }
}

function guard(db: IDBDatabase, id: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = db.transaction('projectGuards').objectStore('projectGuards').get(id)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

describe('optional writer lifetime witness', () => {
  it('keeps a live or BFCache writer exclusive and reclaims only after its lifetime ends', async () => {
    const factory = new IDBFactory()
    const first = await openStorage(factory)
    const second = await openStorage(factory)
    const locks = new TestLocks()
    const original = bundle('Original')
    const id = original.project.id
    const writer = await startWriteSession(id, 'first', locks.source)
    await saveProject(first, original, writer)
    await releaseOnPageHide(first, writer, true, false)
    await releaseOnPageHide(first, writer, false, true)
    expect(locks.isHeld('first')).toBe(true)
    expect((await claimProject(second, id, 'live-reader', false, locks.source))?.session).toBeUndefined()
    expect(locks.isHeld('live-reader')).toBe(false)
    await locks.terminate('first')
    await writer.witness!.lost
    expect(await ownsProject(first, writer)).toBe(false)
    await expect(saveProject(first, original, writer)).rejects.toBeInstanceOf(ProjectConflict)
    const restored = await claimProject(second, id, 'reload', false, locks.source)
    expect(restored?.session?.owner).toBe('reload')
    expect(restored?.bundle.project).toEqual(original.project)
    expect(await guard(second, id)).toEqual({ id, owner: 'reload', revision: 1, liveness: 'web-lock-v1' })
    await releaseProject(second, restored!.session!)
    expect(locks.isHeld('reload')).toBe(false)
    first.close()
    second.close()
  })

  it('allows one concurrent recovery and never claims a changed observation', async () => {
    const factory = new IDBFactory()
    const first = await openStorage(factory)
    const second = await openStorage(factory)
    const locks = new TestLocks()
    const original = bundle('Original')
    const id = original.project.id
    const writer = await startWriteSession(id, 'first', locks.source)
    await saveProject(first, original, writer)
    await locks.terminate('first')
    const results = await Promise.all([
      claimProject(first, id, 'reload-a', false, locks.source),
      claimProject(second, id, 'reload-b', false, locks.source),
    ])
    const winner = results.find((result) => result?.session)?.session
    expect(results.filter((result) => result?.session)).toHaveLength(1)
    await locks.terminate(winner!.owner)
    const paused = locks.pauseNext(winner!.owner)
    const probing = claimProject(first, id, 'stale-probe', false, locks.source)
    await paused.entered
    const manual = await claimProject(second, id, 'manual', true, locks.source)
    await saveProject(second, { ...original, project: { ...original.project, name: 'Latest' } }, manual!.session!)
    paused.resume()
    expect((await probing)?.session).toBeUndefined()
    expect(locks.isHeld('stale-probe')).toBe(false)
    expect(await guard(first, id)).toEqual({ id, owner: 'manual', revision: 2, liveness: 'web-lock-v1' })
    expect((await loadProject(first, id))?.project.name).toBe('Latest')
    await releaseProject(second, manual!.session!)
    first.close()
    second.close()
  })

  it('uses manual recovery for legacy owners, unsupported APIs, and rejected witness requests', async () => {
    const db = await openStorage(new IDBFactory())
    const locks = new TestLocks()
    const original = bundle('Legacy')
    const id = original.project.id
    const legacy = await startWriteSession(id, 'legacy', null)
    await saveProject(db, original, legacy)
    expect((await claimProject(db, id, 'legacy-reader', false, locks.source))?.session).toBeUndefined()
    expect(locks.isHeld('legacy-reader')).toBe(false)
    const upgraded = await claimProject(db, id, 'marked', true, locks.source)
    await locks.terminate('marked')
    expect((await claimProject(db, id, 'unsupported', false, null))?.session).toBeUndefined()
    locks.rejectNext('marked')
    expect((await claimProject(db, id, 'probe-rejected', false, locks.source))?.session).toBeUndefined()
    locks.rejectNext('candidate-rejected')
    expect((await claimProject(db, id, 'candidate-rejected', false, locks.source))?.session).toBeUndefined()
    expect(await guard(db, id)).toMatchObject({ owner: upgraded?.session?.owner, liveness: 'web-lock-v1' })
    db.close()
  })

  it('does not publish before lock grant and cleans up a cancelled initial restore', async () => {
    const db = await openStorage(new IDBFactory())
    const locks = new TestLocks()
    const original = bundle('Original')
    const id = original.project.id
    const initial = await startWriteSession(id, 'initial', null)
    await saveProject(db, original, initial)
    await releaseProject(db, initial)
    const pause = locks.pauseNext('cancelled')
    const abort = new AbortController()
    const pending = claimProject(db, id, 'cancelled', false, locks.source, abort.signal)
    await pause.entered
    expect(await guard(db, id)).toEqual({ id, revision: 1 })
    abort.abort()
    const remounted = await claimProject(db, id, 'remounted', false, locks.source)
    expect(remounted?.session?.owner).toBe('remounted')
    pause.resume()
    expect(await pending).toBeUndefined()
    expect(locks.isHeld('cancelled')).toBe(false)
    expect(await ownsProject(db, remounted!.session!)).toBe(true)
    await releaseProject(db, remounted!.session!)
    db.close()
  })

  it('releases the acquired witness when saved project validation fails', async () => {
    const db = await openStorage(new IDBFactory())
    const locks = new TestLocks()
    const original = bundle('Original')
    const id = original.project.id
    await saveProject(db, { ...original, project: { ...original.project, name: '' } }, await startWriteSession(id, 'legacy', null))
    await expect(claimProject(db, id, 'invalid', true, locks.source)).rejects.toThrow('Invalid site.json')
    expect(locks.isHeld('invalid')).toBe(false)
    expect(await guard(db, id)).toEqual({ id, revision: 1 })
    db.close()
  })
})

describe('atomic save failure recovery', () => {
  it.each(['quota rejection during writes', 'abort after writes succeeded'])('%s keeps the local backup and permits one retry', async (failure) => {
    const db = await openStorage(new IDBFactory())
    const original = bundle('Stored A')
    const active = bundle('Stored B')
    const id = original.project.id
    const session = await startWriteSession(id, 'a', null)
    await saveProject(db, original, session)
    await saveProject(db, active, await startWriteSession(active.project.id, 'b', null))
    const previousIndex = await listProjects(db)
    const previousGuard = await guard(db, id)
    const previousRevision = session.revision
    const bytes = await original.files.get('photo')!.arrayBuffer()
    const local = structuredClone(original.project)
    local.name = 'Edited but not stored'
    local.pages[0].sections = [{ id: 'hero', type: 'hero', content: { heading: 'Local text', body: 'Body', image: { assetId: 'new-photo', alt: 'Updated photo' } } }]
    local.assets = [{ id: 'new-photo', file: 'assets/new-photo.png', mediaType: 'image/png' }]
    const edited = currentBundle(record(startHistory(original), local, new Map([['new-photo', new Blob([bytes], { type: 'image/png' })]])))
    const queue = createSaveQueue(async (value) => { await saveProject(db, value, session) })
    queue.markStored(original.project)
    const put = IDBObjectStore.prototype.put
    const inject = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
      if (failure === 'quota rejection during writes' && this.name === 'index') throw new DOMException('Simulated full storage.', 'QuotaExceededError')
      const request = put.call(this, value, key)
      if (failure === 'abort after writes succeeded' && this.name === 'projectGuards') {
        request.addEventListener('success', () => { this.transaction.abort() }, { once: true })
      }
      return request
    })
    try {
      const failed = queue.enqueue(edited)
      if (failure === 'quota rejection during writes') await expect(failed).rejects.toMatchObject({ name: 'QuotaExceededError' })
      else await expect(failed).rejects.toThrow('Storage transaction was aborted')
    } finally {
      inject.mockRestore()
    }
    expect(queue.isStored(local)).toBe(false)
    expect(session.revision).toBe(previousRevision)
    expect(await guard(db, id)).toEqual(previousGuard)
    expect(await listProjects(db)).toEqual(previousIndex)
    expect(await currentProjectId(db)).toBe(active.project.id)
    const disk = await loadProject(db, id)
    expect(disk?.project).toEqual(original.project)
    expect(await disk?.files.get('photo')?.arrayBuffer()).toEqual(bytes)
    const backup = await importArchive(new Blob([await exportArchive(edited, 'editable')]), 'recovery.zip')
    expect(backup.project).toEqual(local)
    expect(await backup.files.get('new-photo')?.arrayBuffer()).toEqual(bytes)
    await queue.enqueue(edited)
    expect(queue.isStored(local)).toBe(true)
    expect(session.revision).toBe((previousRevision ?? 0) + 1)
    expect((await loadProject(db, id))?.project).toEqual(local)
    expect(await currentProjectId(db)).toBe(id)
    db.close()
  })
})
