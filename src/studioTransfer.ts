// The website editor and the local design studio share this single-use inbox.
const databaseName = 'openpage-design-inbox'
const storeName = 'transfers'

type Transfer = { file: File; created: number; width: number }
type StoredTransfer = Omit<Transfer, 'file'> & { bytes: ArrayBuffer; name: string; type: string }

async function access<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode)
      const request = operation(transaction.objectStore(storeName))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error ?? new Error('Could not store the design copy.'))
    })
  } finally { db.close() }
}

export async function stageDesign(file: File, width: number): Promise<string> {
  const id = crypto.randomUUID()
  const bytes = await file.arrayBuffer()
  await access('readwrite', store => {
    const now = Date.now()
    const cursor = store.openCursor()
    cursor.onsuccess = () => {
      const entry = cursor.result
      if (!entry) return
      if (entry.value.created < now - 86_400_000) entry.delete()
      entry.continue()
    }
    return store.add({ bytes, name: file.name, type: file.type, created: now, width } satisfies StoredTransfer, id)
  })
  return id
}

export async function readDesign(id: string): Promise<Transfer | undefined> {
  const item = await access<StoredTransfer | Transfer | undefined>('readonly', store => store.get(id))
  if (!item || 'file' in item) return item
  return { file: new File([item.bytes], item.name, { type: item.type }), width: item.width, created: item.created }
}

export async function finishDesign(id: string): Promise<void> {
  await access('readwrite', store => store.delete(id))
}
