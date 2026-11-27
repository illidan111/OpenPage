// This file runs inside QuickJS. It has no host DOM or browser globals.
;(() => {
  const callHost = globalThis.__openpageCall
  delete globalThis.__openpageCall
  const references = new WeakMap(),
    objects = new Map(),
    waiting = new Map()
  const encode = (value) => {
    if (references.has(value)) return { ref: references.get(value) }
    if (value instanceof Uint8Array) return { bytes: Array.from(value) }
    if (Array.isArray(value)) return { list: value.map(encode) }
    if (value && typeof value === 'object')
      return { map: Object.entries(value).map(([k, v]) => [k, encode(v)]) }
    return { v: value }
  }
  function unpack(x) {
    if (x.error) throw Error(x.error)
    if ('pending' in x) return new Promise((ok, no) => waiting.set(x.pending, [ok, no]))
    if ('ref' in x) return handle(x.ref)
    if ('list' in x) return x.list.map(unpack)
    if ('bytes' in x) return Uint8Array.from(x.bytes)
    if ('mixed' in x) return mixed
    return x.v
  }
  function rpc(id, op, key, args = []) {
    return unpack(JSON.parse(callHost(JSON.stringify([id, op, key, args.map(encode)]))))
  }
  const visit = (node, fn, deep, first) => {
    const result = [],
      stack = Array.from(node.children ?? []).reverse()
    while (stack.length) {
      const n = stack.pop()
      if (fn(n)) {
        if (first) return n
        result.push(n)
      }
      if (deep && n.children) stack.push(...n.children.slice().reverse())
    }
    return first ? null : result
  }
  const schedule = globalThis.__pluginTimer
  delete globalThis.__pluginTimer
  const timers = new Map(),
    runListeners = new Set()
  let timerId = 0
  function timer(fn, ms, repeat, args) {
    if (typeof fn !== 'function') throw Error('Expected a timer callback')
    const id = ++timerId
    schedule(id, Math.max(0, Number(ms) || 0), Number(repeat))
    timers.set(id, { fn, args, repeat })
    return id
  }
  globalThis.setTimeout = (fn, ms, ...args) => timer(fn, ms, false, args)
  globalThis.setInterval = (fn, ms, ...args) => timer(fn, ms, true, args)
  globalThis.clearInterval = globalThis.clearTimeout = (id) => {
    if (timers.delete(id)) schedule(id, -1, 0)
  }
  globalThis.__fireTimer = (id) => {
    const t = timers.get(id)
    if (!t) return
    if (!t.repeat) timers.delete(id)
    t.fn(...t.args)
  }
  globalThis.__pluginRun = () => {
    for (const callback of Array.from(runListeners))
      callback({ command: globalThis.__command, parameters: undefined })
  }
  const mixed = Symbol('mixed')
  const ui = {
    onmessage: undefined,
    postMessage: (m) => rpc(0, 'host', 'uiPost', [m]),
    resize: (w, h) => rpc(0, 'host', 'uiResize', [w, h]),
    show: () => rpc(0, 'host', 'uiVisible', [true]),
    hide: () => rpc(0, 'host', 'uiVisible', [false]),
    close: () => rpc(0, 'host', 'uiClose')
  }
  const storage = Object.fromEntries(
    ['getAsync', 'setAsync', 'deleteAsync', 'keysAsync'].map((k) => [
      k,
      async (...args) => rpc(0, 'storage', k, args)
    ])
  )
  function handle(id) {
    if (objects.has(id)) return objects.get(id)
    const p = new Proxy(
      {},
      {
        get(_, key) {
          if (typeof key === 'symbol' || key === 'then' || key === 'toJSON') return undefined
          if (id === 0) {
            if (key === 'on' || key === 'once' || key === 'off')
              return (event, fn) => {
                if (event !== 'run') throw Error('Unsupported Figma event: ' + event)
                if (key === 'off') runListeners.delete(fn)
                else runListeners.add(fn)
              }
            if (key === 'ui') return ui
            if (key === 'clientStorage') return storage
            if (key === 'mixed') return mixed
            if (key === 'apiVersion') return '1.0.0'
            if (key === 'editorType') return 'figma'
            if (key === 'mode') return 'default'
            if (key === 'command') return globalThis.__command
            if (key === 'pluginId') return globalThis.__pluginId
            if (key === 'showUI') return (html, options = {}) => rpc(0, 'host', 'showUI', [html, options])
            if (key === 'notify')
              return (message) => {
                rpc(0, 'host', 'notify', [message])
                return { cancel() {} }
              }
            if (key === 'closePlugin') return (message) => rpc(0, 'host', 'close', [message])
          }
          if (id !== 0) {
            if (key === 'findAll' || key === 'findChildren')
              return (fn = () => true) => visit(p, fn, key === 'findAll', false)
            if (key === 'findOne' || key === 'findChild')
              return (fn) => visit(p, fn, key === 'findOne', true)
            if (key === 'findAllWithCriteria')
              return (c) => visit(p, (n) => !c.types || c.types.includes(n.type), true, false)
          }
          const x = JSON.parse(callHost(JSON.stringify([id, 'get', key, []])))
          return x.method ? (...args) => rpc(id, 'call', key, args) : unpack(x)
        },
        has(_, key) {
          return typeof key === 'string' && p[key] !== undefined
        },
        set(_, key, v) {
          rpc(id, 'set', key, [v])
          return true
        }
      }
    )
    objects.set(id, p)
    references.set(p, id)
    return p
  }
  globalThis.figma = handle(0)
  globalThis.console = { log() {}, warn() {}, error() {} }
  globalThis.__deliver = (id, x) => {
    const pair = waiting.get(id)
    if (!pair) return
    waiting.delete(id)
    try {
      pair[0](unpack(x))
    } catch (e) {
      pair[1](e)
    }
  }
  globalThis.__uiMessage = (msg) => ui.onmessage?.(msg, { origin: 'null' })
})()
