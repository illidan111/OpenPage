import { shallowRef } from 'vue'
import type { EditorStore } from '@/app/editor/session'

export const findRequest = shallowRef<{ store: EditorStore }>()
export function openFind(store: EditorStore) {
  findRequest.value = { store }
}
