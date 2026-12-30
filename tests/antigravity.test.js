// dsh-antigravity-soul 回归与交互测试（零外部测试依赖，node --test）
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const require = createRequire(import.meta.url)
const core = require(join(root, 'theme-core.cjs'))

// —— 绝对隔离真实 ~/.dsh：测试内所有状态文件一律写临时目录 ——
const tmpRoot = mkdtempSync(join(tmpdir(), 'ag-soul-tests-'))
process.env.DSH_HOME = join(tmpRoot, 'dsh-home')
process.env.DSH_ANTIGRAVITY_STATE_FILE = join(tmpRoot, 'legacy-state.json')

const clientSrc = readFileSync(join(root, 'client.js'), 'utf8')
const host = await import(join(root, 'index.js') + '?test=' + Date.now())

function makeEnv({ reactImpl, MenuImpl }) {
  const store = new Map()
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  }
  const mkEl = () => ({
    style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
    setAttribute() {}, removeAttribute() {}, hasAttribute: () => false, append() {}, appendChild() {}, remove() {},
    addEventListener() {}, removeEventListener() {},
    classList: { add() {}, remove() {} },
  })
  const documentStub = {
    baseURI: 'http://127.0.0.1:65047/',
    documentElement: mkEl(), head: { append() {}, appendChild() {} }, body: mkEl(),
    createElement: mkEl, querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {}, hidden: false,
  }
  const windowStub = {
    localStorage,
    __ModuleLoader__: { load: (m) => { windowStub.__loaded = m } },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true },
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    getComputedStyle: () => ({}),
  }
  const requireStub = (name) => {
    if (name === 'react') return reactImpl
    if (name === '@deepseek-ai/dsh-client-ui-primitives') return { Menu: MenuImpl }
    return {}
  }
  new Function('window', 'document', 'require', 'MutationObserver', 'requestAnimationFrame', 'globalThis', clientSrc)(
    windowStub, documentStub, requireStub, function () { return { disconnect() {}, observe() {} } }, () => 0, windowStub,
  )
  const mod = windowStub.__loaded.factory(requireStub)
  return { mod, store, localStorage, windowStub }
}

const BasicReact = {
  createElement: (type, props, ...args) => {
    const p = { ...(props || {}) }
    if (args.length === 1) p.children = args[0]
    else if (args.length > 1) p.children = args
    return { type, props: p }
  },
  Fragment: Symbol.for('react.fragment'),
  useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
  useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v) => ({ current: v ?? null }),
  useId: () => 'id-static',
}

const noopMenu = function Menu() {}
const baseEnv = makeEnv({ reactImpl: BasicReact, MenuImpl: noopMenu })
const mod = baseEnv.mod
const T = mod.__test

const walk = (node, acc = []) => {
  if (Array.isArray(node)) { for (const c of node) walk(c, acc); return acc }
  if (!node || typeof node !== 'object') return acc
  acc.push(node)
  const kids = node.props ? node.props.children : node.children
  if (kids !== undefined && kids !== node) walk(kids, acc)
  return acc
}

const rawText = (node, acc = []) => {
  if (typeof node === 'string' || typeof node === 'number') { acc.push(String(node)); return acc }
  if (Array.isArray(node)) { for (const c of node) rawText(c, acc); return acc }
  if (node && typeof node === 'object') rawText(node.props?.children, acc)
  return acc
}

function createInteractiveHarness() {
  let active = null
  const ReactProxy = {
    ...BasicReact,
    useState: (init) => active.useState(init),
    useEffect: (fn, deps) => active.useEffect(fn, deps),
    useId: () => active.useId(),
  }
  const MenuImpl = function Menu(props) { return { type: MenuImpl, props } }
  const harnessEnv = makeEnv({ reactImpl: ReactProxy, MenuImpl })
  return {
    MenuType: MenuImpl,
    mod: harnessEnv.mod,
    mount(Component, props) {
      let hooks = []
      let cursor = 0
      let queued = []
      const runner = {
        render() {
          cursor = 0
          queued = []
          active = {
            useState(init) {
              const i = cursor++
              if (!(i in hooks)) hooks[i] = { value: typeof init === 'function' ? init() : init }
              const set = (v) => { hooks[i].value = typeof v === 'function' ? v(hooks[i].value) : v }
              return [hooks[i].value, set]
            },
            useEffect(fn, deps) {
              const i = cursor++
              const prev = hooks[i]
              const changed = !prev || !deps || !prev.deps || deps.length !== prev.deps.length || deps.some((d, k) => !Object.is(d, prev.deps[k]))
              if (changed) {
                hooks[i] = { deps, cleanup: prev?.cleanup }
                queued.push(() => {
                  if (typeof prev?.cleanup === 'function') prev.cleanup()
                  const cleanup = fn()
                  hooks[i].cleanup = typeof cleanup === 'function' ? cleanup : undefined
                })
              }
            },
            useId() {
              const i = cursor++
              if (!(i in hooks)) hooks[i] = 'hook-id-' + i
              return hooks[i]
            },
          }
          runner.tree = Component(props)
          const run = queued.splice(0)
          for (const f of run) f()
          return runner.tree
        },
        act(fn) { fn(); return runner.render() },
        unmount() { for (const h of hooks) if (typeof h?.cleanup === 'function') h.cleanup() },
      }
      runner.render()
      return runner
    },
    findMenus: (tree) => walk(tree).filter((n) => n.type === MenuImpl),
  }
}

function mockConfigForm(initial, { mutateImpl } = {}) {
  let snapshot = { status: 'ready', value: { ...initial }, revision: 1, user: {}, writable: true }
  const listeners = new Set()
  const calls = []
  const form = {
    getSnapshot: () => snapshot,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    mutate(ops) {
      calls.push(ops)
      if (mutateImpl) return mutateImpl(ops, (nextValue) => { snapshot = { ...snapshot, value: { ...nextValue }, revision: snapshot.revision + 1 } })
      const next = { ...snapshot.value }
      for (const op of ops) if (op.op === 'set') next[op.path[0]] = op.value
      snapshot = { ...snapshot, value: next, revision: snapshot.revision + 1 }
      return Promise.resolve(true)
    },
    _emit(value) { snapshot = { ...snapshot, value: { ...snapshot.value, ...value }, revision: snapshot.revision + 1 }; for (const f of [...listeners]) f() },
    _calls: calls,
  }
  return form
}

// ═════════════════════════════ Tests ═════════════════════════════

test('client.js 在最小 stub 下可求值，声明 configForms inject 并暴露 __test', () => {
  assert.ok(mod && typeof mod.apply === 'function')
  assert.ok(mod.inject.includes('configForms'))
  assert.ok(T && typeof T.buildThemeTokenLayer === 'function' && typeof T.createPrefsController === 'function')
})

test('client.js 内联共享核心与 theme-core.cjs 完全一致', () => {
  for (const id of Object.keys(core.PRESETS)) {
    assert.deepEqual(T.buildThemeTokenLayer(id, ''), core.buildThemeTokenLayer(id, ''))
  }
  assert.deepEqual(T.PRESETS, core.PRESETS)
  assert.deepEqual(T.PALETTE_CARDS, core.PALETTE_CARDS)
})

test('中英设置文案键一一对应，新控件文案齐全，且不再含双色卡/底色文案', () => {
  assert.deepEqual(Object.keys(T.LOCALE_EN).sort(), Object.keys(T.LOCALE_ZH).sort())
  for (const k of ['presetsTitle', 'accentTitle', 'accentFollow', 'lightGroupTitle', 'darkGroupTitle', 'paletteSearch', 'paletteEmpty', 'hexLabel', 'applyLabel', 'framedCanvasTitle']) {
    assert.ok(T.LOCALE_EN[k] && T.LOCALE_ZH[k], `缺少文案键 ${k}`)
  }
  assert.equal(T.LOCALE_ZH.framedCanvasTitle, '四边通铺工作区画布')
  for (const k of Object.keys(T.LOCALE_EN)) {
    assert.ok(!/base|底色|双色/i.test(k), `不应再存在底色/双色文案键: ${k}`)
  }
})

test('宿主 Config schema：23 个 volatile 字段、默认值、未知旧预设安全归一、类型校验与可序列化', () => {
  const unwrap = (v) => (v && typeof v.get === 'function' ? v.get() : v)
  const resolved = host.Config({})
  assert.equal(Object.keys(resolved).length, 23)
  assert.equal('baseColor' in resolved, false)
  for (const [k, v] of Object.entries(T.DEFAULT_FULL_PREFS)) {
    assert.equal(unwrap(resolved[k]), v, `默认字段不一致: ${k}`)
  }
  // 旧配置残留的已删除预设 id 不得打挂宿主加载：schema 接受字符串，读取/归一后回到默认 tri-1
  assert.doesNotThrow(() => host.Config({ preset: 'aura-lemon-aegean' }))
  assert.equal(host.readHostPrefs({ preset: 'aura-lemon-aegean' }).preset, 'tri-1')
  assert.equal(T.normalizePrefs({ preset: 'aura-klein', accent: 'steel' }).preset, 'tri-1')
  assert.throws(() => host.Config({ preset: 123 }))
  assert.throws(() => host.Config({ cleanBrand: 'yes' }))
  const json = JSON.stringify(host.Config.toJSON())
  assert.ok(json.includes('"volatile":true'))
  assert.doesNotThrow(() => JSON.parse(json))
})

test('宿主 apply：不注册任何自建 /prefs 路由，注册 settings.configure({auto:false}) 与首帧 index-inject', () => {
  let indexInject = null
  const registeredRoutes = []
  const configureCalls = []
  const settingsMock = {
    configure: (...args) => { configureCalls.push(args); return () => {} },
    describe: () => [],
    mutate: async () => {},
  }
  const disposers = []
  const ctx = {
    fiber: { id: 'test-fiber' },
    logger: { warn() {} },
    on: (ev, cb) => { if (ev === 'webserver/index-inject') indexInject = cb; return () => {} },
    inject: (deps, cb) => {
      if (deps.includes('settings')) {
        cb({ settings: settingsMock, on: () => {}, effect: (fn) => { const d = fn(); if (typeof d === 'function') disposers.push(d); return d } })
      }
      if (deps.includes('webServer')) {
        cb({ webServer: { register: (r) => { registeredRoutes.push(r); return () => {} } }, effect: (fn) => { const d = fn(); if (typeof d === 'function') disposers.push(d); return d } })
      }
    },
  }
  try {
    host.apply(ctx, {})
    assert.deepEqual(configureCalls[0]?.[0], { auto: false })
    assert.ok(indexInject)
    assert.equal(registeredRoutes.length, 1)
    assert.equal(registeredRoutes[0].path, host.FONT_ROUTE_PREFIX)
    assert.equal('PREFS_ROUTE_PREFIX' in host, false)

    const table = []
    indexInject(table)
    assert.equal(table.length, 4)
    assert.deepEqual(table.map((r) => r.kind), ['style', 'global', 'global', 'script'])
    assert.equal(table[1].name, '__AG_SOUL_BOOT_PREFS__')
    assert.equal(table[1].value.preset, 'tri-1')
    assert.equal('baseColor' in table[1].value, false)
    assert.equal(table[2].name, '__AG_SOUL_BOOT_META__')
    assert.equal(table[2].value.version, JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version)
    assert.ok(!table[3].text.includes('</script'))
    assert.ok(table[0].text.includes(':root[data-ag-theme='))
  } finally {
    for (const d of disposers) d()
  }
})

test('首帧预绘样式：色卡原色直进 CSS（浅卡浅底、深卡深底），明暗随偏好选择器', () => {
  const lightCss = host.buildPrepaintStyle([{ kind: 'style', text: 'body{--dsh-boot-bg:#fff;color-scheme:light}' }], {
    ...T.DEFAULT_FULL_PREFS, preset: 'tri-1',
  })
  assert.ok(lightCss.includes('--dsw-alias-bg-base:#cddadb'))
  assert.ok(lightCss.includes('--dsw-alias-brand-primary:#3472a1'))
  const darkCss = host.buildPrepaintStyle([{ kind: 'style', text: 'body{--dsh-boot-bg:#000;color-scheme:dark}' }], {
    ...T.DEFAULT_FULL_PREFS, preset: 'sesoul-mauve',
  })
  assert.ok(darkCss.includes('--dsw-alias-bg-base:#3a3149'))
  assert.ok(darkCss.includes('--dsw-alias-brand-primary:#d4af9a'))
  const bodyJs = host.buildBootBodyScript()
  assert.ok(bodyJs.includes('data-ag-theme') && bodyJs.includes('data-ag-framed'))
})

test('旧 JSON 一次性迁移：只补未设置字段、过滤已废弃 baseColor 等非配置键、不动原文件、marker 防重复', async () => {
  const dir = mkdtempSync(join(tmpRoot, 'legacy-'))
  const legacyFile = join(dir, 'dsh-antigravity-soul.json')
  const rawText = JSON.stringify({ cleanBrand: false, preset: 'tri-5', accent: 'forest', baseColor: '#123456', settingsOpen: '1', sidebarWidth: '330', __evil: 'x' })
  writeFileSync(legacyFile, rawText)

  const mutateCalls = []
  const settingsMock = {
    describe: () => [{ ns: 'antigravity-soul', revision: 7, user: { preset: 'tri-2' } }],
    mutate: async (ns, ops, rev) => { mutateCalls.push({ ns, ops, rev }) },
  }
  const res1 = await host.migrateLegacyState(settingsMock, legacyFile)
  assert.equal(res1.migrated, true)
  assert.equal(mutateCalls.length, 1)
  const { ns, ops, rev } = mutateCalls[0]
  assert.equal(ns, 'antigravity-soul')
  assert.equal(rev, 7)
  const paths = ops.map((o) => o.path[0])
  assert.ok(!paths.includes('preset'), '用户已在新系统设过的 preset 不得被旧文件覆盖')
  for (const banned of ['baseColor', 'settingsOpen', 'sidebarWidth', '__evil']) {
    assert.ok(!paths.includes(banned), `旧迁移不得写入 ${banned}`)
  }
  assert.ok(paths.includes('cleanBrand') && paths.includes('accent'))
  assert.equal(readFileSync(legacyFile, 'utf8'), rawText, '原始 JSON 文件必须保持原样')
  assert.ok(existsSync(legacyFile + '.migrated-v3'))

  const res2 = await host.migrateLegacyState(settingsMock, legacyFile)
  assert.equal(res2.migrated, false)
  assert.equal(res2.reason, 'already-migrated')
  assert.equal(mutateCalls.length, 1)
})

test('17 张 Lyon 原色卡：无任何双色卡/底色残留；蓝灰 9 新中文名 + 英文名唯一对应', () => {
  assert.equal(T.PALETTE_CARDS.length, 17)
  assert.equal(Object.keys(T.PRESETS).length, 18)
  assert.equal(T.DEFAULT_PRESET, 'tri-1')
  assert.equal('BASE_COLOR_SWATCHES' in T, false)
  assert.equal('BASE_COLOR_SWATCHES' in core, false)
  assert.ok(!clientSrc.includes('baseColor'))
  assert.ok(!clientSrc.includes('ag-base-swatch'))
  assert.ok(!('aura' in T.PRESETS) && !Object.keys(T.PRESETS).some((id) => id.startsWith('aura-')))
  for (const card of T.PALETTE_CARDS) {
    assert.equal(card.colors.length, 3, `${card.id} 必须为三色卡`)
    assert.ok(!('duo' in card))
  }
  // 蓝灰 9 重新命名（按各自底色/主色/辅色气质），旧「蓝灰 1..9」名字不再出现
  const triNames = T.PALETTE_CARDS.filter((c) => c.group === '蓝灰三色').map((c) => c.name)
  assert.deepEqual(triNames, ['冰蓝冷灰', '暖白藏蓝', '暖灰藏蓝', '冰蓝暖灰', '冷瓷钢蓝', '米白钢蓝', '暖灰钢蓝', '冰蓝藏蓝', '冷瓷藏蓝'])
  assert.ok(!T.PALETTE_CARDS.some((c) => /^蓝灰\s*\d/.test(c.name)))
  // 中英文名覆盖全部卡片 + 原版，且各自唯一
  for (const [id, def] of Object.entries(T.PRESETS)) {
    assert.ok(def.name && def.nameEn, `${id} 缺少中文或英文名`)
    assert.ok(/^[\x20-\x7E]+$/.test(def.nameEn), `${id} 英文名应为纯英文 ASCII: ${def.nameEn}`)
  }
  assert.equal(T.PRESETS['tri-1'].nameEn, 'Glacier Grey')
  assert.equal(T.PRESETS['sesoul-ink'].nameEn, 'Ink Noir')
  assert.equal(T.PRESETS['sesoul-mauve'].nameEn, 'Plum Mocha')
  assert.equal(T.PRESETS.antigravity.nameEn, 'Antigravity Original')
  assert.equal(new Set(Object.values(T.PRESETS).map((p) => p.name)).size, 18)
  assert.equal(new Set(Object.values(T.PRESETS).map((p) => p.nameEn)).size, 18)

  // 原色 hex 全部保留（原样）
  const allHex = new Set(T.PALETTE_CARDS.flatMap((c) => c.colors))
  for (const hex of ['#3472A1', '#09568C', '#A1A8AE', '#CDDADB', '#FAF8F0', '#9E9982', '#C9C2BD', '#8D9CA0', '#EAEBEF', '#1C2228', '#947862', '#F7F2EB', '#3A3149', '#D4AF9A', '#F2EBE6', '#2B4248', '#A7BFBF', '#F8F5F0', '#2C3E50', '#E6B388', '#1F4A48', '#C9A87C', '#F5F1EB', '#592E2E', '#C89C85', '#F7F0EB', '#353A47', '#B8C4D1', '#F6F7F9', '#162A46', '#D8D0C1', '#F8F6F2']) {
    assert.ok(allHex.has(hex), `缺少原色 ${hex}`)
  }
  const lightCards = T.PALETTE_CARDS.filter((c) => c.mode === 'light')
  const darkCards = T.PALETTE_CARDS.filter((c) => c.mode === 'dark')
  assert.equal(lightCards.length, 11)
  assert.equal(darkCards.length, 6)
  for (const c of darkCards) {
    assert.ok(core.relLuminance(core.CARD_ROLES[c.id].bg) < 0.25, `深色卡底色必须来自深色原色: ${c.id}`)
  }
  for (const card of T.PALETTE_CARDS) {
    for (const roleHex of Object.values(core.CARD_ROLES[card.id])) {
      assert.ok(card.colors.includes(roleHex), `${card.id} 角色色 ${roleHex} 必须取自本卡 colors`)
    }
  }
})

test('三色卡原色直铺、深浅不反转；强调色原色同值不自动提亮', () => {
  const tri1 = T.buildThemeTokenLayer('tri-1', '')
  // 冰蓝冷灰：浅色槽直接铺 #CDDADB 原色底 + #3472A1 钢蓝强调；深色槽是 Antigravity 基线回退，绝不反转生成派生色
  assert.deepEqual(tri1['--dsw-alias-bg-base'], { light: '#cddadb', dark: '#070708' })
  assert.deepEqual(tri1['--dsw-specific-sidebar-fill'], { light: '#cddadb', dark: '#070708' })
  assert.deepEqual(tri1['--dsw-alias-brand-primary'], { light: '#3472a1', dark: '#2f71e3' })
  // 选中底色用辅色原色 rgba（冷灰 #A1A8AE）
  assert.equal(tri1['--dsw-alias-appearance-selected-fill'].light, 'rgba(161, 168, 174, 0.45)')

  const mauve = T.buildThemeTokenLayer('sesoul-mauve', '')
  // 暗紫柔咖是深色卡：深色槽直接铺暗紫 #3A3149 底 + 裸粉 #D4AF9A 强调，浅色槽为基线回退
  assert.deepEqual(mauve['--dsw-alias-bg-base'], { light: '#ffffff', dark: '#3a3149' })
  assert.equal(mauve['--dsw-alias-brand-primary'].dark, '#d4af9a')
  assert.equal(mauve['--dsw-alias-link'].dark, '#d4af9a')
  assert.equal(T.resolvePresetMode('sesoul-mauve'), 'dark')
  assert.equal(T.resolvePresetMode('tri-1'), 'light')

  assert.deepEqual(T.resolveAccent('steel'), { light: '#3472A1', dark: '#3472A1', title: '钢蓝' })
  assert.deepEqual(T.resolveAccent('#112233'), { light: '#112233', dark: '#112233', title: '#112233' })
  assert.equal(T.resolveAccent('bad-hex'), null)
  const override = T.buildThemeTokenLayer('sesoul-mauve', 'forest')
  assert.equal(override['--dsw-alias-brand-primary'].dark, '#2c5838', '用户选森林绿后深浅都用同一原色，不换成浅绿')
  assert.equal(override['--dsw-alias-button-info-fill'].dark, '#2c5838')
})

test('零混色红线：所有 17 张卡的 token 都是原色或纯白/中性 rgba，绝无混出来的新 hex', () => {
  const neutralChannels = new Set(['0,0,0', '255,255,255', '24,24,27', '242,242,245'])
  for (const card of T.PALETTE_CARDS) {
    const palette = core.resolveCardPalette(card.id)
    const flat = core.buildFlatCardTokens(palette)
    const allowedHex = new Set([...card.colors.map((c) => c.toLowerCase()), '#ffffff', '#111113'])
    for (const [token, val] of Object.entries(flat)) {
      if (val.startsWith('#')) {
        assert.ok(allowedHex.has(val.toLowerCase()), `${card.id} ${token} 出现了混出来的新色值 ${val}`)
      } else if (val.startsWith('rgba(')) {
        const m = /rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(val)
        assert.ok(m, `非法 rgba: ${val}`)
        const rgb = `${Number(m[1])},${Number(m[2])},${Number(m[3])}`
        const fromCard = card.colors.some((h) => { const c = core.hexRgb(h); return `${c[0]},${c[1]},${c[2]}` === rgb })
        assert.ok(fromCard || neutralChannels.has(rgb), `${card.id} ${token} rgba 通道来自混色: ${val}`)
      } else {
        assert.fail(`未知颜色格式: ${token}=${val}`)
      }
    }
  }
})

test('ConfigForm 控制器：乐观更新不被 Host 旧回声回滚、外部变更同步、失败回滚、单次原子 reset、dispose 清理', async () => {
  const form = mockConfigForm(T.DEFAULT_FULL_PREFS)
  const controller = T.createPrefsController(form, T.DEFAULT_FULL_PREFS)

  // A. 乐观更新 + 写入未完成时 Host 旧状态回声不得回滚
  controller.set({ cleanBrand: false })
  assert.equal(controller.get().cleanBrand, false)
  form._emit({ cleanBrand: true })
  assert.equal(controller.get().cleanBrand, false, 'pendingWrites>0 时不得被旧回声打回')
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(controller.get().cleanBrand, false)
  assert.equal(form.getSnapshot().value.cleanBrand, false)

  // B. 无本地在途写入时，外部窗口变更被 adopt
  form._emit({ accent: 'forest' })
  assert.equal(controller.get().accent, 'forest')

  // C. 写入被拒绝 → 回滚到 Host 真实值
  const rejectForm = mockConfigForm(T.DEFAULT_FULL_PREFS, {
    mutateImpl: async (_ops, applySnapshot) => {
      applySnapshot({ ...T.DEFAULT_FULL_PREFS, cleanBrand: true })
      return false
    },
  })
  const c2 = T.createPrefsController(rejectForm, T.DEFAULT_FULL_PREFS)
  c2.set({ cleanBrand: false })
  assert.equal(c2.get().cleanBrand, false)
  await new Promise((r) => setTimeout(r, 0))
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(c2.get().cleanBrand, true, 'Host 拒绝后应恢复 Host 实际值')

  // D. reset 一次原子 mutate 只写差异字段并恢复全部 19 项默认值
  const resetForm = mockConfigForm({ ...T.DEFAULT_FULL_PREFS })
  const c3 = T.createPrefsController(resetForm, T.DEFAULT_FULL_PREFS)
  c3.set({ cleanBrand: false, preset: 'sesoul-tea', accent: 'klein' })
  await new Promise((r) => setTimeout(r, 0))
  const beforeCalls = resetForm._calls.length
  c3.reset()
  assert.deepEqual(c3.get(), T.DEFAULT_FULL_PREFS)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(resetForm._calls.length - beforeCalls, 1, 'reset 必须合并成一次原子 mutate')
  const resetOps = resetForm._calls.at(-1)
  assert.equal(resetOps.length, 3)
  assert.ok(resetOps.some((o) => o.path[0] === 'preset' && o.value === 'tri-1'))
  assert.ok(resetOps.some((o) => o.path[0] === 'cleanBrand' && o.value === true))
  assert.ok(resetOps.some((o) => o.path[0] === 'accent' && o.value === ''))

  // E. dispose 后解绑 Host 监听
  let notified = 0
  controller.subscribe(() => { notified++ })
  controller.dispose()
  form._emit({ cleanBrand: false })
  assert.equal(notified, 0)
  controller.set({ cleanBrand: false })
  assert.equal(notified, 0)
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

test('设置 UI 交互（官方 Menu）：始终两个下拉、浅/深分组共 18 项、外点 onClose 即关、点选即关并同步模式', () => {
  const h = createInteractiveHarness()
  const HT = h.mod.__test
  const form = mockConfigForm(HT.DEFAULT_FULL_PREFS)
  const controller = HT.createPrefsController(form, HT.DEFAULT_FULL_PREFS)
  const modes = []
  const SettingsRow = HT.createSettingsRow(controller, { syncThemeMode: (m) => modes.push(m) })
  const t = (k) => HT.LOCALE_ZH[k] || k
  const r = h.mount(SettingsRow, { t })

  assert.equal(h.findMenus(r.tree).length, 2, '只保留配色预设 + 强调色两个下拉（无双色卡底色行）')
  assert.equal(walk(r.tree).filter((n) => n.props?.role === 'switch').length, 0)
  const expandBtn = walk(r.tree).find((n) => String(n.props?.className).includes('ag-theme-settings-toggle'))
  assert.equal(expandBtn.props['aria-expanded'], false)
  r.act(() => expandBtn.props.onClick())
  assert.equal(walk(r.tree).filter((n) => n.props?.role === 'switch').length, 18)

  let paletteMenu = h.findMenus(r.tree)[0]
  assert.equal(paletteMenu.props.open, false)
  assert.equal(paletteMenu.props.portal, true)
  assert.equal(paletteMenu.props.align, 'end')
  assert.equal(paletteMenu.props.maxVisibleRows, 11)
  r.act(() => paletteMenu.props.anchor.props.onClick())
  paletteMenu = h.findMenus(r.tree)[0]
  assert.equal(paletteMenu.props.open, true)
  const labels = paletteMenu.props.items.filter((e) => e.type === 'label').map((e) => e.text)
  assert.deepEqual(labels, ['原版 · 日夜双模', '浅色色卡', '深色色卡'])
  const labelIdx = paletteMenu.props.items.map((e, i) => (e.type === 'label' ? i : -1)).filter((i) => i >= 0)
  const originalSlice = paletteMenu.props.items.slice(labelIdx[0], labelIdx[1]).filter((e) => !e.type)
  const lightSlice = paletteMenu.props.items.slice(labelIdx[1], labelIdx[2]).filter((e) => !e.type)
  const darkSlice = paletteMenu.props.items.slice(labelIdx[2]).filter((e) => !e.type)
  assert.equal(originalSlice.length, 1, '原版单列一组')
  assert.equal(originalSlice[0].id, 'antigravity')
  assert.equal(lightSlice.length, 11, '浅色组 = 蓝灰 9 + SeSoul 浅 2（原版单列）')
  assert.equal(darkSlice.length, 6, '深色组 = SeSoul 深 6')
  assert.ok(lightSlice.every((e) => HT.PRESETS[e.id].mode === 'light'))
  assert.ok(darkSlice.every((e) => HT.PRESETS[e.id].mode === 'dark'))
  assert.ok(!lightSlice.concat(darkSlice).some((e) => e.id.startsWith('aura-')))
  assert.ok(rawText(lightSlice[0].label).includes('静谧青灰'))
  assert.ok(rawText(darkSlice[0].label).includes('雅墨玄黑'))

  // 点空白 / Esc → Menu 调用 onClose → 菜单关闭
  r.act(() => paletteMenu.props.onClose())
  assert.equal(h.findMenus(r.tree)[0].props.open, false, 'onClose（外部点击/Esc）后菜单必须关闭')
  r.act(() => h.findMenus(r.tree)[0].props.anchor.props.onClick())

  // 点选深色卡「暗紫柔咖」→ 持久化 preset、菜单关闭、模式切 dark
  r.act(() => h.findMenus(r.tree)[0].props.onSelect('sesoul-mauve'))
  assert.equal(controller.get().preset, 'sesoul-mauve')
  assert.deepEqual(modes, ['dark'])
  assert.equal(h.findMenus(r.tree)[0].props.open, false)
  assert.equal(h.findMenus(r.tree).length, 2, '深色三色卡同样只有两个下拉')

  // 点选浅色卡「冷瓷钢蓝」→ 模式切回 light
  r.act(() => h.findMenus(r.tree)[0].props.onSelect('tri-5'))
  assert.equal(controller.get().preset, 'tri-5')
  assert.deepEqual(modes, ['dark', 'light'])

  // 搜索支持英文名（输入 "ink" 命中 Ink Noir）
  r.act(() => h.findMenus(r.tree)[0].props.anchor.props.onClick())
  r.act(() => h.findMenus(r.tree)[0].props.search.onChange('ink'))
  const filtered = h.findMenus(r.tree)[0].props.items.filter((e) => !e.type)
  assert.ok(filtered.some((e) => e.id === 'sesoul-ink'), '英文名应可被搜索命中')
  controller.dispose()
  r.unmount()
})

test('英文界面下卡名显示英文（Glacier Grey / Ink Noir），中文界面显示中文', () => {
  const h = createInteractiveHarness()
  const HT = h.mod.__test
  const form = mockConfigForm(HT.DEFAULT_FULL_PREFS)
  const controller = HT.createPrefsController(form, HT.DEFAULT_FULL_PREFS)
  const SettingsRow = HT.createSettingsRow(controller, {})
  const tEn = (k) => HT.LOCALE_EN[k] || k
  const r = h.mount(SettingsRow, { t: tEn })
  const paletteMenu = h.findMenus(r.tree)[0]
  assert.ok(rawText(paletteMenu.props.anchor).includes('Glacier Grey'), '英文界面触发按钮应显示 Glacier Grey')
  r.act(() => paletteMenu.props.anchor.props.onClick())
  const openMenu = h.findMenus(r.tree)[0]
  const inkEntry = openMenu.props.items.find((e) => e.id === 'sesoul-ink')
  assert.ok(rawText(inkEntry.label).includes('Ink Noir'))
  const originalEntry = openMenu.props.items.find((e) => e.id === 'antigravity')
  assert.ok(rawText(originalEntry.label).includes('Antigravity Original'))
  controller.dispose()
  r.unmount()
})

test('强调色 UI 状态：默认「跟随色卡」、跟随项可单独清除、取色草稿不关菜单、非法值禁用应用、合法 Hex 回车提交', () => {
  const h = createInteractiveHarness()
  const HT = h.mod.__test
  const form = mockConfigForm(HT.DEFAULT_FULL_PREFS)
  const controller = HT.createPrefsController(form, HT.DEFAULT_FULL_PREFS)
  const SettingsRow = HT.createSettingsRow(controller, {})
  const r = h.mount(SettingsRow, { t: (k) => HT.LOCALE_ZH[k] || k })

  assert.ok(rawText(h.findMenus(r.tree)[1].props.anchor).includes('跟随色卡'), '默认 accent="" 时触发按钮必须显示「跟随色卡」')

  r.act(() => h.findMenus(r.tree)[1].props.anchor.props.onClick())
  let accentMenu = h.findMenus(r.tree)[1]
  assert.equal(accentMenu.props.maxVisibleRows, 12)
  assert.equal(accentMenu.props.listClassName, 'ag-soul-grid-menu')
  const dotButtons = walk(accentMenu.props.children).filter((n) => String(n.props?.className || '').includes('ag-theme-accent-swatch'))
  assert.equal(dotButtons.length, 14)
  r.act(() => dotButtons[0].props.onClick({ stopPropagation() {} }))
  assert.equal(controller.get().accent, 'steel')
  assert.equal(h.findMenus(r.tree)[1].props.open, false)

  // 重新打开 → 点「跟随色卡」行 onSelect → 只清 accent，不动 preset
  r.act(() => h.findMenus(r.tree)[1].props.anchor.props.onClick())
  accentMenu = h.findMenus(r.tree)[1]
  r.act(() => accentMenu.props.onSelect('__ag-follow-card__'))
  assert.equal(controller.get().accent, '')
  assert.equal(controller.get().preset, 'tri-1')

  // 自定义 Hex：取色器连续 onChange 只改草稿不关菜单不写盘；非法禁用应用；合法 Enter 提交并关闭
  r.act(() => h.findMenus(r.tree)[1].props.anchor.props.onClick())
  accentMenu = h.findMenus(r.tree)[1]
  const colorInput = walk(accentMenu.props.children).find((n) => n.props?.type === 'color')
  r.act(() => colorInput.props.onChange({ target: { value: '#123456' } }))
  assert.equal(h.findMenus(r.tree)[1].props.open, true)
  assert.equal(controller.get().accent, '')
  const hexInput = walk(h.findMenus(r.tree)[1].props.children).find((n) => n.props?.className === 'ag-hex-input')
  r.act(() => hexInput.props.onChange({ target: { value: 'zzzz' } }))
  assert.equal(walk(h.findMenus(r.tree)[1].props.children).find((n) => String(n.props?.className).includes('ag-hex-apply')).props.disabled, true)
  r.act(() => hexInput.props.onChange({ target: { value: '112233' } }))
  assert.equal(walk(h.findMenus(r.tree)[1].props.children).find((n) => String(n.props?.className).includes('ag-hex-apply')).props.disabled, false)
  r.act(() => {
    const inp = walk(h.findMenus(r.tree)[1].props.children).find((n) => n.props?.className === 'ag-hex-input')
    inp.props.onKeyDown({ key: 'Enter', stopPropagation() {} })
  })
  assert.equal(controller.get().accent, '#112233')
  assert.equal(h.findMenus(r.tree)[1].props.open, false)
  controller.dispose()
  r.unmount()
})

test('默认四边通铺且无 CSS 圆角冲突；源码不含手写 portal / 自建 /prefs fetch；package.json 契约正确', () => {
  assert.equal(T.DEFAULT_PREFS.framedCanvas, true)
  assert.doesNotMatch(clientSrc, /ReactDOM|createPortal/)
  assert.doesNotMatch(clientSrc, /HOST_PREFS_URL|queueHostPatch|adoptHostState/)
  const roundedBlocks = clientSrc.match(/data-ag-framed='1'[^\{]*_mainPanel'\]\s*\{\s*border-radius:\s*14px/g)
  assert.equal(roundedBlocks, null, '四边通铺模式下不得残留 14px 圆角规则冲突')
  assert.ok(clientSrc.includes("data-ag-framed='0'"), '关闭四边通铺时应支持圆角画布')

  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.ok(pkg.files.includes('theme-core.cjs'), 'theme-core.cjs 必须进 npm 包')
  assert.equal(pkg.files.includes('assets'), false)
  assert.equal(pkg.files.includes('node_modules'), false)
  assert.ok(pkg.dependencies['@deepseek-ai/schemastery'], '宿主 Config schema 依赖必须声明')
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-primitives'))

  for (const f of ['InterVariable.woff2', 'JetBrainsMonoVariable.woff2', 'JetBrainsMonoItalicVariable.woff2']) {
    const buf = readFileSync(join(root, 'fonts', f))
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'wOF2')
    assert.ok(buf.byteLength < 100 * 1024)
  }
})

test('engines.dsh 覆盖 DSH 0.4 运行版本（升级 dsh 后不被 incompatible-version 拦截）', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.match(pkg.engines.dsh, /0\.4\.0-rc\.2/, 'engines.dsh 必须声明支持 0.4.0-rc.2')
})

test('新增偏好字段：snowLevel / autoPair / pairLight / pairDark 默认与归一', () => {
  assert.equal(T.DEFAULT_FULL_PREFS.snowLevel, 'medium')
  assert.equal(T.DEFAULT_FULL_PREFS.autoPair, false)
  assert.equal(T.DEFAULT_FULL_PREFS.pairLight, 'tri-1')
  assert.equal(T.DEFAULT_FULL_PREFS.pairDark, 'sesoul-ink')
  const n = T.normalizePrefs({ snowLevel: 'high', autoPair: true, pairLight: 'sesoul-ink', pairDark: 'tri-1' })
  assert.equal(n.snowLevel, 'high')
  assert.equal(n.autoPair, true)
  assert.equal(n.pairLight, '', '浅色伙伴不能是深色卡')
  assert.equal(n.pairDark, '', '深色伙伴不能是浅色卡')
  assert.equal(T.normalizePrefs({ snowLevel: 'bogus' }).snowLevel, 'medium')
  assert.deepEqual(T.SNOW_LEVELS, ['low', 'medium', 'high'])
})

test('主题包：导出可回读、字段白名单、坏包拒绝', () => {
  const pack = T.buildThemePack({ ...T.DEFAULT_FULL_PREFS, preset: 'tri-5', accent: 'steel', snowLevel: 'high', autoPair: true, pairDark: 'sesoul-mauve' })
  assert.equal(pack.schema, 'dsh-antigravity-soul/theme-pack')
  assert.equal(pack.version, 1)
  assert.ok(!('exportedAt' in pack.prefs))
  const round = T.parseThemePack(JSON.stringify(pack))
  assert.equal(round.ok, true)
  assert.equal(round.prefs.preset, 'tri-5')
  assert.equal(round.prefs.snowLevel, 'high')
  assert.equal(round.prefs.autoPair, true)
  assert.equal(round.prefs.pairDark, 'sesoul-mauve')
  assert.equal('evil' in round.prefs, false)
  const r2 = T.parseThemePack(JSON.stringify({ schema: 'dsh-antigravity-soul/theme-pack', prefs: { preset: 'nope', accent: '#1234567', snowLevel: 'extreme', evil: 1 } }))
  assert.equal(r2.ok, true)
  assert.equal(r2.prefs.preset, 'tri-1')
  assert.equal(r2.prefs.accent, '')
  assert.equal(r2.prefs.snowLevel, 'medium')
  assert.equal('evil' in r2.prefs, false)
  assert.equal(T.parseThemePack('not json').ok, false)
  assert.equal(T.parseThemePack(JSON.stringify({ schema: 'other', prefs: {} })).ok, false)
  assert.equal(T.parseThemePack(JSON.stringify({ schema: 'dsh-antigravity-soul/theme-pack' })).ok, false)
})

test('DSH 兼容判定与雪点等级/可见性暂停的静态契约', () => {
  assert.equal(T.checkDshCompat('0.4.0-rc.2', '^0.4.0-rc.2'), true)
  assert.equal(T.checkDshCompat('0.5.0', '^0.4.0-rc.2'), false)
  assert.equal(T.checkDshCompat('', '^0.4.0-rc.2'), null)
  assert.match(clientSrc, /function onVisibilityChange\(\)/)
  assert.match(clientSrc, /document\.addEventListener\('visibilitychange', onVisibilityChange\)/)
  assert.doesNotMatch(clientSrc, /frameId = window\.requestAnimationFrame\(tick\);\s*\n\s*if \(document\.hidden\) return;/)
  assert.match(clientSrc, /function levelFactor\(\)/)
  assert.match(clientSrc, /refreshDensity\(\)/)
})

test('设置 UI 新增：雪点强度三档、深浅配对、主题包按钮、自检面板', () => {
  const h = createInteractiveHarness()
  const HT = h.mod.__test
  const form = mockConfigForm(HT.DEFAULT_FULL_PREFS)
  const controller = HT.createPrefsController(form, HT.DEFAULT_FULL_PREFS)
  const SettingsRow = HT.createSettingsRow(controller, {})
  const t = (k) => HT.LOCALE_ZH[k] || k
  const r = h.mount(SettingsRow, { t })
  const expandBtn = walk(r.tree).find((n) => String(n.props?.className).includes('ag-theme-settings-toggle'))
  r.act(() => expandBtn.props.onClick())

  const seg = walk(r.tree).filter((n) => String(n.props?.className).includes('ag-theme-seg-btn'))
  assert.equal(seg.length, 3)
  r.act(() => seg[2].props.onClick())
  assert.equal(controller.get().snowLevel, 'high')

  const pairSwitch = walk(r.tree).find((n) => n.props?.role === 'switch' && n.props?.['aria-label'] === '随外观自动切换')
  assert.ok(pairSwitch, '应有随外观自动切换开关')
  r.act(() => pairSwitch.props.onClick())
  assert.equal(controller.get().autoPair, true)
  assert.equal(walk(r.tree).filter((n) => String(n.props?.className) === 'ag-theme-pair-select').length, 2)

  assert.ok(walk(r.tree).some((n) => n.props?.className === 'ag-theme-pack-btn'))
  assert.ok(walk(r.tree).some((n) => n.props?.className === 'ag-theme-selfcheck'))
  assert.ok(rawText(walk(r.tree).find((n) => n.props?.className === 'ag-theme-selfcheck')).join(' ').includes('自检'))
  controller.dispose()
  r.unmount()
})

test('原版是日夜双模：不归浅色组、不强制切外观、token 同时含日与夜', () => {
  assert.equal(T.resolvePresetMode('antigravity'), 'both')
  const layer = T.buildThemeTokenLayer('antigravity', '')
  assert.deepEqual(layer['--dsw-alias-bg-base'], { light: '#ffffff', dark: '#070708' })
  assert.deepEqual(layer['--dsw-alias-brand-primary'], { light: '#2f75c3', dark: '#2f71e3' })
  const h = createInteractiveHarness()
  const HT = h.mod.__test
  const form = mockConfigForm(HT.DEFAULT_FULL_PREFS)
  const controller = HT.createPrefsController(form, HT.DEFAULT_FULL_PREFS)
  const modes = []
  const SettingsRow = HT.createSettingsRow(controller, { syncThemeMode: (m) => modes.push(m) })
  const t = (k) => HT.LOCALE_ZH[k] || k
  const r = h.mount(SettingsRow, { t })
  r.act(() => h.findMenus(r.tree)[0].props.onSelect('antigravity'))
  assert.equal(controller.get().preset, 'antigravity')
  assert.equal(modes.length, 0, '原版不得强行切换到浅色外观')
})

test('深浅配对只在 colorScheme 真的变化时动作：同 scheme 的 theme/change（overrideTokens 也会发）不得抢回手动选的预设', () => {
  assert.match(clientSrc, /let lastScheme = schemeOf\(\)/)
  assert.match(clientSrc, /if \(scheme === lastScheme\) return;\s*\n\s*lastScheme = scheme;/)
})
