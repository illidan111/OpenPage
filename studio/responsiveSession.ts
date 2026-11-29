import { shallowRef } from 'vue'
import type { EditorStore } from '@/app/editor/session'
export const responsiveRequest = shallowRef<{ store: EditorStore }>()
export function openResponsive(store: EditorStore) {
  responsiveRequest.value = { store }
}
