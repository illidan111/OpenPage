<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { EditorStore } from '@/app/editor/session'
import { cloneSceneGraphForFigExport } from '#core/kiwi/fig/parse/transfer'
import { containingScreen } from './flow'
import { responsiveRequest } from './responsiveSession'
import { edgeFindings, lockedFrame, renderWidth, screenFrames } from './responsiveLayout'
import {
  suggestConstraint,
  trialAvailable,
  type ConstraintTrial,
  type TrialPin
} from './responsiveConstraints'
import { readWidth, trialWidths } from './viewportWidths'

const props = defineProps<{ store?: EditorStore; ru: boolean }>()
const tr = (en: string, ru: string) => (props.ru ? ru : en)
const dialog = ref<HTMLDialogElement>(),
  opened = ref(false),
  frameId = ref('')
const widths = ref<number[]>([]),
  active = ref(0),
  input = ref(''),
  feedback = ref('')
type Card = { image: string; width: number; height: number; findings: ReturnType<typeof edgeFindings> }
const trials = shallowRef<ConstraintTrial[]>([])
const cards = shallowRef<(Card | undefined)[]>([])
const error = ref(''),
  limit = ref(12)
const frames = computed(() => {
  const store = props.store
  if (!opened.value || !store) return []
  void store.state.sceneVersion
  return screenFrames(store.graph, store.state.currentPageId)
})
const frame = computed(() => frames.value.find((n) => n.id === frameId.value))
const chosen = computed(() => cards.value[active.value])
const locked = computed(() => {
  const store = props.store
  if (!frame.value || !store) return true
  void store.state.sceneVersion
  return lockedFrame(store.graph, frame.value.id)
})
watch(responsiveRequest, (request) => {
  const store = props.store
  if (!request || !store || request.store.graph !== store.graph || !dialog.value) return
  opened.value = true
  const selected = containingScreen(
    store.graph,
    store.graph.getNode([...store.state.selectedIds][0]),
    frames.value
  )
  chooseFrame(selected?.id ?? frames.value[0]?.id ?? '')
  if (!dialog.value.open) dialog.value.showModal()
})
watch(
  () => props.store,
  () => dialog.value?.close()
)
watch(
  () => props.store?.state.currentPageId,
  () => dialog.value?.close()
)
function chooseFrame(id: string) {
  trials.value = []
  frameId.value = id
  const node = frames.value.find((f) => f.id === id)
  widths.value = node ? trialWidths(node.width) : []
  const original = widths.value.indexOf(Math.round(node?.width ?? 0))
  selectWidth(Math.max(0, original))
}
function selectWidth(index: number) {
  active.value = index
  input.value = String(widths.value[index] ?? '')
  feedback.value = ''
  limit.value = 12
}
function customize() {
  const width = readWidth(input.value)
  if (!width) {
    feedback.value = tr('Enter a whole width from 1 to 8192 px.', 'Введите целую ширину от 1 до 8192 px.')
    return
  }
  const existing = widths.value.indexOf(width)
  if (existing >= 0) {
    selectWidth(existing)
    return
  }
  widths.value = widths.value.map((value, i) => (i === active.value ? width : value))
  selectWidth(active.value)
}
const canApply = computed(
  () =>
    chosen.value &&
    !locked.value &&
    frame.value?.width !== widths.value[active.value] &&
    input.value === String(widths.value[active.value])
)
const suggestions = computed(() => {
  const store = props.store,
    node = frame.value,
    card = chosen.value
  const result = new Map<string, ConstraintTrial>()
  if (!store || !node || !card) return result
  void store.state.sceneVersion
  for (const finding of card.findings) {
    const trial = suggestConstraint(store.graph, node.id, widths.value[active.value], finding)
    if (trial && !trials.value.some((t) => t.id === trial.id)) result.set(trial.id, trial)
  }
  return result
})
const pinName = (pin: TrialPin) =>
  pin === 'STRETCH'
    ? tr('Stretch', 'Растянуть')
    : pin === 'MAX'
      ? tr('Pin right', 'Привязать справа')
      : tr('Pin left', 'Привязать слева')
function stage(id: string) {
  const trial = suggestions.value.get(id)
  if (trial) trials.value = [...trials.value, trial]
}
const canSave = computed(() => {
  const store = props.store
  if (!store || !frame.value || !trials.value.length || widths.value.some((_, i) => !cards.value[i]))
    return false
  void store.state.sceneVersion
  return trials.value.every((t) => trialAvailable(store.graph, frameId.value, t))
})
function saveConstraints() {
  const store = props.store
  if (!store || !canSave.value || !trials.value.every((t) => trialAvailable(store.graph, frameId.value, t)))
    return
  const label = tr('Change responsive constraints', 'Изменить привязки')
  store.undo.runBatch(label, () => {
    for (const t of trials.value) store.updateNodeWithUndo(t.id, { horizontalConstraint: t.after }, label)
  })
  dialog.value?.close()
}
function applyWidth() {
  const store = props.store,
    node = frame.value
  if (!store || !node || !canApply.value || lockedFrame(store.graph, node.id)) return
  store.resizeFrameWidth(node.id, widths.value[active.value])
  dialog.value?.close()
}
function reveal(id: string) {
  const store = props.store
  if (!store?.graph.getNode(id)) return
  dialog.value?.close()
  store.select([id])
  store.zoomToSelection()
}
function release() {
  for (const card of cards.value) if (card) URL.revokeObjectURL(card.image)
  cards.value = []
}
watch(
  [opened, frameId, widths, trials, () => (opened.value ? props.store?.state.sceneVersion : undefined)],
  (_, __, onCleanup) => {
    let current = true
    release()
    error.value = ''
    const store = props.store,
      node = frame.value
    if (!opened.value || !store || !node) return
    const page = store.state.currentPageId,
      id = node.id,
      requested = [...widths.value]
    const timer = setTimeout(async () => {
      try {
        const base = cloneSceneGraphForFigExport(store.graph)
        for (const trial of trials.value) {
          if (!trialAvailable(store.graph, id, trial)) {
            feedback.value = tr(
              'The layer changed. Remove its trial to continue.',
              'Слой изменился. Уберите его из пробных правок.'
            )
            continue
          }
          base.updateNode(trial.id, { horizontalConstraint: trial.after })
        }
        for (const [i, width] of requested.entries()) {
          if (!current) return
          const { png, ...preview } = await renderWidth(base, page, id, width)
          if (!current) return
          const next = [...cards.value]
          next[i] = { ...preview, image: URL.createObjectURL(new Blob([png], { type: 'image/png' })) }
          cards.value = next
        }
      } catch (e) {
        if (current) error.value = e instanceof Error ? e.message : String(e)
      }
    }, 90)
    onCleanup(() => {
      current = false
      clearTimeout(timer)
    })
  }
)
onBeforeUnmount(release)
</script>
<template>
  <dialog
    ref="dialog"
    class="responsive-panel"
    :aria-label="tr('Responsive preview', 'Адаптивный просмотр')"
    @close="opened = false"
    @keydown.stop
  >
    <header>
      <h2>{{ tr('Responsive preview', 'Адаптивный просмотр') }}</h2>
      <button class="close" :aria-label="tr('Close', 'Закрыть')" @click="dialog?.close()">×</button>
    </header>
    <template v-if="frames.length">
      <div class="controls">
        <label
          >{{ tr('Frame', 'Фрейм') }}
          <select :value="frameId" @change="chooseFrame(($event.target as HTMLSelectElement).value)">
            <option v-for="f in frames" :key="f.id" :value="f.id">{{ f.name }}</option>
          </select></label
        >
        <form @submit.prevent="customize">
          <label
            >{{ tr('Trial width', 'Пробная ширина') }}
            <input v-model="input" inputmode="numeric" autocomplete="off" /></label
          ><button>{{ tr('Preview', 'Посмотреть') }}</button>
        </form>
      </div>
      <div v-if="!frame" role="status">
        {{ tr('Choose a frame to preview.', 'Выберите фрейм для просмотра.') }}
      </div>
      <template v-else>
        <div class="small-widths" :aria-label="tr('Preview width', 'Ширина просмотра')">
          <button v-for="(w, i) in widths" :key="i" :aria-pressed="active === i" @click="selectWidth(i)">
            {{ w }} px
          </button>
        </div>
        <div class="cards">
          <button
            v-for="(w, i) in widths"
            :key="i"
            class="card"
            :class="{ selected: active === i }"
            :aria-pressed="active === i"
            :aria-label="tr('Inspect width', 'Проверить ширину') + ' ' + w + ' px'"
            @click="selectWidth(i)"
          >
            <div class="card-label">
              <strong>{{ w }} <small>px</small></strong
              ><span v-if="Math.abs(w - frame.width) < 0.5">{{ tr('Original', 'Исходная') }}</span>
            </div>
            <div class="paper">
              <img v-if="cards[i]" :src="cards[i]!.image" :alt="frame.name + ' · ' + w + ' px'" /><span
                v-else
                >…</span
              >
            </div>
            <div class="card-note" v-if="cards[i]">
              <span>{{ Math.round(cards[i]!.width) }} × {{ Math.round(cards[i]!.height) }}</span
              ><span :class="{ warning: cards[i]!.findings.length }">{{
                cards[i]!.findings.length
                  ? tr('Overflows', 'За краем') + ' · ' + cards[i]!.findings.length
                  : tr('Within width', 'В пределах')
              }}</span>
            </div>
          </button>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-else-if="!chosen" role="status">{{ tr('Rendering frame…', 'Отрисовка фрейма…') }}</p>
        <section v-if="chosen?.findings.length" class="findings">
          <h3>{{ tr('Beyond the frame', 'За краем фрейма') }} · {{ widths[active] }} px</h3>
          <ul>
            <li v-for="issue in chosen.findings.slice(0, limit)" :key="issue.id">
              <button
                :title="tr('Show layer on canvas', 'Показать слой на холсте')"
                @click="reveal(issue.id)"
              >
                <strong>{{ issue.name }}</strong
                ><span
                  >{{
                    [
                      issue.left && tr('Left', 'Слева') + ' ' + issue.left + ' px',
                      issue.right && tr('Right', 'Справа') + ' ' + issue.right + ' px'
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  }}
                  ↗</span
                >
              </button>
              <button v-if="suggestions.has(issue.id)" class="try" @click="stage(issue.id)">
                {{ pinName(suggestions.get(issue.id)!.after) }}
              </button>
            </li>
          </ul>
          <button v-if="chosen.findings.length > limit" @click="limit += 12">
            {{ tr('Show more layers', 'Ещё слои') }}
          </button>
        </section>
        <section v-if="trials.length" class="trials">
          <h3>{{ tr('Constraint changes', 'Пробные привязки') }}</h3>
          <ul>
            <li v-for="t in trials" :key="t.id">
              <span>{{ t.name }} · {{ pinName(t.after) }}</span
              ><button
                @click="trials = trials.filter((item) => item.id !== t.id)"
                :aria-label="tr('Remove trial', 'Убрать правку') + ' ' + t.name"
              >
                ×
              </button>
            </li>
          </ul>
        </section>
        <p v-if="feedback" role="status">{{ feedback }}</p>
        <footer>
          <span>{{
            locked
              ? tr('Frame is locked', 'Фрейм заблокирован')
              : tr('Canvas width', 'Ширина на холсте') + ' · ' + Math.round(frame.width) + ' px'
          }}</span
          ><button v-if="trials.length" class="apply" :disabled="!canSave" @click="saveConstraints">
            {{ tr('Save constraints', 'Сохранить привязки') }} · {{ trials.length }}</button
          ><button v-else class="apply" :disabled="!canApply" @click="applyWidth">
            {{ tr('Apply width', 'Применить ширину') }} · {{ widths[active] }} px
          </button>
        </footer>
      </template></template
    >
    <p v-else>
      {{
        tr(
          'Add a frame on this page to compare widths.',
          'Добавьте фрейм на страницу, чтобы сравнить размеры.'
        )
      }}
    </p>
  </dialog>
</template>
<style scoped>
.responsive-panel {
  box-sizing: border-box;
  inset: 0;
  margin: auto;
  width: min(1050px, calc(100vw - 32px));
  max-height: 92dvh;
  overflow: auto;
  border: 1px solid #d7d7dc;
  border-radius: 16px;
  background: #fff;
  color: #222327;
  padding: 20px;
  font:
    13px/1.4 system-ui,
    sans-serif;
  color-scheme: light;
  box-shadow: 0 20px 80px #15151b38;
}
.responsive-panel::backdrop {
  background: #15151b50;
}
.responsive-panel header,
.controls,
.controls form,
.controls label,
footer,
.card-label,
.card-note,
.findings li button {
  display: flex;
  align-items: center;
  gap: 8px;
}
.responsive-panel header,
footer,
.controls,
.card-label,
.card-note,
.findings li button {
  justify-content: space-between;
}
h2,
h3,
p {
  margin: 0;
}
h2 {
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.03em;
}
h3 {
  font-size: 13px;
  font-weight: 600;
}
button,
select,
input {
  border: 1px solid #d8d8de;
  background: white;
  color: inherit;
  border-radius: 7px;
  font: inherit;
  padding: 5px 9px;
}
button {
  cursor: pointer;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
button:focus-visible,
input:focus-visible,
select:focus-visible {
  outline: 2px solid #2266c4;
  outline-offset: 2px;
}
.close {
  font-size: 19px;
  line-height: 1;
}
.controls {
  margin: 16px 0;
  flex-wrap: wrap;
}
.controls select {
  max-width: clamp(120px, 27vw, 260px);
}
.controls input {
  width: 64px;
  font-variant-numeric: tabular-nums;
}
.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  text-align: left;
  border-radius: 10px;
  padding: 10px;
}
.card.selected {
  border-color: #62636c;
  box-shadow: inset 0 0 0 1px #62636c;
}
.card-label,
.card-note {
  width: 100%;
}
.card-label strong {
  font-size: 16px;
}
.card-label small,
.card-note,
.card-label span,
footer > span {
  font-size: 12px;
  color: #565860;
}
.card-label small {
  font-weight: 400;
}
.paper {
  background: #f2f2f4;
  border-radius: 5px;
  height: clamp(160px, 33vh, 335px);
  width: 100%;
  padding: 10px;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  overflow: hidden;
}
.paper img {
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  min-height: 0;
  object-fit: contain;
}
.findings li {
  display: flex;
  align-items: center;
  gap: 8px;
  border-bottom: 1px solid #e9e9ed;
}
.findings li button.try {
  width: auto;
  white-space: nowrap;
  flex: none;
  border: 1px solid #d8d8de;
  border-radius: 6px;
  padding: 3px 8px;
}
.trials {
  margin-top: 10px;
}
.trials ul {
  list-style: none;
  margin: 5px 0;
  padding: 0;
}
.trials li {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 3px 0;
}
.trials li button {
  padding: 1px 6px;
}
.warning {
  color: #874900;
}
.findings {
  margin-top: 14px;
}
.findings ul {
  list-style: none;
  margin: 6px 0;
  padding: 0;
  max-height: 125px;
  overflow: auto;
}
.findings li button {
  width: 100%;
  border: 0;
  border-bottom: 1px solid #e9e9ed;
  border-radius: 0;
  text-align: left;
}
.findings li strong {
  font-weight: 500;
  overflow-wrap: anywhere;
}
.findings li span {
  color: #686a71;
  white-space: nowrap;
}
.findings li button:hover {
  background: #f3f3f5;
}
footer {
  margin-top: 14px;
  border-top: 1px solid #e5e5e8;
  padding-top: 12px;
}
.apply {
  background: #27282c;
  color: white;
  border-color: #27282c;
}
.small-widths {
  display: none;
}
p {
  margin: 8px 0;
}
p[role='alert'] {
  color: #9b2835;
}
@media (max-width: 650px) {
  .responsive-panel {
    padding: 14px;
    width: calc(100vw - 16px);
  }
  .controls {
    gap: 10px;
  }
  .cards {
    display: block;
  }
  .card {
    display: none;
  }
  .card.selected {
    display: flex;
    width: 100%;
  }
  .small-widths {
    display: flex;
    gap: 4px;
    margin-bottom: 8px;
  }
  .small-widths [aria-pressed='true'] {
    background: #27282c;
    color: white;
  }
  .card.selected {
    box-shadow: none;
    border-color: #d8d8de;
  }
  .paper {
    height: 26vh;
  }
  .controls form {
    flex-wrap: wrap;
  }
}
</style>
