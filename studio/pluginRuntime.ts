import bootstrap from './pluginGuest.js?raw'
import { makeBridge, type PluginUI } from './pluginBridge'
import type { EditorStore } from '@/app/editor/session'
import type { Plugin } from './pluginLibrary'

export async function startPlugin(
  store: EditorStore,
  plugin: Plugin,
  command: string,
  ui: PluginUI,
  signal: AbortSignal,
  onError: (message: string) => void
) {
  const url = import.meta.env.BASE_URL + 'plugins/quickjs.mjs'
  const { engine } = await import(/* @vite-ignore */ url)
  const module = await engine
  signal.throwIfAborted()
  const runtime = module.newRuntime()
  runtime.setMemoryLimit(32 * 1024 * 1024)
  runtime.setMaxStackSize(512 * 1024)
  const vm = runtime.newContext()
  let deadline = 0,
    disposed = false
  runtime.setInterruptHandler(() => signal.aborted || performance.now() > deadline)
  function evaluate(code: string, name: string) {
    const result = vm.evalCode(code, name, { type: 'global' })
    if (result.error) {
      const e = vm.dump(result.error)
      result.error.dispose()
      throw Error(e?.message ?? String(e))
    }
    result.value.dispose()
  }
  function tick(action: () => void) {
    if (disposed || signal.aborted) return
    deadline = performance.now() + 1500
    store.recordEdit({ label: plugin.name, ownStep: true, restoresSelection: true }, () => {
      action()
      for (let i = 0; i < 2048; i++) {
        const jobs = runtime.executePendingJobs(1)
        if (jobs.error) {
          const e = vm.dump(jobs.error)
          jobs.error.dispose()
          throw Error(e?.message ?? String(e))
        }
        if (!jobs.value) return
        if (performance.now() > deadline) break
      }
      throw Error('Plugin script exceeded its processing budget.')
    })
    store.requestRender()
  }
  function dispose() {
    if (disposed) return
    disposed = true
    for (const key of timers.values()) clearTimeout(key)
    timers.clear()
    signal.removeEventListener('abort', stop)
    vm.dispose()
    runtime.dispose()
  }
  // A plugin can close itself during a QuickJS call. Free the VM after the call returns.
  function stop() {
    queueMicrotask(dispose)
  }
  signal.addEventListener('abort', stop, { once: true })
  const bridge = makeBridge(store, plugin, ui, signal, (id, value) => {
    if (disposed || signal.aborted) return
    try {
      tick(() => evaluate('__deliver(' + id + ',' + JSON.stringify(value) + ')', 'plugin promise'))
    } catch (e) {
      onError(String(e))
    }
  })
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  const timer = vm.newFunction('schedule', (key: any, delay: any, repeat: any) => {
    const id = vm.getNumber(key)
    clearTimeout(timers.get(id))
    timers.delete(id)
    const ms = vm.getNumber(delay)
    if (ms < 0) return
    if (timers.size >= 128) throw Error('Too many plugin timers')
    const fire = () => {
      if (disposed || signal.aborted) return
      if (!vmRepeat) timers.delete(id)
      try {
        tick(() => evaluate('__fireTimer(' + id + ')', 'plugin timer'))
      } catch (e) {
        onError(String(e))
      }
    }
    const vmRepeat = Boolean(vm.getNumber(repeat)),
      duration = Math.min(2147483647, Math.max(4, ms))
    timers.set(id, vmRepeat ? setInterval(fire, duration) : setTimeout(fire, duration))
  })
  vm.setProp(vm.global, '__pluginTimer', timer)
  timer.dispose()
  const host = vm.newFunction('openpageCall', (arg: any) => {
    try {
      return vm.newString(JSON.stringify(bridge(vm.getString(arg))))
    } catch (e) {
      return vm.newString(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }))
    }
  })
  vm.setProp(vm.global, '__openpageCall', host)
  host.dispose()
  try {
    tick(() => {
      evaluate(
        'globalThis.__html__=' +
          JSON.stringify(plugin.html) +
          ';globalThis.__uiFiles__=' +
          JSON.stringify(plugin.pages) +
          ';globalThis.__command=' +
          JSON.stringify(command) +
          ';globalThis.__pluginId=' +
          JSON.stringify(plugin.id),
        'manifest'
      )
      evaluate(bootstrap, 'figma-plugin-api')
      evaluate(plugin.code, 'plugin-main.js')
      evaluate('__pluginRun()', 'plugin run event')
    })
  } catch (e) {
    dispose()
    throw e
  }
  return {
    dispose: stop,
    message: (message: unknown) => {
      tick(() => evaluate('__uiMessage(' + JSON.stringify(message) + ')', 'plugin UI event'))
    }
  }
}
