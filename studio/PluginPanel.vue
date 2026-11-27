<script setup lang="ts">
import { onBeforeUnmount, ref, computed, watch } from 'vue'
import type { EditorStore } from '@/app/editor/session'
import { toast } from '@/app/shell/ui'
import { importPackage, library, type Plugin } from './pluginLibrary'
import { builtins } from './builtinPlugins'
import { startPlugin } from './pluginRuntime'
const props = defineProps<{ store: EditorStore; ru: boolean }>()
const tr = (en: string, ru: string) => (props.ru ? ru : en)
const panel = ref<HTMLDialogElement>(),
  folder = ref<HTMLInputElement>(),
  zip = ref<HTMLInputElement>(),
  frame = ref<HTMLIFrameElement>()
const installed = ref<Plugin[]>([]),
  search = ref(''),
  error = ref(''),
  current = ref(''),
  html = ref(''),
  shown = ref(true),
  loaded = ref(false),
  width = ref(320),
  height = ref(220)
const choices = computed(() =>
  [...installed.value, ...builtins(props.ru)].filter((p) =>
    p.name.toLowerCase().includes(search.value.toLowerCase())
  )
)
let control: AbortController | undefined, run: Awaited<ReturnType<typeof startPlugin>> | undefined
let outgoing: unknown[] = []
async function refresh() {
  installed.value = await library('readonly', (s) => s.getAll())
}
async function open() {
  error.value = ''
  panel.value?.showModal()
  try {
    await refresh()
  } catch (e) {
    error.value = String(e)
  }
}
async function add(event: Event) {
  const input = event.target as HTMLInputElement,
    files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length) return
  try {
    const plugin = await importPackage(files)
    await library('readwrite', (s) => s.put(plugin))
    await refresh()
    search.value = ''
    error.value = ''
  } catch (e) {
    error.value = String(e)
  }
}
async function remove(p: Plugin) {
  try {
    await library('readwrite', (s) => s.delete(p.id))
    await refresh()
  } catch (e) {
    error.value = String(e)
  }
}
function stop() {
  control?.abort()
  control = undefined
  run = undefined
  current.value = ''
  html.value = ''
  outgoing = []
  loaded.value = false
}
function fail(e: unknown) {
  stop()
  error.value = e instanceof Error ? e.message : String(e)
}
function deliver(msg: unknown) {
  if (!loaded.value) outgoing.push(msg)
  else frame.value?.contentWindow?.postMessage({ pluginMessage: msg }, '*')
}
function ready() {
  loaded.value = true
  for (const msg of outgoing.splice(0)) deliver(msg)
}
function onMessage(event: MessageEvent) {
  if (
    !frame.value ||
    event.source !== frame.value.contentWindow ||
    event.origin !== 'null' ||
    !event.data ||
    !Object.hasOwn(event.data, 'pluginMessage')
  )
    return
  try {
    run?.message(event.data.pluginMessage)
  } catch (e) {
    fail(e)
  }
}
const resize = (w: number, h: number) => {
  width.value = Math.min(800, Math.max(80, Number(w) || 320))
  height.value = Math.min(650, Math.max(50, Number(h) || 220))
}
async function launch(plugin: Plugin, command = '') {
  stop()
  error.value = ''
  current.value = plugin.name
  const owner = new AbortController()
  control = owner
  try {
    const running = await startPlugin(
      props.store,
      plugin,
      command,
      {
        show(content, opts) {
          loaded.value = false
          outgoing = []
          shown.value = opts.visible !== false
          resize(opts.width, opts.height)
          html.value =
            '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; script-src &apos;unsafe-inline&apos;; style-src &apos;unsafe-inline&apos;; img-src data: blob:; font-src data:; form-action &apos;none&apos;; base-uri &apos;none&apos;">' +
            content
        },
        post: deliver,
        resize,
        visible: (v) => {
          shown.value = v
        },
        hide: () => {
          html.value = ''
          loaded.value = false
          outgoing = []
        },
        notify: (s) => toast.info(s),
        close: (s) => {
          if (s) toast.info(String(s))
          queueMicrotask(() => {
            if (control === owner) {
              stop()
              panel.value?.close()
            }
          })
        }
      },
      owner.signal,
      (e) => {
        if (control === owner) fail(e)
      }
    )
    if (control === owner) run = running
  } catch (e) {
    if (control === owner) fail(e)
  }
}
window.addEventListener('message', onMessage)
watch(
  () => props.store,
  () => {
    stop()
    panel.value?.close()
  }
)
onBeforeUnmount(() => {
  stop()
  window.removeEventListener('message', onMessage)
})
</script>
<template>
  <button type="button" @click="open">{{ tr('Plugins', 'Плагины') }}</button>
  <dialog
    ref="panel"
    class="op-dialog op-plugins"
    :aria-label="tr('Plugins', 'Плагины')"
    @close="stop"
    @keydown.stop
  >
    <header>
      <h2>{{ current || tr('Plugins', 'Плагины') }}</h2>
      <button :aria-label="tr('Close', 'Закрыть')" @click="panel?.close()">×</button>
    </header>
    <template v-if="!current">
      <input
        v-model="search"
        type="search"
        :placeholder="tr('Find a plugin', 'Найти плагин')"
        :aria-label="tr('Find a plugin', 'Найти плагин')"
      />
      <ul>
        <li v-for="p in choices" :key="p.id">
          <div v-if="p.commands.length">
            <strong>{{ p.name }}</strong
            ><button v-for="c in p.commands" :key="c.command" @click="launch(p, c.command)">
              {{ c.name }}
            </button>
          </div>
          <button v-else class="op-run" @click="launch(p)">{{ p.name }} <span>›</span></button>
          <button
            v-if="installed.some((i) => i.id === p.id)"
            class="op-remove"
            :aria-label="tr('Remove ', 'Удалить ') + p.name"
            @click="remove(p)"
          >
            ×
          </button>
        </li>
      </ul>
      <p v-if="!choices.length">{{ tr('No matching plugins', 'Плагины не найдены') }}</p>
      <footer>
        <button @click="zip?.click()">{{ tr('Import ZIP', 'Импорт ZIP') }}</button
        ><button @click="folder?.click()">{{ tr('Import folder', 'Импорт папки') }}</button>
      </footer>
      <input ref="zip" type="file" accept=".zip" hidden @change="add" /><input
        ref="folder"
        type="file"
        webkitdirectory
        multiple
        hidden
        @change="add"
      />
    </template>
    <template v-else
      ><iframe
        v-if="html"
        v-show="shown"
        ref="frame"
        :title="current"
        sandbox="allow-scripts"
        referrerpolicy="no-referrer"
        :srcdoc="html"
        :style="{ width: width + 'px', height: height + 'px' }"
        @load="ready"
      />
      <button @click="stop">{{ tr('Stop plugin', 'Остановить плагин') }}</button></template
    >
    <p v-if="error" role="alert">{{ error }}</p>
  </dialog>
</template>
<style>
.op-dialog.op-plugins {
  width: fit-content;
  min-width: min(340px, 94vw);
  max-width: 94vw;
  max-height: 85dvh;
  overflow: auto;
}
.op-plugins header,
.op-plugins footer,
.op-plugins li {
  display: flex;
  align-items: center;
  gap: 8px;
}
.op-plugins header {
  justify-content: space-between;
  margin-bottom: 12px;
}
.op-plugins header h2 {
  margin: 0;
}
.op-plugins input[type='search'] {
  width: 100%;
  border: 1px solid #ddd;
  border-radius: 7px;
  padding: 6px 8px;
  background: #f7f7f8;
  color: #222;
}
.op-plugins ul {
  padding: 0;
  margin: 10px 0;
  max-height: 40vh;
  overflow: auto;
}
.op-plugins li {
  border-bottom: 1px solid #eee;
}
.op-plugins li .op-run {
  flex: 1;
  display: flex;
  justify-content: space-between;
  text-align: left;
  border: 0;
  background: transparent;
  padding: 9px 4px;
}
.op-plugins li span {
  color: #666;
}
.op-plugins .op-remove {
  border: 0;
}
.op-plugins iframe {
  display: block;
  max-width: 80vw;
  max-height: 60dvh;
  border: 0;
  background: white;
  margin-bottom: 10px;
}
.op-plugins p[role='alert'] {
  color: #a02123;
}
</style>
