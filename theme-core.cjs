// Shared pure palette & role mapping core for dsh-antigravity-soul.
// Dual-consumed as CommonJS by the host half (index.js) and inlined verbatim into
// client.js (between the SHARED THEME CORE markers, kept in sync by `npm run sync:core`).
//
// Design contract (per Lyon):
// - Use the palette colors AS GIVEN. Never mix white/black into them to synthesize
//   new hex values, and never invert a light card into a dark palette (or vice versa).
// - Every card belongs to ONE appearance family: 'light' (浅色色卡) or 'dark' (深色色卡).
// - Three-color cards map their own colors straight onto roles:
//   bg (canvas + sidebar) / accent (brand, buttons, links) / secondary (selected fills).
'use strict';
const AgSoulCore = (() => {
  const SETTINGS_NAMESPACE = 'antigravity-soul';
  const DEFAULT_PRESET = 'tri-1';
  const BOOT_PREFS_GLOBAL = '__AG_SOUL_BOOT_PREFS__';

  // `framedCanvas: true` = Antigravity edge-to-edge continuous surface (四边通铺, default).
  // `framedCanvas: false` = inset rounded workspace card.
  const DEFAULT_PREFS = Object.freeze({
    cleanBrand: true,
    framedCanvas: true,
    topTitlebarHeader: true,
    hideWindowsMenu: true,
    compactSidebar: true,
    antigravityComposer: true,
    modelBrandIcons: true,
    antigravityIcons: true,
    antigravityFonts: true,
    antigravityMarkdown: true,
    dotRail: true,
    monoSend: true,
    motionEnabled: true,
    messageMotion: true,
    smoothCaret: true,
    starfield: true,
    soulHome: true,
    autoPair: false,
  });

  const SNOW_LEVELS = Object.freeze(['low', 'medium', 'high']);
  const DEFAULT_SNOW_LEVEL = 'medium';

  const ROOT_ATTR_BY_PREF = Object.freeze({
    cleanBrand: 'data-ag-clean-brand',
    framedCanvas: 'data-ag-framed',
    topTitlebarHeader: 'data-ag-top-header',
    hideWindowsMenu: 'data-ag-hide-win-menu',
    compactSidebar: 'data-ag-compact-sidebar',
    antigravityComposer: 'data-ag-composer',
    modelBrandIcons: 'data-ag-model-icons',
    antigravityIcons: 'data-ag-icons',
    antigravityFonts: 'data-ag-fonts',
    antigravityMarkdown: 'data-ag-markdown',
    dotRail: 'data-ag-dot-rail',
    monoSend: 'data-ag-mono-send',
    motionEnabled: 'data-ag-motion-enabled',
    soulHome: 'data-ag-soul-home',
  });

  /** Antigravity 原版 baseline tokens (used by the `antigravity` preset & non-active mode fallback). */
  const THEME_TOKENS = Object.freeze({
    '--dsw-alias-bg-base': { light: '#ffffff', dark: '#070708' },
    '--dsw-alias-bg-document-preview': { light: '#f7f7f8', dark: '#161618' },
    '--dsw-alias-bg-layer-1': { light: '#ffffff', dark: '#202023' },
    '--dsw-alias-bg-layer-2': { light: '#fafafb', dark: '#242428' },
    '--dsw-alias-bg-layer-3': { light: '#f3f3f5', dark: '#2c2c32' },
    '--dsw-alias-bg-module-platform': { light: '#f3f3f5', dark: '#26262b' },
    '--dsw-alias-bg-overlay': { light: '#ffffff', dark: '#242428' },
    '--dsw-alias-border-l1': { light: 'rgba(0, 0, 0, 0.06)', dark: 'rgba(255, 255, 255, 0.07)' },
    '--dsw-alias-border-l2': { light: 'rgba(0, 0, 0, 0.10)', dark: 'rgba(255, 255, 255, 0.11)' },
    '--dsw-alias-border-l3': { light: 'rgba(0, 0, 0, 0.16)', dark: 'rgba(255, 255, 255, 0.16)' },
    '--dsw-alias-appearance-selected-fill': { light: '#ececef', dark: '#2c2c32' },
    '--dsw-alias-brand-primary': { light: '#2f75c3', dark: '#2f71e3' },
    '--dsw-alias-brand-primary-new-colorprimary-new-color': { light: '#2f75c3', dark: '#2f71e3' },
    '--dsw-alias-button-info-fill': { light: '#1a73e8', dark: '#2563eb' },
    '--dsw-alias-label-on-color': { light: '#ffffff', dark: '#ffffff' },
    '--dsw-alias-label-primary': { light: '#18181b', dark: '#f2f2f5' },
    '--dsw-alias-label-secondary': { light: '#4e515a', dark: '#b8bac2' },
    '--dsw-alias-label-tertiary': { light: '#636670', dark: '#9c9fa9' },
    '--dsw-alias-label-primary-foreground': { light: '#ffffff', dark: '#111113' },
    '--dsw-alias-link': { light: '#2f75c3', dark: '#2f71e3' },
    '--dsw-alias-settings-card-fill': { light: '#ffffff', dark: '#202023' },
    '--dsw-alias-settings-card-stroke': { light: 'rgba(0, 0, 0, 0.10)', dark: 'rgba(255, 255, 255, 0.12)' },
    '--dsw-alias-state-business-primary': { light: '#2f75c3', dark: '#2f71e3' },
    '--dsw-alias-state-business-tertiary': { light: '#eef3fd', dark: '#1f2a3d' },
    '--dsw-alias-trajectory-accent': { light: '#2f75c3', dark: '#2f71e3' },
    '--dsw-specific-bubble': { light: '#ffffff', dark: '#202023' },
    '--dsw-specific-input-major': { light: '#ffffff', dark: '#202023' },
    '--dsw-menu-surface-fill': { light: '#ffffff', dark: '#242428' },
    '--dsw-alias-menu-group-header-fill': { light: '#ffffff', dark: '#242428' },
    '--dsw-specific-menu': { light: '#ffffff', dark: '#242428' },
    '--dsw-specific-sidebar-fill': { light: '#ffffff', dark: '#070708' },
    '--dsw-specific-sidebar-nav-item-active': { light: '#e4e4e8', dark: '#2c2c32' },
    '--dsw-specific-sidebar-nav-item-active-accent': { light: '#e4e4e8', dark: '#2c2c32' },
  });

  /**
   * Lyon 的 17 张原色卡：`colors` 原样保留，一个 hex 都不改。
   * `mode` 把卡片按明暗基调分为「浅色色卡」(light) 与「深色色卡」(dark)，每张只属一类。
   * 蓝灰 9（浅，按各自配色重新命名）+ SeSoul 8（6 深 + 2 浅）；另保留 Antigravity 原版。
   */
  const PALETTE_CARDS = Object.freeze([
    // 蓝灰三色 9 → 浅色色卡（按底色 + 主色 + 辅色气质命名）
    { id: 'tri-1', group: '蓝灰三色', name: '冰蓝冷灰', nameEn: 'Glacier Grey', mode: 'light', colors: Object.freeze(['#3472A1', '#A1A8AE', '#CDDADB']) },
    { id: 'tri-2', group: '蓝灰三色', name: '暖白藏蓝', nameEn: 'Ivory Navy', mode: 'light', colors: Object.freeze(['#FAF8F0', '#09568C', '#9E9982']) },
    { id: 'tri-3', group: '蓝灰三色', name: '暖灰藏蓝', nameEn: 'Taupe Navy', mode: 'light', colors: Object.freeze(['#09568C', '#C9C2BD', '#8D9CA0']) },
    { id: 'tri-4', group: '蓝灰三色', name: '冰蓝暖灰', nameEn: 'Glacier Taupe', mode: 'light', colors: Object.freeze(['#CDDADB', '#9E9982', '#3472A1']) },
    { id: 'tri-5', group: '蓝灰三色', name: '冷瓷钢蓝', nameEn: 'Porcelain Steel', mode: 'light', colors: Object.freeze(['#EAEBEF', '#09568C', '#3472A1']) },
    { id: 'tri-6', group: '蓝灰三色', name: '米白钢蓝', nameEn: 'Ivory Steel', mode: 'light', colors: Object.freeze(['#3472A1', '#CDDADB', '#FAF8F0']) },
    { id: 'tri-7', group: '蓝灰三色', name: '暖灰钢蓝', nameEn: 'Taupe Steel', mode: 'light', colors: Object.freeze(['#C9C2BD', '#EAEBEF', '#3472A1']) },
    { id: 'tri-8', group: '蓝灰三色', name: '冰蓝藏蓝', nameEn: 'Glacier Navy', mode: 'light', colors: Object.freeze(['#CDDADB', '#3472A1', '#09568C']) },
    { id: 'tri-9', group: '蓝灰三色', name: '冷瓷藏蓝', nameEn: 'Porcelain Navy', mode: 'light', colors: Object.freeze(['#A1A8AE', '#09568C', '#EAEBEF']) },
    // SeSoul 8：深色系 6 张 + 浅色系 2 张
    { id: 'sesoul-ink', group: 'SeSoul 高级感', name: '雅墨玄黑', nameEn: 'Ink Noir', mode: 'dark', colors: Object.freeze(['#1C2228', '#947862', '#F7F2EB']) },
    { id: 'sesoul-mauve', group: 'SeSoul 高级感', name: '暗紫柔咖', nameEn: 'Plum Mocha', mode: 'dark', colors: Object.freeze(['#3A3149', '#D4AF9A', '#F2EBE6']) },
    { id: 'sesoul-cyan', group: 'SeSoul 高级感', name: '静谧青灰', nameEn: 'Serene Teal', mode: 'light', colors: Object.freeze(['#2B4248', '#A7BFBF', '#F8F5F0']) },
    { id: 'sesoul-business', group: 'SeSoul 高级感', name: '商务蓝棕', nameEn: 'Navy Tan', mode: 'dark', colors: Object.freeze(['#2C3E50', '#E6B388', '#F8F5F0']) },
    { id: 'sesoul-tea', group: 'SeSoul 高级感', name: '墨青浅金', nameEn: 'Teal Gold', mode: 'dark', colors: Object.freeze(['#1F4A48', '#C9A87C', '#F5F1EB']) },
    { id: 'sesoul-red', group: 'SeSoul 高级感', name: '复古红棕', nameEn: 'Retro Redwood', mode: 'dark', colors: Object.freeze(['#592E2E', '#C89C85', '#F7F0EB']) },
    { id: 'sesoul-grey', group: 'SeSoul 高级感', name: '极简双灰', nameEn: 'Minimal Grey', mode: 'light', colors: Object.freeze(['#353A47', '#B8C4D1', '#F6F7F9']) },
    { id: 'sesoul-night', group: 'SeSoul 高级感', name: '夜空墨蓝', nameEn: 'Midnight Navy', mode: 'dark', colors: Object.freeze(['#162A46', '#D8D0C1', '#F8F6F2']) },
  ]);

  /**
   * Per-card original-color roles. Every referenced hex comes from THAT card's own `colors`:
   * `bg` = 画布/侧栏底色原色直铺，`accent` = 品牌/按钮/链接强调原色，`secondary` = 选中色块辅色原色。
   */
  const CARD_ROLES = Object.freeze({
    'tri-1': Object.freeze({ bg: '#CDDADB', accent: '#3472A1', secondary: '#A1A8AE' }),
    'tri-2': Object.freeze({ bg: '#FAF8F0', accent: '#09568C', secondary: '#9E9982' }),
    'tri-3': Object.freeze({ bg: '#C9C2BD', accent: '#09568C', secondary: '#8D9CA0' }),
    'tri-4': Object.freeze({ bg: '#CDDADB', accent: '#3472A1', secondary: '#9E9982' }),
    'tri-5': Object.freeze({ bg: '#EAEBEF', accent: '#3472A1', secondary: '#09568C' }),
    'tri-6': Object.freeze({ bg: '#FAF8F0', accent: '#3472A1', secondary: '#CDDADB' }),
    'tri-7': Object.freeze({ bg: '#C9C2BD', accent: '#3472A1', secondary: '#EAEBEF' }),
    'tri-8': Object.freeze({ bg: '#CDDADB', accent: '#09568C', secondary: '#3472A1' }),
    'tri-9': Object.freeze({ bg: '#EAEBEF', accent: '#09568C', secondary: '#A1A8AE' }),

    'sesoul-ink': Object.freeze({ bg: '#1C2228', accent: '#947862', secondary: '#F7F2EB' }),
    'sesoul-mauve': Object.freeze({ bg: '#3A3149', accent: '#D4AF9A', secondary: '#F2EBE6' }),
    'sesoul-cyan': Object.freeze({ bg: '#F8F5F0', accent: '#2B4248', secondary: '#A7BFBF' }),
    'sesoul-business': Object.freeze({ bg: '#2C3E50', accent: '#E6B388', secondary: '#F8F5F0' }),
    'sesoul-tea': Object.freeze({ bg: '#1F4A48', accent: '#C9A87C', secondary: '#F5F1EB' }),
    'sesoul-red': Object.freeze({ bg: '#592E2E', accent: '#C89C85', secondary: '#F7F0EB' }),
    'sesoul-grey': Object.freeze({ bg: '#F6F7F9', accent: '#353A47', secondary: '#B8C4D1' }),
    'sesoul-night': Object.freeze({ bg: '#162A46', accent: '#D8D0C1', secondary: '#F8F6F2' }),
  });

  const ACCENT_SWATCHES = Object.freeze([
    { id: 'steel', light: '#3472A1', dark: '#8AB4F8', title: '钢蓝' },
    { id: 'deep', light: '#09568C', dark: '#A8C7FA', title: '深蓝' },
    { id: 'aegean', light: '#2095CD', dark: '#7FD1F5', title: '爱琴海蓝' },
    { id: 'klein', light: '#003C96', dark: '#8FB4FF', title: '克莱因蓝' },
    { id: 'maple', light: '#17393B', dark: '#A7BFBF', title: '枫绿' },
    { id: 'forest', light: '#2C5838', dark: '#9EC7A8', title: '森林绿' },
    { id: 'teal', light: '#2B4248', dark: '#7FB3B3', title: '静谧青' },
    { id: 'redwood', light: '#592E2E', dark: '#C89C85', title: '红棕' },
    { id: 'clay', light: '#C89C85', dark: '#D9B49C', title: '豆沙裸' },
    { id: 'sand', light: '#E6B388', dark: '#E6B388', title: '浅砂杏' },
    { id: 'slate', light: '#353A47', dark: '#B8C4D1', title: '高级深灰' },
    { id: 'night', light: '#162A46', dark: '#7EA0D0', title: '夜空墨蓝' },
    { id: 'champagne', light: '#D8D0C1', dark: '#D8D0C1', title: '香槟银' },
    { id: 'ink', light: '#1C2228', dark: '#8FA3B0', title: '雅墨黑' },
  ]);

  function hexRgb(hex) {
    const raw = String(hex || '').trim().replace(/^#/, '');
    const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
    if (!/^[0-9a-f]{6}$/i.test(full)) return null;
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function normalizeHex6(hex) {
    const c = hexRgb(hex);
    if (!c) return null;
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function rgbaOf(hex, alpha) {
    const c = hexRgb(hex);
    if (!c) return hex;
    return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;
  }

  /** WCAG relative luminance (used only for contrast checks, never to alter a palette hex). */
  function relLuminance(hex) {
    const c = hexRgb(hex) || [0, 0, 0];
    const lin = c.map((v) => {
      const x = v / 255;
      return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }

  function contrastRatio(a, b) {
    const la = relLuminance(a), lb = relLuminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  /** Resolve the card's canonical original-color roles (hexes lowercased; colors arrays untouched). */
  function resolveCardPalette(preset) {
    const id = Object.hasOwn(PRESETS, preset) ? preset : DEFAULT_PRESET;
    if (id === 'antigravity') {
      return { id, mode: null, bg: null, sidebar: null, accent: null, secondary: null };
    }
    const card = PALETTE_CARDS.find((c) => c.id === id);
    const roles = CARD_ROLES[id];
    const lower = (v) => normalizeHex6(v) || v;
    const bg = lower(roles.bg);
    return {
      id,
      mode: card.mode,
      bg,
      sidebar: bg,
      accent: lower(roles.accent),
      secondary: lower(roles.secondary),
    };
  }

  /**
   * Flat token map using ONLY the card's own original hexes (verbatim), pure white raised
   * surfaces in light mode (or the card bg hex in dark mode), and `rgba()` of the card's
   * own colors or neutral ink. Zero color mixing into new hex values.
   */
  function buildFlatCardTokens(palette) {
    if (!palette.bg) return {};
    const isLight = palette.mode === 'light';
    const bg = palette.bg;
    const surface = isLight ? '#ffffff' : bg;
    const ink = isLight ? '#18181b' : '#f2f2f5';
    const accent = palette.accent;
    const secondary = palette.secondary || accent;
    const sidebar = palette.sidebar || bg;
    // Selected fill uses the card's own secondary color at visible strength (pure rgba of original).
    const selAlpha = isLight ? 0.45 : 0.40;
    const onAccent = contrastRatio(accent, '#ffffff') >= contrastRatio(accent, '#111113') ? '#ffffff' : '#111113';
    return {
      '--dsw-alias-bg-base': bg,
      '--dsw-specific-sidebar-fill': sidebar,
      '--dsw-alias-bg-layer-1': surface,
      '--dsw-alias-bg-layer-2': surface,
      '--dsw-alias-bg-layer-3': rgbaOf(secondary, 0.28),
      '--dsw-alias-bg-module-platform': rgbaOf(secondary, isLight ? 0.22 : 0.30),
      '--dsw-alias-bg-overlay': surface,
      '--dsw-specific-input-major': surface,
      '--dsw-specific-bubble': surface,
      '--dsw-alias-card-fill': surface,
      '--dsw-alias-card-fill-hover': surface,
      '--dsw-alias-settings-card-fill': surface,
      '--dsw-alias-settings-card-stroke': isLight ? rgbaOf(ink, 0.10) : rgbaOf(ink, 0.14),
      '--dsw-menu-surface-fill': surface,
      '--dsw-alias-menu-group-header-fill': surface,
      '--dsw-specific-menu': surface,
      '--dsw-alias-border-l1': rgbaOf(ink, isLight ? 0.07 : 0.10),
      '--dsw-alias-border-l2': rgbaOf(ink, isLight ? 0.11 : 0.15),
      '--dsw-alias-border-l3': rgbaOf(ink, isLight ? 0.17 : 0.22),
      '--dsw-alias-brand-primary': accent,
      '--dsw-alias-state-business-primary': accent,
      '--dsw-alias-brand-primary-new-colorprimary-new-color': accent,
      '--dsw-alias-trajectory-accent': accent,
      '--dsw-alias-link': accent,
      '--dsw-alias-button-info-fill': accent,
      '--dsw-alias-label-on-color': onAccent,
      '--dsw-alias-state-business-tertiary': rgbaOf(accent, isLight ? 0.14 : 0.24),
      '--dsw-alias-appearance-selected-fill': rgbaOf(secondary, selAlpha),
      '--dsw-specific-sidebar-nav-item-active': rgbaOf(secondary, selAlpha),
      '--dsw-specific-sidebar-nav-item-active-accent': rgbaOf(secondary, Math.min(0.6, selAlpha + 0.12)),
    };
  }

  const PRESETS = Object.freeze(
    Object.fromEntries(
      [{ id: 'antigravity', name: 'Antigravity 原版', nameEn: 'Antigravity Original', group: '原版', mode: 'both', colors: Object.freeze(['#FFFFFF', '#070708', '#2F75C3']) }]
        .concat(PALETTE_CARDS.map((card) => ({
          id: card.id,
          name: card.name,
          nameEn: card.nameEn,
          group: card.group,
          mode: card.mode,
          colors: card.colors,
        })))
        .map((item) => [item.id, Object.freeze(item)]),
    ),
  );

  const DEFAULT_FULL_PREFS = Object.freeze({
    ...DEFAULT_PREFS,
    preset: DEFAULT_PRESET,
    accent: '',
    snowLevel: DEFAULT_SNOW_LEVEL,
    pairLight: 'tri-1',
    pairDark: 'sesoul-ink',
  });
  const PREF_BOOL_KEYS = Object.freeze(Object.keys(DEFAULT_PREFS));

  function normalizePreset(raw) {
    return typeof raw === 'string' && Object.hasOwn(PRESETS, raw) ? raw : DEFAULT_PRESET;
  }

  function isValidAccent(raw) {
    if (typeof raw !== 'string' || raw === '') return false;
    if (ACCENT_SWATCHES.some((s) => s.id === raw)) return true;
    return /^#[0-9a-fA-F]{6}$/.test(raw);
  }

  function normalizeAccent(raw) {
    if (!isValidAccent(raw)) return '';
    return raw.startsWith('#') ? raw.toLowerCase() : raw;
  }

  function normalizeSnowLevel(raw) {
    return SNOW_LEVELS.includes(raw) ? raw : DEFAULT_SNOW_LEVEL;
  }

  /** Pair partners must name an existing preset of the matching appearance family, else ''. */
  function normalizePairPreset(raw, mode) {
    if (typeof raw !== 'string' || raw === '' || !Object.hasOwn(PRESETS, raw)) return '';
    if (PRESETS[raw].mode !== mode) return '';
    return raw;
  }

  /** Normalize to the complete 23-field preference object. */
  function normalizePrefs(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = {};
    for (const key of PREF_BOOL_KEYS) {
      out[key] = typeof src[key] === 'boolean' ? src[key] : DEFAULT_PREFS[key];
    }
    out.preset = normalizePreset(src.preset);
    out.accent = normalizeAccent(src.accent);
    out.snowLevel = normalizeSnowLevel(src.snowLevel);
    out.pairLight = normalizePairPreset(src.pairLight, 'light');
    out.pairDark = normalizePairPreset(src.pairDark, 'dark');
    return out;
  }

  /** Raw user accent color hex (`{ light, dark }` with the SAME chosen color — never brightened/inverted). */
  function resolveAccent(accent) {
    const found = ACCENT_SWATCHES.find((s) => s.id === accent);
    if (found) return { light: found.light, dark: found.light, title: found.title };
    const hex = normalizeHex6(accent);
    if (!hex) return null;
    return { light: hex, dark: hex, title: hex.toUpperCase() };
  }

  /**
   * Effective mode this preset presents: 'light' | 'dark' | 'both'.
   * `antigravity` 原版 is a dual-mode baseline: it carries its own complete day + night
   * token pairs (THEME_TOKENS), so it belongs to neither single-appearance group and must
   * never force the user's appearance to light.
   */
  function resolvePresetMode(preset) {
    const p = resolveCardPalette(preset);
    return p.mode || 'both';
  }

  /**
   * `ctx.theme.overrideTokens` layer. Supplies `{ light, dark }` per token as required by
   * ThemeRuntime; the active mode carries the card's pure original-color mapping, and the
   * opposite mode only holds the Antigravity baseline fallback (never an inverted synthesis).
   */
  function buildThemeTokenLayer(preset, accent) {
    const normPreset = normalizePreset(preset);
    const palette = resolveCardPalette(normPreset);
    const result = {};
    if (palette.mode === null) {
      // 原版（日夜双模）：原样给出完整的 light + dark 两套 baseline token，不归入任一侧。
      for (const [key, pair] of Object.entries(THEME_TOKENS)) {
        result[key] = { light: pair.light, dark: pair.dark };
      }
    } else {
      const mode = palette.mode;
      const activeFlat = buildFlatCardTokens(palette);
      const names = new Set([...Object.keys(THEME_TOKENS), ...Object.keys(activeFlat)]);

      for (const key of names) {
        const basePair = THEME_TOKENS[key] || { light: '#ffffff', dark: '#202023' };
        const activeVal = activeFlat[key] !== undefined ? activeFlat[key] : basePair[mode];
        result[key] = mode === 'light'
          ? { light: activeVal, dark: basePair.dark }
          : { light: basePair.light, dark: activeVal };
      }
    }

    const custom = resolveAccent(accent);
    if (custom) {
      const hex = custom.light.toLowerCase();
      const pair = { light: hex, dark: hex };
      const onColor = contrastRatio(hex, '#ffffff') >= contrastRatio(hex, '#111113') ? '#ffffff' : '#111113';
      result['--dsw-alias-brand-primary'] = pair;
      result['--dsw-alias-state-business-primary'] = pair;
      result['--dsw-alias-brand-primary-new-colorprimary-new-color'] = pair;
      result['--dsw-alias-trajectory-accent'] = pair;
      result['--dsw-alias-link'] = pair;
      result['--dsw-alias-button-info-fill'] = pair;
      result['--dsw-alias-label-on-color'] = { light: onColor, dark: onColor };
      result['--dsw-alias-state-business-tertiary'] = { light: rgbaOf(hex, 0.12), dark: rgbaOf(hex, 0.22) };
      result['--dsw-alias-appearance-selected-fill'] = { light: rgbaOf(hex, 0.14), dark: rgbaOf(hex, 0.24) };
      result['--dsw-specific-sidebar-nav-item-active'] = { light: rgbaOf(hex, 0.14), dark: rgbaOf(hex, 0.24) };
    }
    return result;
  }

  return Object.freeze({
    SETTINGS_NAMESPACE,
    BOOT_PREFS_GLOBAL,
    DEFAULT_PRESET,
    DEFAULT_PREFS,
    DEFAULT_FULL_PREFS,
    PREF_BOOL_KEYS,
    SNOW_LEVELS,
    DEFAULT_SNOW_LEVEL,
    normalizeSnowLevel,
    normalizePairPreset,
    ROOT_ATTR_BY_PREF,
    THEME_TOKENS,
    PALETTE_CARDS,
    CARD_ROLES,
    ACCENT_SWATCHES,
    PRESETS,
    hexRgb,
    normalizeHex6,
    rgbaOf,
    relLuminance,
    contrastRatio,
    resolveCardPalette,
    buildFlatCardTokens,
    normalizePreset,
    normalizeAccent,
    normalizePrefs,
    resolveAccent,
    resolvePresetMode,
    buildThemeTokenLayer,
  });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = AgSoulCore;
