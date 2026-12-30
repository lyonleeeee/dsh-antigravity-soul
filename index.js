/**
 * Host half of `dsh-antigravity-soul`.
 *
 * - Exports a `Config` schema with `.volatile()` fields so DSH's official settings
 *   service persists and live-syncs preferences through `ctx.configForms` (the same
 *   mechanism as `@deepseek-ai/dsh-client-ui-theme`), with zero custom HTTP routes.
 * - Calls `settings.configure({ auto: false })` so the Plugins detail page renders our
 *   custom `plugins.bundle.config` UI instead of an auto-generated form.
 * - Injects pre-paint palette CSS, a boot preference global, and root `data-ag-*`
 *   attributes via `webserver/index-inject` so first paint already matches the saved
 *   palette (no random-port localStorage miss, no theme flash).
 * - Serves bundled SIL OFL fonts at `/dsh-antigravity-soul/fonts/<file>`.
 */
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import z from '@deepseek-ai/schemastery';
import AgSoulCore from './theme-core.cjs';

const {
  SETTINGS_NAMESPACE,
  DEFAULT_PREFS,
  DEFAULT_FULL_PREFS,
  PREF_BOOL_KEYS,
  ROOT_ATTR_BY_PREF,
  PRESETS,
  DEFAULT_PRESET,
  normalizePrefs,
  buildThemeTokenLayer,
} = AgSoulCore;

export const name = 'antigravity-soul';
export const inject = [];

const PACKAGE_ROOT = dirname(fileURLToPath(import.meta.url));
const PKG = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
const FONTS_DIR = join(PACKAGE_ROOT, 'fonts');
export const FONT_ROUTE_PREFIX = '/dsh-antigravity-soul/fonts';
export { SETTINGS_NAMESPACE };
export const BOOT_PREFS_GLOBAL = '__AG_SOUL_BOOT_PREFS__';
export const BOOT_META_GLOBAL = '__AG_SOUL_BOOT_META__';
/** Static facts for the in-app self-check panel (version + declared DSH range). */
export const SOUL_META = Object.freeze({
  version: PKG.version || '',
  enginesDsh: (PKG.engines && PKG.engines.dsh) || '',
});

const BOOL_SCHEMA_DICT = {};
for (const key of PREF_BOOL_KEYS) {
  BOOL_SCHEMA_DICT[key] = z.boolean().default(DEFAULT_PREFS[key]).volatile();
}

/** Live-editable schema for all 19 durable theme preferences. */
export const Config = z.object({
  ...BOOL_SCHEMA_DICT,
  // String (not a strict enum) so a preset id retired in a future release never breaks config
  // validation on existing profiles; readHostPrefs()/client normalize unknown ids to DEFAULT_PRESET.
  preset: z.string().default(DEFAULT_PRESET).volatile(),
  accent: z.string().default('').volatile(),
  snowLevel: z.string().default(DEFAULT_FULL_PREFS.snowLevel).volatile(),
  pairLight: z.string().default(DEFAULT_FULL_PREFS.pairLight).volatile(),
  pairDark: z.string().default(DEFAULT_FULL_PREFS.pairDark).volatile(),
});

function resolveLegacyStateFile() {
  return process.env.DSH_ANTIGRAVITY_STATE_FILE
    || join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'storages', 'dsh-antigravity-soul.json');
}

/** Read a host config value whether delivered as a `Volatile` reference or plain value. */
function readConfigField(config, key) {
  const entry = config && typeof config === 'object' ? config[key] : undefined;
  if (entry && typeof entry.get === 'function') return entry.get();
  return entry;
}

export function readHostPrefs(config) {
  const raw = {};
  for (const key of Object.keys(DEFAULT_FULL_PREFS)) raw[key] = readConfigField(config, key);
  return normalizePrefs(raw);
}

/** Read legacy v0.2 JSON state (booleans/strings only, never throws). Exported for tests & migration. */
export function readLegacyState(file = resolveLegacyStateFile()) {
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'boolean' || typeof v === 'string') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * One-time, non-destructive migration from the retired `storages/*.json` file into the
 * official `cordis.patch.yml` settings namespace. Never deletes the legacy JSON, never
 * overwrites fields the user already configured in the new system, and writes a sidecar
 * `.migrated-v3` marker only after `settings.mutate` succeeds (so failures retry cleanly).
 */
export async function migrateLegacyState(settingsService, legacyFile = resolveLegacyStateFile()) {
  if (!settingsService || typeof settingsService.mutate !== 'function' || typeof settingsService.describe !== 'function') {
    return { migrated: false, reason: 'settings-unavailable' };
  }
  const markerFile = legacyFile + '.migrated-v3';
  if (existsSync(markerFile)) return { migrated: false, reason: 'already-migrated' };
  if (!existsSync(legacyFile)) return { migrated: false, reason: 'no-legacy-file' };

  const legacy = normalizePrefs(readLegacyState(legacyFile));
  const rawLegacy = readLegacyState(legacyFile);
  const allowed = new Set([...PREF_BOOL_KEYS, 'preset', 'accent', 'snowLevel', 'pairLight', 'pairDark']);
  const descriptors = settingsService.describe() || [];
  const descriptor = descriptors.find((row) => row && row.ns === SETTINGS_NAMESPACE);
  if (!descriptor) return { migrated: false, reason: 'namespace-not-served' };
  const user = descriptor.user && typeof descriptor.user === 'object' ? descriptor.user : {};

  const ops = [];
  for (const key of allowed) {
    if (!Object.hasOwn(rawLegacy, key)) continue; // only carry values the user actually changed
    if (Object.hasOwn(user, key)) continue;       // never clobber explicit new-system settings
    ops.push({ op: 'set', path: [key], value: legacy[key] });
  }

  if (ops.length > 0) {
    await settingsService.mutate(SETTINGS_NAMESPACE, ops, descriptor.revision);
  }
  mkdirSync(dirname(markerFile), { recursive: true });
  const tmp = markerFile + '.tmp';
  writeFileSync(tmp, JSON.stringify({ migratedAt: new Date().toISOString(), count: ops.length }));
  renameSync(tmp, markerFile);
  return { migrated: true, count: ops.length };
}

/** Detect the user's light/dark/system preference from ui-theme's prepended boot style row. */
function detectThemeMode(table) {
  const bootStyle = Array.isArray(table)
    ? table.find((item) => item?.kind === 'style' && typeof item.text === 'string' && item.text.includes('--dsh-boot-bg'))
    : undefined;
  const text = bootStyle?.text ?? '';
  if (text.includes('prefers-color-scheme:dark') || text.includes('prefers-color-scheme: dark')) return 'system';
  if (text.includes('color-scheme:dark') || text.includes('color-scheme: dark')) return 'dark';
  if (text.includes('color-scheme:light') || text.includes('color-scheme: light')) return 'light';
  return 'system';
}

/**
 * Pre-paint palette stylesheet. Scoped to `:root[data-ag-theme='1']` so the client's
 * `clearRootAttributes()` on unload reverts every rule cleanly without waiting for an
 * HTML re-render. Inline `body` token variables written later by `ThemePresenter` sit
 * above these rules in specificity, so runtime `overrideTokens` composes identically.
 */
export function buildPrepaintStyle(table, prefs = DEFAULT_FULL_PREFS) {
  const clean = normalizePrefs(prefs);
  const tokens = buildThemeTokenLayer(clean.preset, clean.accent);
  const mode = detectThemeMode(table);
  const lBg = tokens['--dsw-alias-bg-base'].light;
  const dBg = tokens['--dsw-alias-bg-base'].dark;

  const serializeVars = (side) => Object.entries(tokens)
    .map(([k, pair]) => `${k}:${side === 'light' ? pair.light : pair.dark}`)
    .join(';');

  let canvasCss;
  if (mode === 'light') {
    canvasCss = `:root[data-ag-theme='1'] body{background-color:${lBg};--dsh-boot-bg:${lBg}}`;
  } else if (mode === 'dark') {
    canvasCss = `:root[data-ag-theme='1'] body{background-color:${dBg};--dsh-boot-bg:${dBg}}`;
  } else {
    canvasCss = `:root[data-ag-theme='1'] body{background-color:${lBg};--dsh-boot-bg:${lBg}}`
      + `@media(prefers-color-scheme:dark){:root[data-ag-theme='1'] body{background-color:${dBg};--dsh-boot-bg:${dBg}}}`;
  }

  return canvasCss
    + `:root[data-ag-theme='1'] body:not([data-ds-dark-theme]){${serializeVars('light')};background-color:${lBg}}`
    + `:root[data-ag-theme='1'] body[data-ds-dark-theme]{${serializeVars('dark')};background-color:${dBg}}`;
}

/** Synchronous body script applying root feature flags before first paint. */
export function buildBootBodyScript() {
  const attrMap = JSON.stringify(ROOT_ATTR_BY_PREF);
  return `(()=>{const r=document.documentElement;r.setAttribute('data-ag-theme','1');const m=${attrMap},p=globalThis.${BOOT_PREFS_GLOBAL}||{};for(const[k,a]of Object.entries(m))r.setAttribute(a,p[k]?'1':'0');})()`;
}

/** Structured `webserver/index-inject` rows for zero-flash startup. */
export function buildSoulBootInjections(prefs, table) {
  const clean = normalizePrefs(prefs);
  return [
    { kind: 'style', text: buildPrepaintStyle(table, clean) },
    { kind: 'global', name: BOOT_PREFS_GLOBAL, value: clean },
    { kind: 'global', name: BOOT_META_GLOBAL, value: SOUL_META },
    { kind: 'script', placement: 'body', text: buildBootBodyScript() },
  ];
}

const ALLOWED_FONTS = Object.freeze({
  'InterVariable.woff2': 'font/woff2',
  'JetBrainsMonoVariable.woff2': 'font/woff2',
  'JetBrainsMonoItalicVariable.woff2': 'font/woff2',
});

function registerFontRoutes(ctx, scope) {
  const server = scope?.webServer;
  if (!server || typeof server.register !== 'function') return;

  const cache = new Map();
  const handleResource = async (request) => {
    const method = (request?.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
    }
    let pathname = '';
    try {
      pathname = new URL(request?.url ?? '/', 'http://local').pathname;
    } catch {
      return new Response(null, { status: 400 });
    }
    const sub = pathname.startsWith(FONT_ROUTE_PREFIX)
      ? pathname.slice(FONT_ROUTE_PREFIX.length)
      : '';
    const filename = sub.startsWith('/') ? sub.slice(1) : '';
    const contentType = filename && !filename.includes('/') && Object.hasOwn(ALLOWED_FONTS, filename)
      ? ALLOWED_FONTS[filename]
      : undefined;
    if (!contentType) {
      return new Response(null, { status: 404 });
    }
    let buf = cache.get(filename);
    if (!buf) {
      try {
        buf = readFileSync(join(FONTS_DIR, filename));
        cache.set(filename, buf);
      } catch (err) {
        ctx?.logger?.warn?.(`dsh-antigravity-soul: font "${filename}" unreadable: ${String(err)}`);
        return new Response(null, { status: 404 });
      }
    }
    return new Response(method === 'HEAD' ? null : buf, {
      status: 200,
      headers: {
        'content-type': contentType,
        'content-length': String(buf.byteLength),
        'cache-control': 'public, max-age=86400',
        'x-content-type-options': 'nosniff',
      },
    });
  };

  const mount = () => {
    try {
      const dispose = server.register({
        kind: 'prefix',
        path: FONT_ROUTE_PREFIX,
        auth: 'anonymous',
        resource: handleResource,
      });
      return () => {
        cache.clear();
        if (typeof dispose === 'function') dispose();
      };
    } catch (err) {
      ctx?.logger?.warn?.(`dsh-antigravity-soul: font route unavailable: ${String(err)}`);
      return () => { cache.clear(); };
    }
  };

  if (typeof scope?.effect === 'function') {
    scope.effect(mount, 'antigravity-soul: static fonts route');
  } else {
    mount();
  }
}

/**
 * @param ctx - Host Cordis plugin context.
 * @param config - Live validated `Config` (volatile fields are `Volatile` references).
 */
export function apply(ctx, config) {
  if (!ctx || typeof ctx !== 'object') return;
  const logWarn = (msg) => ctx?.logger?.warn?.(`dsh-antigravity-soul: ${msg}`);

  if (typeof ctx.on === 'function') {
    ctx.on('webserver/index-inject', (table) => {
      if (!Array.isArray(table)) return;
      table.push(...buildSoulBootInjections(readHostPrefs(config), table));
    });
  }

  if (typeof ctx.inject === 'function') {
    ctx.inject(['settings'], (child) => {
      const effectFn = typeof child?.effect === 'function' ? child.effect.bind(child) : (fn) => fn();
      effectFn(() => {
        try {
          if (typeof child?.settings?.configure === 'function') {
            const dispose = child.settings.configure({ auto: false }, ctx.fiber);
            return typeof dispose === 'function' ? dispose : undefined;
          }
        } catch (err) {
          logWarn(`settings.configure unavailable: ${String(err)}`);
        }
        return undefined;
      }, 'antigravity-soul: settings presentation policy');

      // `settings.describe()` only lists ACTIVE fibers; during `apply` our fiber is still
      // activating, so defer until `ready` with timer fallbacks (cleaned up on dispose).
      const timers = new Set();
      const attempt = async () => {
        try {
          const res = await migrateLegacyState(child?.settings);
          if (!res.migrated && res.reason === 'namespace-not-served' && (attempt.retries ?? 0) < 10) {
            attempt.retries = (attempt.retries ?? 0) + 1;
            const t = setTimeout(() => { timers.delete(t); void attempt(); }, 500);
            timers.add(t);
          }
        } catch (err) {
          logWarn(`legacy prefs migration failed: ${String(err)}`);
        }
      };
      const schedule = (ms) => {
        const t = setTimeout(() => { timers.delete(t); void attempt(); }, ms);
        timers.add(t);
      };
      effectFn(() => {
        if (typeof child?.on === 'function') child.on('ready', () => { void attempt(); });
        schedule(600);
        schedule(1800);
        return () => { for (const t of timers) clearTimeout(t); timers.clear(); };
      }, 'antigravity-soul: legacy prefs migration');
    });

    ctx.inject(['webServer'], (scope) => {
      registerFontRoutes(ctx, scope);
    });
  } else {
    if (ctx.settings) {
      void migrateLegacyState(ctx.settings).catch((err) => logWarn(`legacy prefs migration failed: ${String(err)}`));
    }
    if (ctx.webServer) registerFontRoutes(ctx, ctx);
  }
}
