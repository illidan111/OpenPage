<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { EditorStore } from '@/app/editor/session'
import { compileSearch, substitute } from './findText'
import { findLayers, type LayerHit, type SearchField, type SearchScope } from './findLayers'
import { replaceLayers } from './replaceLayers'
import { findRequest } from './findSession'

const props = defineProps<{ store?: EditorStore; ru: boolean }>()
const tr = (en: string, ru: string) => (props.ru ? ru : en)
const dialog = ref<HTMLDialogElement>(),
  input = ref<HTMLInputElement>()
const open = ref(false),
  query = ref(''),
  replacement = ref('')
const field = ref<SearchField>('text'),
  scope = ref<SearchScope>('page')
const matchCase = ref(false),
  wholeWord = ref(false),
  selection = ref<string[]>([])
const limit = ref(40),
  activeId = ref(''),
  ready = ref(false),
  message = ref(''),
  fault = ref('')
watch(findRequest, async (request) => {
  if (!request || !props.store || request.store.graph !== props.store.graph || !dialog.value) return
  selection.value = [...request.store.state.selectedIds]
  if (scope.value === 'selection' && !selection.value.length) scope.value = 'page'
  open.value = true
  message.value = ''
  if (!dialog.value.open) dialog.value.showModal()
  await nextTick()
  input.value?.focus()
  input.value?.select()
})
watch(
  () => props.store,
  () => dialog.value?.close()
)
watch(
  [open, scope, () => props.store, () => props.store?.state.currentPageId],
  async (_, __, onCleanup) => {
    let current = true
    onCleanup(() => {
      current = false
    })
    ready.value = false
    fault.value = ''
    const store = props.store
    if (!open.value || !store) return
    try {
      if (scope.value === 'document') {
        for (const page of store.graph.getPages()) {
          if (!current) return
          if (!page.internalOnly) await store.loadPageNodes(page.id)
        }
      }
      if (current) ready.value = true
    } catch (e) {
      if (current) fault.value = String(e)
    }
  },
  { flush: 'sync' }
)
const hits = computed(() => {
  const store = props.store
  if (!open.value || !ready.value || !store) return []
  void store.state.sceneVersion
  const pages = store.graph
    .getPages()
    .filter((p) => scope.value === 'document' || p.id === store.state.currentPageId)
  return findLayers(
    store.graph,
    pages,
    field.value,
    compileSearch(query.value, {
      caseSensitive: matchCase.value,
      wholeWord: wholeWord.value
    }),
    scope.value === 'selection' ? new Set(selection.value) : undefined
  )
})
watch([query, field, scope, matchCase, wholeWord], () => {
  limit.value = 40
  activeId.value = ''
  message.value = ''
})
const active = computed(() => hits.value.find((hit) => hit.id === activeId.value) ?? hits.value[0])
const occurrence = ref(0)
watch(
  [query, field, () => active.value?.id],
  () => {
    occurrence.value = 0
  },
  { flush: 'sync' }
)
const index = computed(() => Math.min(occurrence.value, (active.value?.matches.length ?? 1) - 1))
const current = computed(() => active.value?.matches[index.value])
const canReplaceOne = computed(() => {
  const hit = active.value,
    match = current.value
  return hit && match && !hit.locked && hit.value.slice(match.start, match.end) !== replacement.value
})
const total = computed(() => hits.value.reduce((sum, hit) => sum + hit.matches.length, 0))
function actionable(hit: LayerHit) {
  return !hit.locked && hit.matches.some((m) => hit.value.slice(m.start, m.end) !== replacement.value)
}
const canApply = computed(() => hits.value.some(actionable))
const preview = computed(() => {
  const h = active.value
  return h && !h.locked ? substitute(h.value, h.matches, replacement.value) : (h?.value ?? '')
})
function apply(all: boolean) {
  const store = props.store,
    chosen = active.value
  if (!store || !chosen) return
  const selectedMatch = current.value
  try {
    const result = replaceLayers(
      store,
      field.value,
      all ? hits.value : selectedMatch ? [{ ...chosen, matches: [selectedMatch] }] : [],
      replacement.value,
      tr('Find and replace', 'Найти и заменить')
    )
    if (result.status === 'emptyName')
      message.value = tr(
        'A layer name would be empty. Enter a replacement.',
        'У слоя исчезнет имя. Введите замену.'
      )
    else if (result.status === 'stale')
      message.value = tr(
        'The layers changed. Review the results and try again.',
        'Слои изменились. Проверьте результат и повторите.'
      )
    else message.value = tr('Replacements made', 'Выполнено замен') + ' · ' + result.count
  } catch (error) {
    message.value = String(error)
  }
}
async function reveal() {
  const store = props.store,
    hit = active.value
  if (!store || !hit) return
  try {
    if (hit.pageId !== store.state.currentPageId) await store.switchPage(hit.pageId)
    if (store !== props.store || !store.graph.getNode(hit.id)) return
    dialog.value?.close()
    store.select([hit.id])
    store.zoomToSelection()
  } catch (error) {
    message.value = String(error)
  }
}
</script>
<template>
  <dialog
    ref="dialog"
    class="op-find"
    :aria-label="tr('Find and replace', 'Найти и заменить')"
    @keydown.stop
    @close="open = false"
  >
    <header>
      <h2>{{ tr('Find and replace', 'Найти и заменить') }}</h2>
      <button class="close" @click="dialog?.close()" :aria-label="tr('Close', 'Закрыть')">×</button>
    </header>
    <label class="entry"
      >{{ tr('Find', 'Найти') }}<input ref="input" v-model="query" type="text" autocomplete="off"
    /></label>
    <label class="entry"
      >{{ tr('Replace with', 'Заменить на') }}<input v-model="replacement" type="text" autocomplete="off"
    /></label>
    <div class="filters">
      <select v-model="field" :aria-label="tr('Search in', 'Искать в')">
        <option value="text">{{ tr('Text content', 'Текст') }}</option>
        <option value="name">{{ tr('Layer names', 'Имена слоёв') }}</option>
      </select>
      <select v-model="scope" :aria-label="tr('Search scope', 'Область поиска')">
        <option value="page">{{ tr('Current page', 'Эта страница') }}</option>
        <option value="selection" :disabled="!selection.length">{{ tr('Selection', 'Выделение') }}</option>
        <option value="document">{{ tr('All pages', 'Все страницы') }}</option>
      </select>
      <label><input type="checkbox" v-model="matchCase" />{{ tr('Match case', 'Регистр') }}</label>
      <label><input type="checkbox" v-model="wholeWord" />{{ tr('Whole words', 'Слово целиком') }}</label>
    </div>
    <p v-if="fault" role="alert">{{ fault }}</p>
    <p v-else-if="!ready && open" role="status">{{ tr('Loading pages…', 'Загрузка страниц…') }}</p>
    <p v-else-if="query" class="count">{{ tr('Matches', 'Совпадения') }} · {{ total }}</p>
    <ul v-if="hits.length" :aria-label="tr('Results', 'Результаты')">
      <li v-for="hit in hits.slice(0, limit)" :key="hit.id">
        <button class="result" :aria-pressed="active?.id === hit.id" @click="activeId = hit.id">
          <span
            ><strong>{{ hit.name }}</strong
            ><small>{{ hit.trail }}</small></span
          ><small>{{ hit.locked ? tr('Locked', 'Заблокирован') : hit.matches.length }}</small>
        </button>
      </li>
      <li v-if="hits.length > limit">
        <button @click="limit += 40">{{ tr('Show more', 'Показать ещё') }}</button>
      </li>
    </ul>
    <div v-if="active" class="sample">
      <p>
        <b>{{ tr('Original', 'Исходный текст') }}</b
        ><template v-if="current"
          >{{ active.value.slice(0, current.start)
          }}<mark>{{ active.value.slice(current.start, current.end) }}</mark
          >{{ active.value.slice(current.end) }}</template
        >
      </p>
      <p>
        <b>{{ tr('After replacing all', 'После замены всех') }}</b
        >{{ preview || tr('(empty)', '(пусто)') }}
      </p>
      <div class="match-tools">
        <div v-if="active.matches.length > 1" class="match-step">
          <button
            :disabled="index === 0"
            :aria-label="tr('Previous occurrence', 'Предыдущее совпадение')"
            @click="occurrence = index - 1"
          >
            ‹
          </button>
          <span>{{ index + 1 }} / {{ active.matches.length }}</span>
          <button
            :disabled="index + 1 >= active.matches.length"
            :aria-label="tr('Next occurrence', 'Следующее совпадение')"
            @click="occurrence = index + 1"
          >
            ›
          </button>
        </div>
        <button class="reveal" @click="reveal">{{ tr('Show on canvas', 'Показать на холсте') }}</button>
      </div>
    </div>
    <p v-if="message" role="status">{{ message }}</p>
    <footer>
      <button :disabled="!canReplaceOne" @click="apply(false)">
        {{ tr('Replace one', 'Заменить одно') }}</button
      ><button class="primary" :disabled="!canApply" @click="apply(true)">
        {{ tr('Replace all', 'Заменить все') }}
      </button>
    </footer>
  </dialog>
</template>
<style scoped>
.op-find {
  box-sizing: border-box;
  inset: 0;
  margin: auto;
  width: min(476px, calc(100vw - 24px));
  max-height: 90dvh;
  overflow: auto;
  padding: 20px;
  border: 1px solid #d8d8da;
  border-radius: 14px;
  background: #fff;
  color: #242429;
  font:
    13px/1.4 system-ui,
    sans-serif;
  box-shadow: 0 18px 66px #1414192c;
  color-scheme: light;
}
.op-find::backdrop {
  background: #18182038;
}
.op-find header,
.op-find footer,
.filters,
.result {
  display: flex;
  align-items: center;
  gap: 8px;
}
.op-find header {
  justify-content: space-between;
  margin-bottom: 16px;
}
.op-find h2 {
  margin: 0;
  font-size: 19px;
  letter-spacing: -0.02em;
}
.op-find button,
.op-find select,
.entry input {
  font: inherit;
  color: inherit;
  border: 1px solid #d7d7db;
  border-radius: 6px;
  background: white;
  padding: 5px 9px;
}
.op-find button {
  cursor: pointer;
}
.op-find .close {
  font-size: 19px;
  line-height: 1;
}
.entry {
  display: grid;
  grid-template-columns: 92px 1fr;
  align-items: center;
  gap: 8px;
  margin: 8px 0;
}
.entry input {
  width: 100%;
  box-sizing: border-box;
}
.filters {
  flex-wrap: wrap;
  margin: 12px 0;
}
.filters label {
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
}
.count,
.op-find small,
.sample b {
  color: #5d5e65;
}
.op-find ul {
  list-style: none;
  padding: 0;
  margin: 8px 0;
  max-height: min(24dvh, 190px);
  overflow: auto;
}
.op-find .result {
  width: 100%;
  justify-content: space-between;
  border: 0;
  text-align: left;
  padding: 7px 9px;
}
.result[aria-pressed='true'] {
  background: #eeeef1;
}
.result span {
  min-width: 0;
}
.result strong,
.result small {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.sample {
  border-block: 1px solid #e6e6e8;
  padding: 8px 0;
}
.sample p {
  margin: 4px 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  max-height: 70px;
  overflow: auto;
}
.sample b {
  display: block;
  font-weight: 500;
  font-size: 11px;
}
.op-find mark {
  background: #f6dfab;
  color: inherit;
  border-radius: 2px;
}
.match-tools,
.match-step {
  display: flex;
  align-items: center;
  gap: 8px;
}
.match-tools {
  justify-content: space-between;
  margin-top: 6px;
}
.match-step span {
  font-size: 11px;
  color: #595b60;
}
.match-step button {
  line-height: 1;
  padding: 3px 8px;
}
.op-find .reveal {
  border: 0;
  text-decoration: underline;
  text-underline-offset: 2px;
  padding: 4px 0;
}
.op-find footer {
  justify-content: flex-end;
  margin-top: 14px;
}
.op-find .primary {
  background: #242429;
  border-color: #242429;
  color: white;
}
.op-find button:disabled {
  opacity: 0.42;
  cursor: default;
}
</style>
