type Prepare = () => Promise<void>
const prefix = 'openpage/checkpoint/'
let local: Prepare | undefined
let channel: BroadcastChannel | undefined
const replies = new Map<string, (id: string, error?: string) => void>()

/** A live tab holds a lock until disposal. Closed tabs never leave stale membership. */
export function joinBackups(prepare: Prepare) {
  local = prepare
  if (!navigator.locks || typeof BroadcastChannel === 'undefined') return () => { local = undefined }
  const id = crypto.randomUUID()
  const bus = new BroadcastChannel('openpage/checkpoints')
  channel = bus
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  void navigator.locks.request(prefix + id, () => held).catch(() => {})
  bus.onmessage = async ({data}) => {
    if (data?.type === 'reply') replies.get(data.token)?.(data.id, data.error)
    else if (data?.type === 'flush' && Array.isArray(data.ids) && data.ids.includes(id)) {
      let error
      try { await prepare() } catch (e) { error = String(e) }
      bus.postMessage({ type: 'reply', token: data.token, id, error })
    }
  }
  currentId = id
  return () => { local = undefined; currentId = undefined; channel = undefined; bus.close(); release() }
}
let currentId: string | undefined
export async function flushEditors() {
  await local?.()
  const bus = channel
  if (!bus || !navigator.locks) return
  const locks = await navigator.locks.query()
  const ids = new Set((locks.held ?? []).map(l => l.name ?? '').filter(n => n.startsWith(prefix)).map(n => n.slice(prefix.length)))
  if (currentId) ids.delete(currentId)
  if (!ids.size) return
  const token = crypto.randomUUID()
  try {
    await new Promise<void>((resolve,reject) => {
      const timer = setTimeout(() => reject(Error('Another editor did not finish saving. Reopen it and retry.')), 30000)
      replies.set(token, (id, error) => {
        if (!ids.delete(id)) return
        if (error || !ids.size) { clearTimeout(timer); if (error) reject(Error(error)); else resolve() }
      })
      bus.postMessage({ type: 'flush', token, ids: [...ids] })
    })
  } finally { replies.delete(token) }
}
