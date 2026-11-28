<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { readVersion, type VersionInfo } from './versionStore'
import type { Change } from './versionDiff'
const props = defineProps<{ versions: VersionInfo[]; ru: boolean }>()
const tr = (en: string, ru: string) => (props.ru ? ru : en)
const old = ref(props.versions[1].id),
  next = ref(props.versions[0].id)
const changes = ref<Change[]>([]),
  previews = ref<string[]>([]),
  busy = ref(false),
  error = ref(''),
  limit = ref(50)
let worker: Worker | undefined,
  sequence = 0
const categories: Record<string, [string, string]> = {
  added: ['Added', 'Добавлен'],
  removed: ['Removed', 'Удалён'],
  name: ['Name', 'Имя'],
  type: ['Type', 'Тип'],
  position: ['Position or order', 'Положение или порядок'],
  size: ['Size', 'Размер'],
  appearance: ['Appearance', 'Оформление'],
  text: ['Text', 'Текст'],
  layout: ['Layout', 'Компоновка'],
  interaction: ['Prototype', 'Прототип']
}
const caption = (key: string) => tr(...categories[key])
const counts = computed(() =>
  ['added', 'removed', 'changed'].map((kind) => changes.value.filter((c) => c.kind === kind).length)
)
function stop() {
  sequence++
  worker?.terminate()
  worker = undefined
  previews.value.forEach((u) => {
    if (u) URL.revokeObjectURL(u)
  })
  previews.value = []
}
watch(
  [old, next],
  async () => {
    stop()
    changes.value = []
    limit.value = 50
    error.value = ''
    busy.value = old.value !== next.value
    if (!busy.value) return
    const request = sequence
    try {
      const bytes = await Promise.all([readVersion(old.value), readVersion(next.value)])
      if (request !== sequence) return
      worker = new Worker(new URL('./versionDiffWorker.ts', import.meta.url), { type: 'module' })
      worker.onerror = (e) => {
        if (request === sequence) {
          error.value = e.message
          busy.value = false
          worker?.terminate()
        }
      }
      worker.onmessage = (e) => {
        if (request !== sequence) return
        busy.value = false
        worker?.terminate()
        worker = undefined
        if (e.data.error) {
          error.value = e.data.error
          return
        }
        changes.value = e.data.changes
        previews.value = e.data.previews.map((b: Uint8Array<ArrayBuffer> | null) =>
          b ? URL.createObjectURL(new Blob([b], { type: 'image/png' })) : ''
        )
      }
      const buffers = bytes.map((b) =>
        b.byteOffset === 0 && b.byteLength === b.buffer.byteLength ? b.buffer : b.slice().buffer
      )
      worker.postMessage(buffers, buffers)
    } catch (e) {
      if (request === sequence) {
        error.value = String(e)
        busy.value = false
      }
    }
  },
  { immediate: true }
)
onBeforeUnmount(stop)
</script>
<template>
  <div class="op-compare">
    <div class="op-pair">
      <label
        >{{ tr('Before', 'До')
        }}<select v-model="old" :aria-label="tr('Before', 'До')">
          <option v-for="v in versions" :key="v.id" :value="v.id">{{ v.label }}</option></select
        ><img v-if="previews[0]" :src="previews[0]" :alt="tr('Earlier preview', 'Ранний вариант')" /><span
          v-else-if="previews.length"
          class="op-missing"
          >{{ tr('Preview unavailable', 'Нет миниатюры') }}</span
        ></label
      >
      <label
        >{{ tr('After', 'После')
        }}<select v-model="next" :aria-label="tr('After', 'После')">
          <option v-for="v in versions" :key="v.id" :value="v.id">{{ v.label }}</option></select
        ><img v-if="previews[1]" :src="previews[1]" :alt="tr('Later preview', 'Поздний вариант')" /><span
          v-else-if="previews.length"
          class="op-missing"
          >{{ tr('Preview unavailable', 'Нет миниатюры') }}</span
        ></label
      >
    </div>
    <p v-if="busy" role="status">{{ tr('Comparing layers…', 'Сравнение слоёв…') }}</p>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <p v-else-if="old === next">
      {{ tr('Select two different versions.', 'Выберите две разные версии.') }}
    </p>
    <p v-else-if="!changes.length">
      {{ tr('No differences in the compared layer properties.', 'Сравниваемые свойства слоёв совпадают.') }}
    </p>
    <template v-else
      ><p>
        {{ tr('Added', 'Добавлено') }} {{ counts[0] }} · {{ tr('Removed', 'Удалено') }} {{ counts[1] }} ·
        {{ tr('Changed', 'Изменено') }} {{ counts[2] }}
      </p>
      <ul>
        <li v-for="c in changes.slice(0, limit)" :key="c.id">
          <strong>{{ c.name }}</strong
          ><small>{{ c.kind === 'changed' ? c.fields.map(caption).join(', ') : caption(c.kind) }}</small>
        </li>
      </ul>
      <button v-if="changes.length > limit" @click="limit += 50">
        {{ tr('Show more', 'Показать ещё') }}
      </button></template
    >
  </div>
</template>
<style scoped>
.op-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 12px;
}
.op-pair label,
.op-pair select {
  min-width: 0;
}
.op-pair img {
  width: 100%;
  height: 100px;
  object-fit: contain;
  background: #f2f2f4;
  border-radius: 5px;
}
.op-missing {
  display: grid;
  place-items: center;
  height: 100px;
  color: #636369;
  background: #f2f2f4;
  border-radius: 5px;
}
.op-compare ul {
  list-style: none;
}
.op-compare li {
  padding: 6px 0;
  flex-wrap: wrap;
}
.op-compare li strong {
  overflow-wrap: anywhere;
}
</style>
