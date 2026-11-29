import { preference, setPreference } from './backupDatabase'
import { flushEditors } from './backupPeers'
import { checksum, createWorkspaceArchive } from './workspaceArchive'

type Directory = FileSystemDirectoryHandle & {
  queryPermission?: (mode: {mode: 'readwrite'}) => Promise<PermissionState>
  requestPermission?: (mode: {mode: 'readwrite'}) => Promise<PermissionState>
}
type Picker = (options: { mode: 'readwrite'; id: string }) => Promise<Directory>
export type CopyInfo = { at: number; slot: number; fingerprint: string; directory: string }
export type Location = 'disk' | 'browser'
export const copyName = (slot: number) => 'workspace-' + (slot + 1) + '.zip'

export function directoryPicker() {
  return (window as Window & { showDirectoryPicker?: Picker }).showDirectoryPicker
}
export async function chooseFolder() {
  const picker = directoryPicker()
  if (!picker) throw Error('This browser uses downloads and browser recovery copies.')
  const parent = await picker.call(window, {mode:'readwrite',id:'openpage-backup'})
  const dir = await parent.getDirectoryHandle('OpenPage-' + crypto.randomUUID().slice(0, 12), {create:true})
  await setPreference('directory', dir)
  return dir.name
}
export async function backupFolder(target: Location, interactive = false): Promise<Directory> {
  if (target === 'browser') {
    if (!navigator.storage?.getDirectory) throw Error('Browser recovery files are unavailable. Export a ZIP.')
    try { return await (await navigator.storage.getDirectory()).getDirectoryHandle('openpage-backups', {create:true}) }
    catch { throw Error('Browser recovery storage is unavailable. Export an external ZIP.') }
  }
  const handle = await preference<Directory>('directory')
  if (!handle) throw Error('Choose a backup folder first.')
  const mode = { mode: 'readwrite' as const }
  if (handle.queryPermission && await handle.queryPermission(mode) !== 'granted' &&
      (!interactive || await handle.requestPermission?.(mode) !== 'granted')) throw Error('Folder permission required. Reconnect the folder.')
  return handle
}
export async function availableCopies(target: Location) {
  const dir = await backupFolder(target)
  const items: { slot: number; file: File }[] = []
  for (let slot = 0; slot < 3; slot++) {
    try {
      const file = await (await dir.getFileHandle(copyName(slot))).getFile()
      if (file.size) items.push({ slot, file })
    } catch (e) { if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e }
  }
  return items.sort((a,b) => b.file.lastModified - a.file.lastModified)
}
export async function writeCopy(dir: Directory, slot: number, bytes: Uint8Array<ArrayBuffer>) {
  const handle = await dir.getFileHandle(copyName(slot), {create:true})
  const writer = await handle.createWritable()
  try { await writer.write(bytes); await writer.close() }
  catch (error) { await writer.abort().catch(() => {}); throw error }
  const file = await handle.getFile()
  if (file.size !== bytes.length || await checksum(new Uint8Array(await file.arrayBuffer())) !== await checksum(bytes))
    throw Error('The written backup did not pass its checksum check. Export an external ZIP.')
  return file.lastModified
}
export async function backupNow(interactive = false) {
  if (!navigator.locks) throw Error('Automatic backup requires browser locks. Use ZIP export.')
  return navigator.locks.request('openpage/write-backup', {ifAvailable: !interactive}, async lock => {
    if (!lock) return
    const target: Location = await preference('directory') ? 'disk' : 'browser'
    const checked = await preference<number>('checked/' + target) ?? 0
    if (!interactive && Date.now() - checked < (await intervalMinutes()) * 60000) return
    const directory = backupFolder(target, interactive).then(dir => ({dir}), error => ({error}))
    await flushEditors()
    const snapshot = await createWorkspaceArchive()
    if (!snapshot.count) return
    async function save(place: Location, dir: Directory) {
      const previous = await preference<CopyInfo>(place)
      let current = false
      if (!interactive && previous?.directory === dir.name && previous.fingerprint === snapshot.fingerprint) {
        try {
          const file = await (await dir.getFileHandle(copyName(previous.slot))).getFile()
          current = file.lastModified === previous.at && file.size === snapshot.bytes.length
        } catch (e) { if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e }
      }
      if (!current) {
        const slot = ((previous?.slot ?? -1) + 1) % 3
        const at = await writeCopy(dir, slot, snapshot.bytes)
        await setPreference(place, { at, slot, directory: dir.name, fingerprint: snapshot.fingerprint } satisfies CopyInfo)
      }
      await setPreference('checked/' + place, Date.now())
    }
    try {
      const handle = await directory
      if ('error' in handle) throw handle.error
      await save(target, handle.dir)
    } catch (error) {
      if (target !== 'disk') throw error
      await save('browser', await backupFolder('browser'))
      throw Error('Disk backup failed. Browser recovery copy verified. ' + String(error))
    }
    return target
  })
}
export async function intervalMinutes() {
  return await preference<number>('minutes') ?? 5
}
