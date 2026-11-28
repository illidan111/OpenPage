<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { openSavedVersion, openVersionHistory, versionsChanged } from './versionSession'
import { listVersions, type VersionInfo } from './versionStore'
const props = defineProps<{ ru: boolean; query: string }>()
const tr = (en: string, ru: string) => (props.ru ? ru : en)
const rows = ref<VersionInfo[]>([]),
  loaded = ref(false),
  error = ref(''),
  opening = ref(false)
const latest = computed(() => {
  const seen = new Set<string>()
  return rows.value
    .filter((v) => {
      if (seen.has(v.family) || !(v.design + ' ' + v.label).toLocaleLowerCase().includes(props.query))
        return false
      seen.add(v.family)
      return true
    })
    .slice(0, 6)
})
async function refresh() {
  try {
    rows.value = await listVersions()
    error.value = ''
  } catch (e) {
    error.value = String(e)
  } finally {
    loaded.value = true
  }
}
async function resume(v: VersionInfo) {
  opening.value = true
  try {
    await openSavedVersion(v)
  } catch (e) {
    error.value = String(e)
  } finally {
    opening.value = false
  }
}
watch(versionsChanged, refresh)
onMounted(() => {
  void refresh()
  window.addEventListener('focus', refresh)
})
onBeforeUnmount(() => window.removeEventListener('focus', refresh))
</script>
<template>
  <section class="op-shelf">
    <header>
      <h2>{{ tr('On this device', 'На этом устройстве') }}</h2>
      <button @click="openVersionHistory()">{{ tr('Local versions', 'Локальные версии') }}</button>
    </header>
    <ul v-if="latest.length">
      <li v-for="v in latest" :key="v.id">
        <button :disabled="opening" @click="resume(v)">
          <strong>{{ v.design }}</strong
          ><span>{{ v.label }}</span
          ><small>{{
            new Date(v.created).toLocaleDateString(ru ? 'ru' : 'en', {
              day: 'numeric',
              month: 'short',
              year: 'numeric'
            })
          }}</small>
        </button>
      </li>
    </ul>
    <p v-else-if="loaded && !error">
      {{
        query
          ? tr('No saved versions match this search.', 'По этому запросу нет версий.')
          : tr(
              'Save a version from the File menu to find your design here.',
              'Сохраните версию через меню «Файл», чтобы открыть макет отсюда.'
            )
      }}
    </p>
    <p v-if="error" role="alert">{{ error }}</p>
  </section>
</template>
<style scoped>
.op-shelf {
  margin: 8px 0 20px;
}
.op-shelf header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.op-shelf h2 {
  font-size: 15px;
  font-weight: 600;
}
.op-shelf header button {
  border: 1px solid #d7d9dc;
  border-radius: 6px;
  padding: 4px 9px;
  font-size: 12px;
}
.op-shelf ul {
  list-style: none;
  padding: 0;
  margin: 10px 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  gap: 10px;
}
.op-shelf li button {
  width: 100%;
  display: grid;
  gap: 4px;
  text-align: left;
  border: 1px solid #d7d9dc;
  border-radius: 9px;
  padding: 12px;
  cursor: pointer;
}
.op-shelf li button:hover {
  border-color: #90949a;
}
.op-shelf li strong,
.op-shelf li span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.op-shelf li span,
.op-shelf small,
.op-shelf p {
  color: #686b72;
  font-size: 12px;
}
.op-shelf p {
  margin: 10px 0;
}
.op-shelf [role='alert'] {
  color: #a12830;
}
</style>
