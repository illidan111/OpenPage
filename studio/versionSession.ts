import { openFileInNewTab } from '@/app/tabs/open/file'
import { readVersion, type VersionInfo } from './versionStore'
import { shallowRef } from 'vue'
import type { EditorStore } from '@/app/editor/session'
export const versionRequest = shallowRef<{ store?: EditorStore; save: boolean }>()
export const families = new WeakMap<EditorStore, string>()
export function openVersionDialog(store: EditorStore) {
  versionRequest.value = { store, save: true }
}
export function openVersionHistory(store?: EditorStore) {
  versionRequest.value = { store, save: false }
}

export const versionsChanged = shallowRef(0)
export async function openSavedVersion(v: VersionInfo) {
  const file = new File([await readVersion(v.id)], v.design + '.fig', { type: 'application/octet-stream' })
  const store = await openFileInNewTab(file)
  families.set(store, v.family)
}
