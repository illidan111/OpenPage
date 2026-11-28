<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import { withVersionPreview } from './versionPreview'
import VersionCompare from './VersionCompare.vue'
import { families, versionRequest, openSavedVersion, versionsChanged } from './versionSession'
import {
  listVersions,
  makeVersion,
  putVersions,
  exportHistory,
  importHistory,
  removeVersion,
  type VersionInfo
} from './versionStore'
const props = defineProps<{ ru: boolean }>()
const tr = (en: string, ru: string) => (props.ru ? ru : en)
const dialog = ref<HTMLDialogElement>(),
  input = ref<HTMLInputElement>(),
  picker = ref<HTMLInputElement>()
const rows = ref<VersionInfo[]>([]),
  label = ref(''),
  filter = ref(''),
  busy = ref(false),
  error = ref(''),
  message = ref('')
const groups = computed(() => [
  ...new Map(
    rows.value
      .slice()
      .reverse()
      .map((v) => [v.family, v.design])
  ).entries()
])
const visible = computed(() => rows.value.filter((v) => !filter.value || v.family === filter.value))
const comparing = ref(false)
const comparable = computed(
  () => visible.value.length >= 2 && visible.value.every((v) => v.family === visible.value[0].family)
)
function closed() {
  comparing.value = false
  versionRequest.value = undefined
}
async function refresh() {
  rows.value = await listVersions()
}
watch(versionRequest, async (request) => {
  if (!request) return
  comparing.value = false
  error.value = ''
  message.value = ''
  label.value = ''
  filter.value = request.store ? (families.get(request.store) ?? '') : ''
  if (!dialog.value?.open) dialog.value?.showModal()
  if (request.save) {
    await nextTick()
    input.value?.focus()
  }
  try {
    await refresh()
  } catch (e) {
    error.value = String(e)
  }
})
async function task(fn: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    await fn()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    busy.value = false
  }
}
async function save() {
  const store = versionRequest.value?.store,
    title = label.value.trim()
  if (!store || !title) return
  await task(async () => {
    const family = families.get(store) ?? crypto.randomUUID()
    const ok = await store.saveFigFileCopy(async (bytes) => {
      await putVersions([
        await makeVersion(family, store.state.documentName, title, await withVersionPreview(store, bytes))
      ])
    })
    if (!ok) throw Error(tr('Could not save version.', 'Не удалось сохранить версию.'))
    families.set(store, family)
    filter.value = family
    label.value = ''
    await refresh()
    versionsChanged.value++
    message.value = tr('Version saved on this device.', 'Версия сохранена на этом устройстве.')
  })
}
async function open(v: VersionInfo) {
  await task(async () => {
    await openSavedVersion(v)
    dialog.value?.close()
  })
}
async function download() {
  await task(async () => {
    const bytes = await exportHistory(visible.value)
    const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type: 'application/zip' }))
    const a = document.createElement('a')
    a.href = url
    a.download =
      (filter.value ? visible.value[0].design : 'OpenPage').replace(/[\\/:*?"<>|]/g, ' ') +
      ' - versions.zip'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  })
}
async function upload(event: Event) {
  const el = event.target as HTMLInputElement,
    file = el.files?.[0]
  el.value = ''
  if (!file) return
  await task(async () => {
    if (file.size > 129 * 1024 * 1024)
      throw Error(tr('The archive exceeds 128 MiB.', 'Архив превышает 128 МиБ.'))
    const count = await importHistory(new Uint8Array(await file.arrayBuffer()))
    filter.value = ''
    await refresh()
    versionsChanged.value++
    message.value = tr('Imported versions', 'Импортировано версий') + ' · ' + count
  })
}
async function remove(v: VersionInfo) {
  if (
    !window.confirm(
      tr('Delete this saved version from this device?', 'Удалить эту версию с устройства?') + '\n' + v.label
    )
  )
    return
  await task(async () => {
    await removeVersion(v.id)
    await refresh()
    versionsChanged.value++
    if (!visible.value.length) filter.value = ''
  })
}
</script>
<template>
  <dialog
    ref="dialog"
    class="op-dialog op-versions"
    :aria-label="tr('Local versions', 'Локальные версии')"
    @close="closed"
    @cancel="busy && $event.preventDefault()"
    @keydown.stop
  >
    <header>
      <h2>
        {{
          comparing ? tr('Compare versions', 'Сравнение версий') : tr('Local versions', 'Локальные версии')
        }}
      </h2>
      <button :disabled="busy" :aria-label="tr('Close', 'Закрыть')" @click="dialog?.close()">×</button>
    </header>
    <template v-if="comparing && comparable"
      ><VersionCompare :versions="visible" :ru="ru" /><button @click="comparing = false">
        {{ tr('Back to versions', 'К списку версий') }}
      </button></template
    >
    <template v-else>
      <form v-if="versionRequest?.store" @submit.prevent="save">
        <label
          >{{ tr('Version name', 'Название версии')
          }}<input ref="input" type="text" required v-model="label" maxlength="160" :disabled="busy"
        /></label>
        <button class="op-play" :disabled="busy || !label.trim()">
          {{ tr('Save version', 'Сохранить версию') }}
        </button>
      </form>
      <select v-if="groups.length" v-model="filter" :aria-label="tr('Design', 'Макет')">
        <option value="">{{ tr('All designs', 'Все макеты') }}</option>
        <option v-for="[id, name] of groups" :key="id" :value="id">{{ name }}</option>
      </select>
      <ul v-if="visible.length">
        <li v-for="v in visible" :key="v.id">
          <button class="op-version-open" :disabled="busy" @click="open(v)">
            <strong>{{ v.label }}</strong
            ><small
              >{{ v.design }} ·
              {{
                new Date(v.created).toLocaleString(ru ? 'ru' : 'en', {
                  dateStyle: 'short',
                  timeStyle: 'short'
                })
              }}</small
            >
          </button>
          <button
            :disabled="busy"
            :aria-label="tr('Delete version ', 'Удалить версию ') + v.label"
            @click="remove(v)"
          >
            ×
          </button>
        </li>
      </ul>
      <p v-else>
        {{
          tr(
            'Saved versions appear here. Open a version to edit a copy.',
            'Здесь появятся сохранённые версии. При открытии создаётся редактируемая копия.'
          )
        }}
      </p>
      <footer>
        <button v-if="comparable" :disabled="busy" @click="comparing = true">
          {{ tr('Compare', 'Сравнить') }}
        </button>
        <button :disabled="busy" @click="picker?.click()">
          {{ tr('Import history', 'Импорт истории') }}</button
        ><button :disabled="busy || !visible.length" @click="download">
          {{ tr('Download history', 'Скачать историю') }}
        </button>
      </footer>
      <input ref="picker" type="file" accept=".zip" hidden @change="upload" />
      <p v-if="error" role="alert">{{ error }}</p>
      <small v-if="busy || message" role="status">{{
        busy ? tr('Working…', 'Обработка…') : message
      }}</small>
    </template>
  </dialog>
</template>
<style>
.op-dialog.op-versions {
  width: min(420px, 94vw);
  max-height: 85dvh;
  overflow: auto;
}
.op-versions header,
.op-versions footer,
.op-versions form,
.op-versions li {
  display: flex;
  gap: 8px;
  align-items: center;
}
.op-versions header,
.op-versions li {
  justify-content: space-between;
}
.op-versions header h2 {
  margin: 0;
}
.op-versions form {
  align-items: end;
  margin: 14px 0;
}
.op-versions form label {
  flex: 1;
  min-width: 0;
}
.op-versions form input {
  width: 100%;
  padding: 6px;
  border: 1px solid #d7d9dc;
  border-radius: 6px;
}
.op-versions > select {
  margin-top: 8px;
  max-width: 100%;
}
.op-versions ul {
  padding: 0;
  margin: 8px 0;
  max-height: 40dvh;
  overflow: auto;
}
.op-versions li {
  border-bottom: 1px solid #e7e7e9;
}
.op-versions li .op-version-open {
  display: grid;
  text-align: left;
  min-width: 0;
  flex: 1;
  border: 0;
  padding: 8px 2px;
}
.op-version-open strong,
.op-version-open small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.op-versions small {
  color: #595d65;
}
.op-versions footer {
  margin-top: 12px;
}
.op-versions [role='alert'] {
  color: #9d2332;
}
</style>
