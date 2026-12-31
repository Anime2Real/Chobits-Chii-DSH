// 冒烟测试(无浏览器):验证 bundle 符合 ModuleLoader 契约、apply 在
// 有无 theme 服务的两种环境下都能正确注册与清理。
// 用法:node scripts/smoke.mjs(或 pnpm smoke)
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// ---- 最小 DOM 桩 ----
const elements = []
globalThis.document = {
  head: {
    appendChild(el) { elements.push(el) },
    querySelectorAll: () => [], querySelector: () => null
  },
  body: {
    appendChild(el) { elements.push(el) },
    querySelectorAll: () => [], querySelector: () => null,
    setAttribute() {},
    removeAttribute() {}
  },
  createElement: () => ({
    setAttribute() {},
    addEventListener() {},
    removeEventListener() {},
    style: { setProperty() {}, removeProperty() {} },
    appendChild() {},
    set textContent(v) { this._text = v },
    get textContent() { return this._text }
  }),
  querySelectorAll: () => [], querySelector: () => null
}
// 前三个用例只验证皮肤注册，避免后台加载模型干扰最后的行为回放。
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => 'off' } })
globalThis.window = globalThis
if (typeof globalThis.addEventListener !== 'function') {
  globalThis.addEventListener = () => {}
  globalThis.removeEventListener = () => {}
}

let registered = null
globalThis.__ModuleLoader__ = {
  load(entry) {
    assert.equal(registered, null, '重复注册')
    registered = entry
  }
}

await import(pathToFileURL(join(root, 'lib/client.js')).href + '?smoke=' + Date.now())

assert.ok(registered, 'bundle 未调用 window.__ModuleLoader__.load')
assert.equal(registered.id, 'chobits-chii-dsh')

const reactStub = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {}
}
const mod = registered.factory((id) => {
  if (id === 'react') return reactStub
  throw new Error('皮肤插件不应 require 其他模块: ' + id)
})
assert.equal(typeof mod.apply, 'function', 'factory 须返回带 apply 的模块')
assert.ok(Array.isArray(mod.inject) && mod.inject.includes('theme'), '插件须声明 inject: [theme],否则 theme 未就绪时会被静默跳过')

// ---- 环境 1:无 theme 服务(仅样式通道) ----
const ctxNoTheme = {
  get: () => undefined,
  effect: (fn) => fn()
}
mod.apply(ctxNoTheme)

// ---- 环境 2:有 theme 服务(token 通道) ----
let overrideDisposed = false
const seenTokens = []
const themeMock = {
  overrideTokens(source, tokens) {
    assert.equal(source, 'chobits-chii')
    for (const [name, pair] of Object.entries(tokens)) {
      assert.ok(name.startsWith('--dsw-'), 'token 名应为 --dsw-*: ' + name)
      assert.equal(typeof pair.light, 'string', name + ' 缺 light')
      assert.equal(typeof pair.dark, 'string', name + ' 缺 dark')
      seenTokens.push(name)
    }
    return () => { overrideDisposed = true }
  }
}
const ctxWithTheme = {
  get: (name) => (name === 'theme' ? themeMock : undefined),
  effect: (fn) => fn()
}
mod.apply(ctxWithTheme)

assert.ok(seenTokens.length > 0, 'theme.overrideTokens 未被调用')
assert.ok(elements.some((el) => el._text && el._text.includes('--dsw-alias-brand-primary')), '样式注入缺少 token 变量层')
assert.ok(elements.some((el) => el._text && el._text.includes('chobits-chii-wall')), '样式注入缺少照片墙样式')
assert.ok(elements.some((el) => el.className === 'chobits-chii-wall'), '照片墙元素未挂载')

// ---- 环境 3:有 slots 服务(Plugins 页配置项) ----
const configRegistrations = []
const slotsMock = {
  inject(name, fn) {
    assert.equal(name, 'plugins.bundle.config')
    const dispose = fn()
    return dispose
  },
  register(descriptor, component) {
    configRegistrations.push({ descriptor, component })
    return () => {}
  }
}
const ctxWithSlots = {
  get: (name) => (name === 'theme' ? themeMock : name === 'slots' ? slotsMock : undefined),
  effect: (fn) => fn()
}
mod.apply(ctxWithSlots)
assert.equal(configRegistrations.length, 1, 'Plugins 页配置项未注册')
assert.equal(configRegistrations[0].descriptor.key, 'chobits-chii-dsh', '配置项必须挂在本 bundle 的 key 下')
const tree = configRegistrations[0].component({})
assert.ok(tree && typeof tree.type !== 'undefined', '配置组件应返回 React 元素')

console.log(`smoke ok:${seenTokens.length} 个 token 校验通过,样式注入 ${elements.length} 个元素,配置项 ${configRegistrations.length} 个`)

// 在实际产物中模拟模型加载和两个并发会话。独立 factory 避免复用上面的脚本加载缓存。
globalThis.localStorage.getItem = () => null
const motions = []
let status
let disposeMascot
globalThis.innerWidth = 1200
document.head.appendChild = el => el.onload?.()
document.addEventListener = document.removeEventListener = () => {}
globalThis.PIXI = {
  Application: class {
    renderer = { resize() {} }
    stage = { addChild() {} }
    destroy() {}
  },
  live2d: { Live2DModel: { from: async () => ({ motion: group => motions.push(group), destroy() {} }) } }
}
const remote = {
  $on(event, handler) {
    assert.equal(event, 'api-session/status')
    status = handler
    return () => { status = undefined }
  }
}
const live = registered.factory(() => reactStub).apply({
  get: name => name === 'remote' ? remote : undefined,
  effect(fn, label) {
    if (label.endsWith(': live2d')) disposeMascot = fn()
  }
})
status('a', true)
await new Promise(resolve => setImmediate(resolve))
status('a', true)
status('b', true)
const conversations = live.activeConversations()
assert.equal(conversations.length, 2)
assert.equal(conversations[0].characterId, 'chii-default')
assert.equal(conversations[0].channel, 'agent')
assert.equal(conversations[0].memoryKey, null)
assert.notEqual(conversations[0].sessionId, conversations[1].sessionId)
assert.equal(conversations[0].userId, conversations[1].userId)
status('a', false)
status('a', false)
assert.deepEqual(live.activeConversations(), [conversations[1]])
assert.deepEqual(motions, ['Look'])
status('b', false)
assert.deepEqual(motions, ['Look', 'Idle'])
status('new', true)
disposeMascot()
assert.deepEqual(live.activeConversations(), [])
assert.equal(status, undefined)
console.log('runtime ok: 预加载、并发会话、重复通知和卸载')

// Re-evaluate the delivered bundle with a persisted profile and blocked storage.
function probeProfile() {
  const plugin = registered.factory(() => reactStub).apply({
    get: name => name === 'remote' ? remote : undefined,
    effect(fn, label) {
      if (label.endsWith(': live2d')) disposeMascot = fn()
    }
  })
  status('shared-name', true)
  const [snapshot] = plugin.activeConversations()
  disposeMascot()
  return snapshot
}
const profiles = new Map()
globalThis.localStorage.getItem = key => profiles.get(key) ?? null
globalThis.localStorage.setItem = (key, value) => profiles.set(key, value)
const local = probeProfile()
assert.equal(local.scope, 'local')
assert.equal(local.sessionId, probeProfile().sessionId)
assert.equal(profiles.size, 1)
globalThis.localStorage.getItem = () => { throw new Error('disabled') }
const temporary = probeProfile()
assert.equal(temporary.scope, 'temporary')
assert.equal(temporary.memoryKey, null)
assert.notEqual(temporary.userId, local.userId)
console.log('session ok: 本地身份复用、存储不可用时隔离')
