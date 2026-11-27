<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import type { EditorStore } from '@/app/editor/session'
import { useI18n } from '@open-pencil/vue/i18n'
import { openFileInNewTab } from '@/app/tabs/open/file'
import { toast } from '@/app/shell/ui'
import { prototypeHTML, type Slide } from './prototypeFile'
import { containingScreen, destination, fields, hotspots, screens, transition, value } from './flow'
import { defaultMotion, motion, type Motion } from './nativeNavigation'
import { motionFrames } from './motionFrames'
import { playTransition } from './playback.js'
import PluginPanel from './PluginPanel.vue'

const props = defineProps<{ store?: EditorStore }>()
const { locale } = useI18n()
const tr = (english: string, russian: string) => (locale.value.startsWith('ru') ? russian : english)
const filePicker = ref<HTMLInputElement>()
const exporting = ref(false)
const busy = computed(() => exporting.value || !!props.store?.state.preparation)

function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]/g, ' ')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
async function downloadFig() {
  const store = props.store
  if (!store || exporting.value) return
  exporting.value = true
  try {
    await store.saveFigFileCopy(async (bytes) => {
      download(
        new Blob([Uint8Array.from(bytes)], { type: 'application/octet-stream' }),
        store.state.documentName + '.fig'
      )
    })
  } catch (error) {
    toast.error(String(error))
  } finally {
    exporting.value = false
  }
}
async function openExample() {
  if (exporting.value) return
  exporting.value = true
  try {
    const response = await fetch(import.meta.env.BASE_URL + 'ridge-notes.fig')
    if (!response.ok) throw new Error(tr('Could not open the example.', 'Не удалось открыть пример.'))
    await openFileInNewTab(new File([await response.blob()], 'Ridge Notes.fig'))
  } catch (error) {
    toast.error(String(error))
  } finally {
    exporting.value = false
  }
}
async function openFig(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    await openFileInNewTab(file)
  } catch (error) {
    toast.error(String(error))
  }
}
async function exportPrototype() {
  const store = props.store
  if (!store || exporting.value) return
  exporting.value = true
  const slides: Slide[] = []
  const sequences: Record<string, string[]> = {}
  const task = new AbortController()
  exportTask = task
  const frames = [...roots.value]
  const pageId = store.state.currentPageId
  try {
    for (const frame of frames) {
      const scale = Math.min(2, 1920 / Math.max(frame.width, frame.height, 1))
      const png = await store.renderExportImage([frame.id], scale, 'PNG', pageId, {
        useAbsoluteBounds: true
      })
      if (!png) throw new Error('Could not render ' + frame.name)
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(new Blob([png], { type: 'image/png' }))
      })
      const links = hotspots(store.graph, frame, frames)
      slides.push({ id: frame.id, name: frame.name, image, links })
      for (const link of links) {
        if (link.motion.mode !== 'smart') continue
        const key = JSON.stringify([frame.id, link.target, link.motion.duration])
        const target = frames.find((f) => f.id === link.target)
        if (target && !sequences[key])
          sequences[key] = await motionFrames(
            store.graph,
            pageId,
            frame,
            target,
            link.motion.duration,
            task.signal
          )
      }
      task.signal.throwIfAborted()
    }
    download(
      new Blob([prototypeHTML(store.state.documentName, slides, sequences)], { type: 'text/html' }),
      store.state.documentName + '.html'
    )
  } catch (error) {
    if (!task.signal.aborted) toast.error(String(error))
  } finally {
    exporting.value = false
  }
}
let exportTask: AbortController | undefined
let playing: AbortController | undefined
const stage = ref<HTMLElement>()
const navigating = ref(false)
const settings = ref<Motion>({ ...defaultMotion })
const rendered = new Map<string, string[]>()
const options = ref<HTMLDialogElement>()
const player = ref<HTMLDialogElement>()
const active = ref('')
const trail = ref<string[]>([])
const picture = ref('')
const error = ref('')
const targetId = ref('')

const roots = computed(() => {
  const store = props.store
  if (!store) return []
  void store.state.sceneVersion
  return screens(store.graph, store.state.currentPageId)
})
const selected = computed(() => {
  const store = props.store
  if (!store || store.state.selectedIds.size !== 1) return undefined
  void store.state.sceneVersion
  return store.graph.getNode([...store.state.selectedIds][0])
})
const screen = computed(() => roots.value.find((node) => node.id === active.value))
const links = computed(() =>
  props.store && screen.value ? hotspots(props.store.graph, screen.value, roots.value) : []
)
const currentRoot = computed(
  () => props.store && containingScreen(props.store.graph, selected.value, roots.value)
)
function edit() {
  targetId.value = selected.value ? (destination(selected.value, roots.value)?.id ?? '') : ''
  settings.value = selected.value ? transition(selected.value) : { ...defaultMotion }
  options.value?.showModal()
}
function apply() {
  const source = selected.value,
    store = props.store
  if (!source || !store) return
  const target = roots.value.find((node) => node.id === targetId.value)
  store.recordEdit({ label: 'Set prototype link', ownStep: true }, () => {
    let id = target && value(target, 'screen')
    if (target && (!id || roots.value.find((other) => value(other, 'screen') === id)?.id !== target.id)) {
      id = crypto.randomUUID()
      store.graph.updateNode(target.id, { pluginData: fields(target, 'screen', id) })
    }
    const data = fields(source, 'target', id || 'none').filter(
      (e) => e.pluginId !== 'openpage-studio' || e.key !== 'motion'
    )
    if (target) data.push({
      pluginId: 'openpage-studio', key: 'motion', value: JSON.stringify(motion(settings.value))
    })
    store.graph.updateNode(source.id, { pluginData: data })
  })
  store.requestRender()
  options.value?.close()
}
function release() {
  if (picture.value) URL.revokeObjectURL(picture.value)
  picture.value = ''
}
async function show(id: string, remember = true, style: Motion = defaultMotion) {
  const store = props.store,
    frame = roots.value.find((node) => node.id === id)
  if (!store || !frame) return
  playing?.abort()
  const task = new AbortController()
  playing = task
  navigating.value = true
  error.value = ''
  const previous = screen.value
  let nextURL = ''
  try {
    const scale = Math.min(2, 2560 / Math.max(frame.width, frame.height, 1))
    const bytes = await store.renderExportImage([id], scale, 'PNG', store.state.currentPageId, {
      useAbsoluteBounds: true
    })
    task.signal.throwIfAborted()
    if (!bytes) throw new Error('This screen could not be rendered.')
    nextURL = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }))
    if (
      previous &&
      picture.value &&
      stage.value &&
      previous.id !== id &&
      style.mode !== 'instant' &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const key = JSON.stringify([store.state.sceneVersion, previous.id, id, style.duration])
      let frames = rendered.get(key) ?? []
      if (style.mode === 'smart' && !frames.length) {
        frames = await motionFrames(
          store.graph,
          store.state.currentPageId,
          previous,
          frame,
          style.duration,
          task.signal
        )
        task.signal.throwIfAborted()
        if (rendered.size >= 6) rendered.delete(rendered.keys().next().value!)
        rendered.set(key, frames)
      }
      await playTransition(stage.value, picture.value, nextURL, frames, style, task.signal)
    }
    task.signal.throwIfAborted()
    if (remember && active.value && active.value !== id) trail.value.push(active.value)
    release()
    picture.value = nextURL
    nextURL = ''
    active.value = id
  } catch (cause) {
    if (!task.signal.aborted) error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (nextURL) URL.revokeObjectURL(nextURL)
    if (playing === task) navigating.value = false
  }
}
function present() {
  const first = currentRoot.value ?? roots.value[0]
  if (!first) {
    edit()
    return
  }
  trail.value = []
  player.value?.showModal()
  void show(first.id, false)
}
function stop() {
  playing?.abort()
  exportTask?.abort()
  rendered.clear()
  release()
  active.value = ''
  trail.value = []
}
function back() {
  const id = trail.value.pop()
  if (id) void show(id, false)
}
watch(
  () => props.store,
  () => {
    options.value?.close()
    player.value?.close()
    stop()
  }
)
onBeforeUnmount(stop)
</script>

<template>
  <header class="op-strip">
    <a href="../" :aria-label="tr('Back to OpenPage sites', 'Вернуться в конструктор OpenPage')"
      >‹ <strong>OpenPage</strong></a
    >
    <span>{{ tr('Design studio', 'Дизайн-студия') }}</span>
    <input ref="filePicker" type="file" accept=".fig,.pen" hidden @change="openFig" />
    <div v-if="!store" class="op-actions">
      <button :disabled="exporting" @click="openExample">
        {{ tr('Example · Ridge Notes', 'Пример · Ridge Notes') }}</button
      ><button @click="filePicker?.click()">{{ tr('Open .fig', 'Открыть .fig') }}</button>
    </div>
    <div v-else class="op-actions">
      <PluginPanel :store="store" :ru="locale.startsWith('ru')" />
      <button :disabled="busy" @click="downloadFig">{{ tr('Download .fig', 'Скачать .fig') }}</button>
      <button :disabled="busy" @click="edit">{{ tr('Prototype', 'Прототип') }}</button
      ><button class="op-play" :disabled="busy || !roots.length" @click="present">
        ▷ {{ tr('Present', 'Показ') }}
      </button>
    </div>
  </header>
  <dialog ref="options" class="op-dialog" :aria-label="tr('Prototype', 'Прототип')" @keydown.stop>
    <h2>{{ tr('Prototype', 'Прототип') }}</h2>
    <template v-if="selected && currentRoot && roots.length > 1">
      <p>{{ selected.name }}</p>
      <label
        >{{ tr('On click, go to', 'По нажатию перейти к')
        }}<select v-model="targetId" :aria-label="tr('On click, go to', 'По нажатию перейти к')">
          <option value="">{{ tr('No destination', 'Без перехода') }}</option>
          <option
            v-for="node in roots.filter((n) => n.id !== currentRoot?.id)"
            :key="node.id"
            :value="node.id"
          >
            {{ node.name }}
          </option>
        </select></label
      >
      <div v-if="targetId" class="op-motion">
        <label
          >{{ tr('Transition', 'Переход')
          }}<select v-model="settings.mode" :aria-label="tr('Transition', 'Переход')">
            <option value="instant">{{ tr('Instant', 'Мгновенно') }}</option>
            <option value="smart">Smart Animate</option>
            <option value="dissolve">{{ tr('Dissolve', 'Растворение') }}</option>
            <option value="push">{{ tr('Push', 'Сдвиг') }}</option>
          </select></label
        >
        <template v-if="settings.mode !== 'instant'"
          ><label
            >{{ tr('Duration (ms)', 'Длительность (мс)')
            }}<input v-model.number="settings.duration" type="number" min="1" max="10000" step="1"
          /></label>
          <label
            >{{ tr('Easing', 'Кривая скорости')
            }}<select v-model="settings.easing" :aria-label="tr('Easing', 'Кривая скорости')">
              <option value="linear">{{ tr('Linear', 'Линейно') }}</option>
              <option value="ease-in">{{ tr('Ease in', 'Ускорение') }}</option>
              <option value="ease-out">{{ tr('Ease out', 'Замедление') }}</option>
              <option value="ease-in-out">{{ tr('Ease in and out', 'Плавно') }}</option>
            </select></label
          ></template
        >
      </div>
      <div class="op-buttons">
        <button @click="options?.close()">{{ tr('Cancel', 'Отмена') }}</button
        ><button class="op-play" @click="apply">{{ tr('Save link', 'Сохранить переход') }}</button>
      </div>
    </template>
    <template v-else
      ><p>
        {{
          tr(
            'Create two top-level frames. Select a layer in the first frame to link it to the second.',
            'Создайте два фрейма на странице. Выберите слой в первом фрейме, чтобы связать его со вторым.'
          )
        }}
      </p>
      <button @click="options?.close()">{{ tr('Done', 'Готово') }}</button></template
    >
  </dialog>
  <dialog
    ref="player"
    class="op-player"
    :aria-label="tr('Presentation', 'Показ прототипа')"
    @close="stop"
    @keydown.stop
  >
    <header>
      <button :disabled="!trail.length" @click="back">‹ {{ tr('Back', 'Назад') }}</button
      ><select
        :aria-label="tr('Current screen', 'Текущий экран')"
        :value="active"
        @change="show(($event.target as HTMLSelectElement).value)"
      >
        <option v-for="frame in roots" :key="frame.id" :value="frame.id">{{ frame.name }}</option></select
      ><span v-if="navigating && picture" role="status" class="op-preparing">{{
        tr('Preparing transition…', 'Подготовка перехода…')
      }}</span>
      <div>
        <button :disabled="exporting" @click="exportPrototype">
          {{ exporting ? '…' : tr('Download HTML', 'Скачать HTML') }}
        </button>
        <button @click="player?.close()">{{ tr('Close', 'Закрыть') }}</button>
      </div>
    </header>
    <main ref="stage" :aria-busy="navigating">
      <p v-if="error" role="alert">{{ error }}</p>
      <div v-else-if="picture" class="op-screen">
        <img :src="picture" :alt="screen?.name" />
        <button
          v-for="(link, index) in links"
          :key="index"
          class="op-hotspot"
          :aria-label="link.name"
          :title="link.name"
          :style="{
            left: link.left + '%',
            top: link.top + '%',
            width: link.width + '%',
            height: link.height + '%'
          }"
          @click="show(link.target, true, link.motion)"
        />
      </div>
      <p v-else role="status">{{ tr('Rendering screen…', 'Подготовка экрана…') }}</p>
    </main>
  </dialog>
</template>

<style>
.op-strip,
.op-dialog,
.op-player {
  font:
    13px/1.45 -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    sans-serif;
  color: #202124;
}
.op-strip {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  min-height: 37px;
  background: #fafafb;
  border-bottom: 1px solid #dddfe2;
  flex-shrink: 0;
}
.op-strip > a {
  color: #26272a;
  text-decoration: none;
}
.op-strip > span {
  border-left: 1px solid #d5d7db;
  padding-left: 12px;
  color: #676970;
}
.op-actions {
  margin-left: auto;
  display: flex;
  gap: 6px;
}
.op-strip button,
.op-dialog button,
.op-player header button,
.op-player select {
  font: inherit;
  border: 1px solid #d7d9dc;
  border-radius: 6px;
  padding: 3px 10px;
  background: white;
  color: #232529;
  cursor: pointer;
}
.op-strip button:disabled {
  opacity: 0.45;
  cursor: default;
}
.op-strip button:hover,
.op-dialog button:hover {
  background: #e9eaed;
}
.op-strip .op-play,
.op-dialog .op-play {
  background: #202124;
  color: white;
}
.op-strip .op-play:hover,
.op-dialog .op-play:hover {
  background: #42444a;
}
.op-dialog {
  margin: auto;
  width: min(360px, 94vw);
  border: 1px solid #ddd;
  border-radius: 14px;
  padding: 22px;
  background: white;
  box-shadow: 0 16px 60px #18192420;
}
.op-dialog::backdrop,
.op-player::backdrop {
  background: #17191d55;
}
.op-dialog h2 {
  font-size: 19px;
  font-weight: 650;
  margin: 0 0 10px;
}
.op-dialog p {
  margin: 8px 0 16px;
  color: #52555c;
}
.op-dialog label {
  display: grid;
  gap: 5px;
}
.op-dialog select {
  padding: 7px;
  border: 1px solid #d7d9dc;
  border-radius: 6px;
  color: #202124;
  background: #f5f5f7;
}
.op-motion {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 10px;
}
.op-motion > label:first-child {
  grid-column: 1/-1;
}
.op-motion input {
  width: 100%;
  padding: 7px;
  border: 1px solid #d7d9dc;
  border-radius: 6px;
}
.op-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 20px;
}
.op-player[open] {
  display: grid;
  grid-template-rows: 46px minmax(0, 1fr);
  position: fixed;
  inset: 0;
  margin: 0;
  width: 100vw;
  height: 100dvh;
  max-width: none;
  max-height: none;
  padding: 0;
  border: 0;
  background: #f1f2f4;
}
.op-player header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  background: white;
  border-bottom: 1px solid #d9dade;
}
.op-preparing {
  font-size: 12px;
  color: #63656a;
}
@media (max-width: 650px) {
  .op-preparing {
    position: absolute;
    bottom: 5px;
    left: 8px;
    z-index: 3;
  }
}
.op-player select {
  max-width: 55vw;
}
.op-player button:disabled {
  opacity: 0.45;
}
.op-player main {
  background: #f1f2f4;
  display: grid;
  place-items: center;
  overflow: hidden;
  padding: 10px;
}
.op-screen {
  position: relative;
  line-height: 0;
  overflow: hidden;
  background: white;
}
.op-screen img {
  display: block;
  width: auto;
  height: auto;
  max-width: calc(100vw - 20px);
  max-height: calc(100dvh - 66px);
}
.op-screen .op-hotspot {
  position: absolute;
  background: transparent;
  border: 0;
  cursor: pointer;
}
.op-hotspot:focus-visible {
  outline: 2px solid #0071e3;
  outline-offset: -2px;
}
@media (max-width: 600px) {
  .op-strip {
    padding: 0 8px;
    gap: 6px;
  }
  .op-strip:has(.op-play) > span {
    display: none;
  }
  .op-actions {
    gap: 3px;
  }
  .op-actions button {
    padding: 3px 6px;
  }
  .op-player header {
    gap: 4px;
    padding: 0 4px;
  }
  .op-player select {
    max-width: 34vw;
  }
}
</style>
