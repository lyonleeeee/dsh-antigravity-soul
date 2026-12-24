// dsh-antigravity-soul 回归测试（零依赖，node --test）
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const clientSrc = readFileSync(join(root, 'client.js'), 'utf8')

// —— 独立临时状态文件，绝不碰真实 ~/.dsh ——
process.env.DSH_ANTIGRAVITY_STATE_FILE = join(mkdtempSync(join(tmpdir(), 'ag-soul-state-')), 'state.json')
const host = await import(join(root, 'index.js') + '?test=' + Date.now())

// —— 最小 client stub：只为让 client.js 求值并拿到 factory 与 __test ——
let loaded = null
const store = new Map()
const localStorageStub = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
}
const mkEl = () => ({
  style: { setProperty() {}, removeProperty() {} },
  setAttribute() {}, removeAttribute() {}, append() {}, appendChild() {}, remove() {},
  addEventListener() {}, removeEventListener() {},
  classList: { add() {}, remove() {} },
})
const documentStub = {
  baseURI: 'http://127.0.0.1:65047/',
  documentElement: mkEl(), head: { append() {}, appendChild() {} }, body: mkEl(),
  createElement: mkEl, querySelector: () => null, querySelectorAll: () => [],
  addEventListener() {}, hidden: false,
}
const windowStub = {
  localStorage: localStorageStub,
  __ModuleLoader__: { load: (m) => { loaded = m } },
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  addEventListener() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  getComputedStyle: () => ({}),
}
const ReactStub = {
  createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
  useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
  useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v) => ({ current: v ?? null }),
  useId: () => 'id',
}
const requireStub = (n) => (n === 'react' ? ReactStub : {})

new Function('window', 'document', 'require', 'MutationObserver', 'requestAnimationFrame', clientSrc)(
  windowStub, documentStub, requireStub, function () { return { disconnect() {}, observe() {} } }, () => 0)
const mod = loaded.factory(requireStub)
const T = mod.__test

function captureSettings() {
  const captured = {}
  const ctx = {
    effect: (fn) => { try { fn() } catch {} },
    on: () => () => {},
    logger: { warn() {} },
    locale: { register() { return () => {} } },
    theme: { overrideTokens() { return () => {} } },
    slots: {
      inject: (name, cb) => { try { cb() } catch {} return () => {} },
      register: (opts, comp) => { captured[opts.name] = { opts, comp }; return () => {} },
    },
    get: () => undefined,
  }
  mod.apply(ctx)
  return captured['settings.general.item'] || captured['plugins.bundle.config']
}
const walk = (node, acc = []) => {
  if (Array.isArray(node)) { for (const c of node) walk(c, acc); return acc }
  if (!node || typeof node !== 'object') return acc
  acc.push(node)
  for (const c of node.children || []) walk(c, acc)
  return acc
}

test('client.js 可在最小 stub 下求值，暴露 apply / inject / __test', () => {
  assert.ok(loaded && typeof loaded.factory === 'function')
  assert.equal(typeof mod.apply, 'function')
  assert.ok(Array.isArray(mod.inject))
  assert.ok(T && typeof T.buildThemeTokenLayer === 'function')
})

test('中英设置文案键一一对应（含预设与强调色）', () => {
  assert.deepEqual(Object.keys(T.LOCALE_EN).sort(), Object.keys(T.LOCALE_ZH).sort())
  for (const k of ['presetsTitle', 'accentTitle', 'advancedTitle', 'expandLabel', 'collapseLabel', 'presetPaper', 'presetMidnight', 'accentCustom']) {
    assert.ok(T.LOCALE_EN[k] && T.LOCALE_ZH[k], `缺少文案键 ${k}`)
  }
})

test('宿主持久化：原子写、白名单、null 删除键', () => {
  assert.deepEqual(host.readState(), {})
  const state = host.writeState({ cleanBrand: false, preset: 'paper', accent: '#112233', __evil: 'x' })
  assert.equal(state.cleanBrand, false)
  assert.equal(state.preset, 'paper')
  assert.equal(state.accent, '#112233')
  assert.equal('__evil' in state, false, '非白名单键不得落盘')
  const next = host.writeState({ accent: null })
  assert.equal('accent' in next, false)
  assert.equal(next.preset, 'paper', '未涉及的键保持不动')
})

test('宿主 prefs 路由：loopback + 同源围栏、GET/POST 合并、非法体拒绝', async () => {
  let route = null
  const ctx = {
    logger: { warn() {} },
    on: () => () => {},
    inject: (deps, cb) => {
      assert.ok(deps.includes('webServer'))
      cb({
        webServer: { register: (r) => { if (r.path === host.PREFS_ROUTE_PREFIX) route = r; return () => {} } },
        effect: (fn) => { fn(); return () => {} },
      })
    },
  }
  host.apply(ctx)
  assert.ok(route, '应注册 prefs 路由')
  const mkReq = (method, body, extra = {}) => ({
    method, url: host.PREFS_ROUTE_PREFIX,
    headers: { host: '127.0.0.1:65047', origin: 'http://127.0.0.1:65047', 'content-type': 'application/json', ...extra },
    socket: { remoteAddress: '127.0.0.1' },
    async *[Symbol.asyncIterator]() { if (body) yield Buffer.from(body) },
  })
  const mkRes = () => {
    const out = { status: 0, body: '' }
    return {
      writeHead(s) { out.status = s },
      end(d) { out.body += d || '' },
      _out: out,
    }
  }
  // 非 loopback → 403
  const bad = mkRes()
  await route.handler({ ...mkReq('GET'), socket: { remoteAddress: '10.0.0.9' } }, bad)
  assert.equal(bad._out.status, 403)
  // 跨站 Origin → 403
  const cross = mkRes()
  await route.handler(mkReq('GET', '', { origin: 'http://evil.example' }), cross)
  assert.equal(cross._out.status, 403)
  // GET 返回已存状态
  const get = mkRes()
  await route.handler(mkReq('GET'), get)
  assert.equal(get._out.status, 200)
  assert.equal(JSON.parse(get._out.body).state.preset, 'paper')
  // POST 合并
  const post = mkRes()
  await route.handler(mkReq('POST', JSON.stringify({ patch: { settingsOpen: '1' } })), post)
  assert.equal(post._out.status, 200)
  assert.equal(JSON.parse(post._out.body).state.settingsOpen, '1')
  assert.equal(JSON.parse(post._out.body).state.preset, 'paper')
  // 非法 JSON → 400
  const badJson = mkRes()
  await route.handler(mkReq('POST', '{oops'), badJson)
  assert.equal(badJson._out.status, 400)
})

test('配色预设与强调色：token 层只覆盖明暗成对的 --dsw-* 变量', () => {
  assert.equal(Object.keys(T.PRESETS).length, 3)
  const base = T.buildThemeTokenLayer('antigravity', '')
  assert.deepEqual(base['--dsw-alias-bg-base'], { light: '#ffffff', dark: '#070708' })
  const paper = T.buildThemeTokenLayer('paper', '#123456')
  assert.deepEqual(paper['--dsw-alias-bg-base'], { light: '#faf7f2', dark: '#1c1917' })
  assert.deepEqual(paper['--dsw-alias-brand-primary'], { light: '#123456', dark: '#123456' })
  for (const [name, pair] of Object.entries(paper)) {
    assert.ok(name.startsWith('--dsw-'), `非 --dsw-* token: ${name}`)
    assert.equal(typeof pair.light, 'string')
    assert.equal(typeof pair.dark, 'string')
  }
  assert.equal(T.resolveAccent('not-a-color'), null)
  assert.deepEqual(T.resolveAccent('blue'), { light: '#2f75c3', dark: '#2f71e3' })
})

test('图标定义与官方 ICON_SYMBOLS 契约一致，且通过官方校验规则', () => {
  const icons = T.buildThemeIconDefinitions()
  const keys = Object.keys(icons)
  assert.ok(keys.length >= 30, `图标数量过少: ${keys.length}`)
  for (const id of keys) {
    assert.match(id, /^dsw-icon-[a-z0-9-]+-(regular|medium)$/)
    assert.equal(T.validateThemeIconMarkup(id, icons[id]), true, `图标 ${id} 未通过校验`)
  }
  assert.equal(T.validateThemeIconMarkup('dsw-icon-x-regular', '<svg><script/></svg>'), false)
  assert.equal(T.validateThemeIconMarkup('dsw-icon-x-regular', '<svg viewBox="0 0 16 16"><path id="wrong"/></svg>'), false)
})

test('设置 UI：默认收起 + 预设卡片 + 强调色 + 展开时 17 个开关', () => {
  const entry = captureSettings()
  assert.ok(entry, '应注册 settings.general.item')
  const t = (k) => 'T:' + k
  store.clear()
  let nodes = walk(entry.comp({ t }))
  assert.equal(nodes.find((n) => n.props && String(n.props.className).includes('ag-theme-settings-toggle'))?.props['aria-expanded'], false)
  assert.equal(nodes.some((n) => n.props && n.props.id === 'ag-theme-settings-body'), false)
  assert.equal(nodes.filter((n) => n.props && String(n.props.className).includes('ag-theme-preset-card')).length, 3)
  assert.equal(nodes.filter((n) => n.props && String(n.props.className).includes('ag-theme-accent-dot')).length, T.ACCENT_SWATCHES.length)
  assert.equal(nodes.filter((n) => n.props && String(n.props.className) === 'ag-theme-switch').length, 0)

  store.set('dsh-antigravity-soul:settings-open:v1', '1')
  nodes = walk(entry.comp({ t }))
  assert.equal(nodes.find((n) => n.props && String(n.props.className).includes('ag-theme-settings-toggle'))?.props['aria-expanded'], true)
  assert.equal(nodes.filter((n) => n.props && String(n.props.className) === 'ag-theme-switch').length, 17)
})

test('发布包不含截图，字体为拉丁子集（woff2）', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.equal(pkg.files.includes('assets'), false, '截图不应进 npm 包')
  for (const f of ['InterVariable.woff2', 'JetBrainsMonoVariable.woff2', 'JetBrainsMonoItalicVariable.woff2']) {
    const buf = readFileSync(join(root, 'fonts', f))
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'wOF2')
    assert.ok(buf.byteLength < 100 * 1024, `${f} 应完成子集化（实得 ${buf.byteLength} B）`)
  }
})
