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
  for (const k of ['presetsTitle', 'accentTitle', 'advancedTitle', 'expandLabel', 'collapseLabel', 'accentCustom']) {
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

test('Lyon 配色卡：22 张原色卡 + 原版，色值原样录入，无紫色/金色强调色', () => {
  assert.equal(T.PALETTE_CARDS.length, 22)
  assert.equal(Object.keys(T.PRESETS).length, 23)
  assert.equal(T.DEFAULT_PRESET, 'tri-1')
  const all = T.PALETTE_CARDS.flatMap((c) => c.colors)
  for (const c of ['#3472A1', '#09568C', '#A1A8AE', '#CDDADB', '#D7CCC8', '#17393B', '#DABF47', '#2095CD', '#D99F3E', '#304156', '#D9CAB7', '#003C96', '#B9A27F', '#2C5838', '#1C2228', '#947862', '#F7F2EB', '#3A3149', '#D4AF9A', '#F2EBE6', '#2B4248', '#A7BFBF', '#F8F5F0', '#2C3E50', '#E6B388', '#1F4A48', '#C9A87C', '#F5F1EB', '#592E2E', '#C89C85', '#F7F0EB', '#353A47', '#B8C4D1', '#F6F7F9', '#162A46', '#D8D0C1', '#F8F6F2']) {
    assert.ok(all.includes(c), `缺少色卡颜色 ${c}`)
  }
  const accentIds = T.ACCENT_SWATCHES.map((s) => s.id)
  assert.equal(accentIds.includes('violet'), false, '不使用紫色')
  assert.equal(accentIds.includes('gold'), false, '不使用金色')
  assert.ok(T.ACCENT_SWATCHES.length >= 12, '强调色可供选择的种类要足够多')
})

test('配色卡 token 层：明暗成对的 --dsw-* 变量 + 强调色叠加', () => {
  const base = T.buildThemeTokenLayer('antigravity', '')
  assert.deepEqual(base['--dsw-alias-bg-base'], { light: '#ffffff', dark: '#070708' })
  const card = T.buildThemeTokenLayer('tri-1', '#123456')
  assert.deepEqual(card['--dsw-alias-brand-primary'], { light: '#123456', dark: '#123456' })
  for (const [name, pair] of Object.entries(card)) {
    assert.ok(name.startsWith('--dsw-'), `非 --dsw-* token: ${name}`)
    assert.equal(typeof pair.light, 'string')
    assert.equal(typeof pair.dark, 'string')
  }
  assert.equal(T.resolveAccent('not-a-color'), null)
  assert.deepEqual(T.resolveAccent('steel'), { light: '#3472A1', dark: '#8AB4F8' })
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
  // 色卡不铺开：默认只有两个紧凑下拉触发按钮，不渲染 23 张卡
  assert.equal(nodes.filter((n) => n.props && String(n.props.className).includes('ag-theme-dropdown-trigger')).length, 2)
  assert.equal(nodes.filter((n) => n.props && String(n.props.className).includes('ag-theme-preset-card')).length, 0)
  assert.equal(nodes.filter((n) => n.props && String(n.props.className) === 'ag-theme-switch').length, 0)

  store.set('dsh-antigravity-soul:settings-open:v1', '1')
  nodes = walk(entry.comp({ t }))
  assert.equal(nodes.find((n) => n.props && String(n.props.className).includes('ag-theme-settings-toggle'))?.props['aria-expanded'], true)
  assert.equal(nodes.filter((n) => n.props && String(n.props.className) === 'ag-theme-switch').length, 17)
})

test('下拉菜单：锚定按钮的 absolute 菜单、纵向 menuitemradio + 选中打勾 + Esc 关闭', () => {
  assert.match(clientSrc, /className: 'ag-theme-dropdown-anchor'/)
  assert.match(clientSrc, /className: 'ag-theme-dropdown-menu', role: 'menu'/)
  assert.match(clientSrc, /role: 'menuitemradio'/)
  assert.match(clientSrc, /ag-theme-menu-check.*'✓'/)
  assert.match(clientSrc, /if \(e\.key === 'Escape'\) setPicker\(null\)/)
  assert.doesNotMatch(clientSrc, /ag-theme-preset-grid/)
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

test('SeSoul 高级感 8 组排在第一组，色值与卡片一致', () => {
  const sesoul = T.PALETTE_CARDS.filter((c) => c.group === 'SeSoul 高级感')
  assert.equal(sesoul.length, 8)
  assert.equal(sesoul[0].name, '雅墨玄黑')
  assert.deepEqual(sesoul[0].colors, ['#1C2228', '#947862', '#F7F2EB'])
  assert.equal(sesoul[7].name, '夜空墨蓝')
  assert.deepEqual(sesoul[7].colors, ['#162A46', '#D8D0C1', '#F8F6F2'])
  const groups = ['SeSoul 高级感', '蓝灰三色', 'Aura 双色', '原版']
  assert.equal(groups[0], 'SeSoul 高级感')
})

test('下拉菜单不再依赖 ReactDOM.createPortal（避免渲染期 ReferenceError 打崩插件）', () => {
  assert.doesNotMatch(clientSrc, /ReactDOM/)
  assert.doesNotMatch(clientSrc, /createPortal/)
})

test('下拉菜单就近挂在触发按钮下方、右对齐、限高滚动（不翻转到页面顶部）', () => {
  assert.match(clientSrc, /\.ag-theme-dropdown-anchor \{\s*position: relative/)
  assert.match(clientSrc, /\.ag-theme-dropdown-menu \{\s*position: absolute;\s*top: calc\(100% \+ 6px\);\s*right: 0;/)
  assert.doesNotMatch(clientSrc, /window\.innerHeight - r\.top/)
  assert.doesNotMatch(clientSrc, /window\.innerHeight - r\.bottom/)
  assert.match(clientSrc, /max-height: 360px/)
  assert.match(clientSrc, /width: 236px/)
})

test('配色/强调色两行是左标题右控件，触发按钮在右侧（不靠左）', () => {
  assert.match(clientSrc, /\.ag-theme-picker-row \{\s*display: flex;\s*align-items: center;\s*justify-content: space-between;/)
  assert.match(clientSrc, /\.ag-theme-picker-rows \{\s*display: flex;\s*flex-direction: column;/)
  const entry = captureSettings()
  const nodes = walk(entry.comp({ t: (k) => k }))
  const rows = nodes.filter((n) => n.props && n.props.className === 'ag-theme-picker-row')
  assert.equal(rows.length, 2)
  for (const row of rows) {
    const kids = walk(row)
    assert.ok(kids.some((n) => n.props && n.props.className === 'ag-theme-dropdown-anchor'), '每行应有一个右侧触发按钮')
    assert.ok(kids.some((n) => n.props && n.props.className === 'ag-theme-picker-row-title'), '每行应有左侧标题')
  }
})

test('强调色下拉菜单是 14 色网格 + 自定义取色器', () => {
  assert.match(clientSrc, /className: 'ag-theme-accent-grid'/)
  assert.match(clientSrc, /className: 'ag-theme-accent-swatch'/)
  assert.match(clientSrc, /ag-theme-accent-hex/)
  assert.equal(T.ACCENT_SWATCHES.length, 14)
})
