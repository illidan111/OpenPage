<script setup lang="ts">
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { getTabsSnapshot } from '@/app/tabs/state'
import type { EditorStore } from '@/app/editor/session'
import { useI18n } from '@open-pencil/vue/i18n'
import { openFileInNewTab } from '@/app/tabs/open/file'
import { toast } from '@/app/shell/ui'
import { prototypeHTML, type Slide } from './prototypeFile'
import {
  action,
  overlay,
  containingScreen,
  destination,
  fields,
  hotspots,
  screens,
  transition,
  value
} from './flow'
import {
  defaultMotion,
  defaultOverlay,
  placements,
  motion,
  type Motion,
  type ClickAction,
  type Overlay
} from './nativeNavigation'
import { motionFrames } from './motionFrames'
import { playTransition } from './playback.js'
import { mountOverlay } from './overlayPlayer.js'
import IconDownload from '~icons/lucide/download'
import PluginPanel from './PluginPanel.vue'
import { primaryScreens } from './screenOrder'
import ResponsivePanel from './ResponsivePanel.vue'
import FindPanel from './FindPanel.vue'
import VersionPanel from './VersionPanel.vue'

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
      slides.push({
        id: frame.id,
        name: frame.name,
        startsFlow: !!frame.source.fig.rawNodeFields.prototypeStartingPoint,
        width: frame.width,
        height: frame.height,
        overlay: overlay(frame),
        image,
        links
      })
      for (const link of links) {
        if (link.action !== 'navigate' || link.motion.mode !== 'smart') continue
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
      new Blob([prototypeHTML(store.state.documentName, slides, sequences, startId.value)], {
        type: 'text/html'
      }),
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
const startId = ref('')
const sequence = ref<string[]>([])
const screenChoices = computed(() =>
  sequence.value.map((id) => roots.value.find((n) => n.id === id)).filter((n) => n !== undefined)
)
const trail = ref<string[]>([])
const picture = ref('')
const error = ref('')
const targetId = ref('')
const kind = ref<ClickAction>('navigate')
const overlaySettings = ref<Overlay>(structuredClone(defaultOverlay))
const needsTarget = computed(() => kind.value === 'navigate' || kind.value === 'overlay')
const placementNames = {
  CENTER: ['Center', 'По центру'],
  TOP_LEFT: ['Top left', 'Сверху слева'],
  TOP_CENTER: ['Top center', 'Сверху по центру'],
  TOP_RIGHT: ['Top right', 'Сверху справа'],
  BOTTOM_LEFT: ['Bottom left', 'Снизу слева'],
  BOTTOM_CENTER: ['Bottom center', 'Снизу по центру'],
  BOTTOM_RIGHT: ['Bottom right', 'Снизу справа']
}
function chooseTarget() {
  const target = roots.value.find((n) => n.id === targetId.value)
  if (target) overlaySettings.value = overlay(target, true)
}
function changeKind() {
  if (kind.value === 'overlay' && settings.value.mode === 'smart')
    settings.value = { ...defaultMotion, mode: 'dissolve' }
  chooseTarget()
}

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
  kind.value = selected.value ? action(selected.value) : 'navigate'
  chooseTarget()
  options.value?.showModal()
}
function apply() {
  const source = selected.value,
    store = props.store
  if (!source || !store) return
  const target = needsTarget.value ? roots.value.find((node) => node.id === targetId.value) : undefined
  store.recordEdit({ label: 'Set prototype link', ownStep: true }, () => {
    let id = target && value(target, 'screen')
    if (target && (!id || roots.value.find((other) => value(other, 'screen') === id)?.id !== target.id)) {
      id = crypto.randomUUID()
      store.graph.updateNode(target.id, { pluginData: fields(target, 'screen', id) })
    }
    if (target && kind.value === 'overlay')
      store.graph.updateNode(target.id, {
        pluginData: fields(target, 'overlay', JSON.stringify(overlaySettings.value))
      })
    const data = fields(source, 'target', id || 'none').filter(
      (e) => e.pluginId !== 'openpage-studio' || !['motion', 'action'].includes(e.key)
    )
    data.push({
      pluginId: 'openpage-studio',
      key: 'action',
      value: needsTarget.value && !target ? 'navigate' : kind.value
    })
    if (target)
      data.push({
        pluginId: 'openpage-studio',
        key: 'motion',
        value: JSON.stringify(motion(settings.value))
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
const openOverlays: { id: string; close: () => void }[] = []
let overlayRequest = 0
function dismissOverlays() {
  overlayRequest++
  while (openOverlays.length) openOverlays.at(-1)!.close()
}
async function follow(link: ReturnType<typeof hotspots>[number]) {
  if (link.action === 'back' || link.action === 'close') {
    overlayRequest++
    if (openOverlays.length) openOverlays.at(-1)!.close()
    else if (link.action === 'back') back()
    return
  }
  if (link.action !== 'overlay') {
    void show(link.target, true, openOverlays.length ? defaultMotion : link.motion)
    return
  }
  const store = props.store,
    target = roots.value.find((n) => n.id === link.target),
    anchor = stage.value?.querySelector('img'),
    base = screen.value
  if (!store || !target || !base || !anchor || openOverlays.some((o) => o.id === target.id)) return
  const ticket = ++overlayRequest
  try {
    const bytes = await store.renderExportImage(
      [target.id],
      Math.min(2, 1920 / Math.max(target.width, target.height, 1)),
      'PNG',
      store.state.currentPageId,
      { useAbsoluteBounds: true }
    )
    if (ticket !== overlayRequest || !player.value?.open) return
    if (!bytes) throw Error(tr('Could not render overlay.', 'Не удалось отобразить окно.'))
    const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }))
    const entry = { id: target.id, close: () => {} }
    try {
      entry.close = mountOverlay(
        anchor,
        base.width,
        {
          image: url,
          name: target.name,
          width: target.width,
          height: target.height,
          links: hotspots(store.graph, target, roots.value),
          overlay: overlay(target),
          motion: link.motion
        },
        follow,
        () => {
          overlayRequest++
          const i = openOverlays.indexOf(entry)
          if (i >= 0) openOverlays.splice(i, 1)
          URL.revokeObjectURL(url)
        }
      )
      openOverlays.push(entry)
    } catch (e) {
      URL.revokeObjectURL(url)
      throw e
    }
  } catch (e) {
    if (ticket === overlayRequest) toast.error(String(e))
  }
}
async function show(id: string, remember = true, style: Motion = defaultMotion) {
  const store = props.store,
    frame = roots.value.find((node) => node.id === id)
  if (!store || !frame) return
  dismissOverlays()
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
  const graph = props.store?.graph
  if (!graph) return
  const entries = roots.value.map((n) => ({
    id: n.id,
    startsFlow: !!n.source.fig.rawNodeFields.prototypeStartingPoint,
    links: hotspots(graph, n, roots.value)
  }))
  sequence.value = primaryScreens(entries).map((n) => n.id)
  const chosen = currentRoot.value?.id
  startId.value = chosen && sequence.value.includes(chosen) ? chosen : (sequence.value[0] ?? '')
  const first = roots.value.find((n) => n.id === startId.value)
  if (!first) {
    edit()
    return
  }
  trail.value = []
  player.value?.showModal()
  void show(first.id, false)
}
function stop() {
  dismissOverlays()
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
type Checkpoint = { id: string; name: string; updated: number; bytes: Uint8Array<ArrayBuffer> }
type BackupBridge = { flush?: (save: (doc: Checkpoint) => Promise<void>) => Promise<void> }
const host = window as Window & { openpageBackup?: BackupBridge }
const captured = new WeakMap<EditorStore, { revision: number; name: string; id: string }>()
async function flushDesigns(save: (doc: Checkpoint) => Promise<void>) {
  for (const tab of getTabsSnapshot()) {
    if (tab.kind !== 'document') continue
    const store = tab.store
    if (store.state.preparation) throw Error('Wait for the design to finish opening.')
    const revision = store.state.sceneVersion, name = store.state.documentName, id = store.getRecoveryId()
    const prior = captured.get(store)
    if (prior?.revision === revision && prior.name === name && prior.id === id) continue
    if (!store.graph.getPages().some(page => page.childIds.length) && !store.hasUnsavedChanges()) continue
    const written = await store.saveFigFileCopy(async bytes => {
      await save({ id, name, updated: Date.now(), bytes: Uint8Array.from(bytes) })
    })
    if (!written) throw Error('Could not capture the current design.')
    captured.set(store, { revision, name, id })
  }
}
function showStorage() { window.dispatchEvent(new Event('openpage:storage')) }
const diskDate = ref('')
function updateDiskDate() {
  const date = Number(document.documentElement.dataset.openpageDiskAt)
  diskDate.value = date ? new Date(date).toLocaleString() : ''
}
onMounted(() => {
  (host.openpageBackup ??= {}).flush = flushDesigns
  updateDiskDate()
  window.addEventListener('openpage:backup-status',updateDiskDate)
})
onBeforeUnmount(() => {
  window.removeEventListener('openpage:backup-status',updateDiskDate)
  if (host.openpageBackup?.flush === flushDesigns) delete host.openpageBackup.flush
  stop()
})
</script>

<template>
  <header class="op-strip">
    <a href="../" :aria-label="tr('Back to OpenPage sites', 'Вернуться в конструктор OpenPage')"
      >‹ <strong>OpenPage</strong></a
    >
    <span>{{ tr('Design studio', 'Дизайн-студия') }}</span>
    <button class="op-storage-button" @click="showStorage">{{ tr('Storage & backups','Хранение и копии') }}
      <small v-if="diskDate" class="op-disk-date">{{ tr('Disk copy','Копия на диске') }} · {{ diskDate }}</small>
    </button>
    <input ref="filePicker" type="file" accept=".fig,.pen" hidden @change="openFig" />
    <div v-if="!store" class="op-actions">
      <button :disabled="exporting" @click="openExample">
        {{ tr('Example · Ridge Notes', 'Пример · Ridge Notes') }}</button
      ><button @click="filePicker?.click()">{{ tr('Open .fig', 'Открыть .fig') }}</button>
    </div>
    <div v-else class="op-actions">
      <PluginPanel :store="store" :ru="locale.startsWith('ru')" />
      <button class="op-download" :disabled="busy" :aria-label="tr('Download .fig','Скачать .fig')" :title="tr('Download .fig','Скачать .fig')" @click="downloadFig"><IconDownload aria-hidden="true" /><span>{{ tr('Download .fig','Скачать .fig') }}</span></button>
      <button :disabled="busy" @click="edit">{{ tr('Prototype', 'Прототип') }}</button
      ><button class="op-play" :disabled="busy || !roots.length" @click="present">
        ▷ {{ tr('Present', 'Показ') }}
      </button>
    </div>
  </header>
  <ResponsivePanel :store="store" :ru="locale.startsWith('ru')" />
  <FindPanel :store="store" :ru="locale.startsWith('ru')" />
  <VersionPanel :ru="locale.startsWith('ru')" />
  <dialog ref="options" class="op-dialog" :aria-label="tr('Prototype', 'Прототип')" @keydown.stop>
    <h2>{{ tr('Prototype', 'Прототип') }}</h2>
    <template v-if="selected && currentRoot">
      <p>{{ selected.name }}</p>
      <label
        >{{ tr('On click', 'По нажатию')
        }}<select v-model="kind" :aria-label="tr('On click', 'По нажатию')" @change="changeKind">
          <option value="navigate">{{ tr('Navigate to screen', 'Перейти к экрану') }}</option>
          <option value="overlay">{{ tr('Open overlay', 'Открыть поверх экрана') }}</option>
          <option value="close">{{ tr('Close overlay', 'Закрыть окно') }}</option>
          <option value="back">{{ tr('Go back', 'Вернуться назад') }}</option>
        </select></label
      >
      <label v-if="needsTarget"
        >{{ tr('Destination', 'Экран назначения')
        }}<select
          v-model="targetId"
          @change="chooseTarget"
          :aria-label="tr('On click, go to', 'По нажатию перейти к')"
        >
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
      <div v-if="kind === 'overlay' && targetId" class="op-overlay-options">
        <label
          >{{ tr('Position', 'Положение')
          }}<select v-model="overlaySettings.position" :aria-label="tr('Position', 'Положение')">
            <option v-for="key in placements" :key="key" :value="key">
              {{ tr(placementNames[key][0], placementNames[key][1]) }}
            </option>
          </select></label
        >
        <label
          ><input type="checkbox" v-model="overlaySettings.dismiss" />{{
            tr('Close on outside click', 'Закрывать нажатием снаружи')
          }}</label
        >
        <label
          >{{ tr('Backdrop opacity', 'Затемнение фона')
          }}<input type="range" v-model.number="overlaySettings.color.a" min="0" max="1" step="0.01"
        /></label>
      </div>
      <div v-if="needsTarget && targetId" class="op-motion">
        <label
          >{{ tr('Transition', 'Переход')
          }}<select v-model="settings.mode" :aria-label="tr('Transition', 'Переход')">
            <option value="instant">{{ tr('Instant', 'Мгновенно') }}</option>
            <option v-if="kind !== 'overlay' || settings.mode === 'smart'" value="smart">
              Smart Animate
            </option>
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
        <option v-for="frame in screenChoices" :key="frame.id" :value="frame.id">
          {{ frame.name }}
        </option></select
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
          @click="follow(link)"
        />
      </div>
      <p v-else role="status">{{ tr('Rendering screen…', 'Подготовка экрана…') }}</p>
    </main>
  </dialog>
</template>

<style>
.op-proto-overlay::backdrop {
  background: transparent;
}
.op-proto-overlay button:focus-visible {
  outline: 2px solid #0071e3;
  outline-offset: -2px;
}
.op-dialog > label + label,
.op-overlay-options {
  margin-top: 10px;
}
.op-overlay-options {
  display: grid;
  gap: 8px;
}
.op-overlay-options label:has(input[type='checkbox']) {
  display: flex;
  align-items: center;
  gap: 8px;
}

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
.op-download svg { display: none; }
@media (max-width: 600px) {
  .op-strip a,.op-strip button { white-space: nowrap; }
  .op-download span { display: none; }
  .op-download svg { display: block; width: 15px; height: 15px; margin: 2px; }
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
