/**
 * Host half of the `dsh-antigravity-soul` bundle.
 *
 * Keeps `inject = []` so minimal or headless profiles load cleanly without
 * requiring Web GUI services. When the host webserver is present:
 * 1. Aligns the pre-paint canvas background with Antigravity's `#FAFAFA`
 *    (light) / `#131313` (dark) surface while respecting the user's persisted
 *    light, dark, or system preference set by `@deepseek-ai/dsh-client-ui-theme`.
 * 2. Serves the bundled self-hosted SIL OFL fonts (`InterVariable.woff2` and
 *    `JetBrainsMono*Variable.woff2`) at `/dsh-antigravity-soul/fonts/<file>`.
 */
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const name = 'antigravity-soul';
export const inject = [];

const PACKAGE_ROOT = dirname(fileURLToPath(import.meta.url));
const FONTS_DIR = join(PACKAGE_ROOT, 'fonts');
export const FONT_ROUTE_PREFIX = '/dsh-antigravity-soul/fonts';
export const PREFS_ROUTE_PREFIX = '/dsh-antigravity-soul/prefs';

/**
 * Durable, origin-independent preference store.
 *
 * DSH Desktop binds its Web GUI to an OS-assigned random port on every launch
 * (`port: 0`), so the browser origin changes on every restart and localStorage
 * "forgets" every theme toggle. Persisting on the host side keeps preferences
 * across restarts; the browser half uses localStorage only as a first-paint
 * cache and adopts the host state on boot.
 */
const STATE_FILE = process.env.DSH_ANTIGRAVITY_STATE_FILE
  || join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'storages', 'dsh-antigravity-soul.json');
// Flat string/boolean map so two tabs (or two writers) merge without clobbering
// unrelated keys. `null` removes a key (restores its default).
const ALLOWED_STATE_KEYS = new Set([
  'cleanBrand', 'framedCanvas', 'topTitlebarHeader', 'hideWindowsMenu',
  'compactSidebar', 'antigravityComposer', 'modelBrandIcons', 'antigravityIcons',
  'antigravityFonts', 'antigravityMarkdown', 'dotRail', 'monoSend',
  'motionEnabled', 'messageMotion', 'smoothCaret', 'starfield', 'soulHome',
  'preset', 'accent', 'settingsOpen', 'sidebarWidth', 'coreLayoutWidths',
]);

export function readState() {
  try {
    const raw = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!ALLOWED_STATE_KEYS.has(k)) continue;
      if (typeof v === 'boolean' || typeof v === 'string') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeState(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return readState();
  const next = readState();
  for (const [k, v] of Object.entries(patch)) {
    if (!ALLOWED_STATE_KEYS.has(k)) continue;
    if (v === null) delete next[k];
    else if (typeof v === 'boolean' || typeof v === 'string') next[k] = v;
  }
  try {
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    const tmp = STATE_FILE + '.tmp';
    writeFileSync(tmp, JSON.stringify(next));
    renameSync(tmp, STATE_FILE);
  } catch (err) {
    ctxWarn(`dsh-antigravity-soul: prefs write failed: ${String(err)}`);
  }
  return next;
}

let warnSink = null;
function ctxWarn(message) {
  warnSink?.(message);
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
function isLoopback(req) {
  // Electron `dsh-app://` forwarding has no TCP socket; the same-origin fence below still applies.
  if (!req?.socket) return true;
  const addr = req.socket.remoteAddress;
  return typeof addr === 'string' && LOOPBACK.has(addr);
}
/** Same-origin fence (DNS-rebinding / cross-site defense), matching the webserver's trust model. */
function isSameOrigin(req) {
  const host = String(req?.headers?.host || '');
  const origin = String(req?.headers?.origin || '');
  const referer = String(req?.headers?.referer || '');
  for (const candidate of [origin, referer]) {
    if (!candidate) continue;
    try {
      const u = new URL(candidate);
      if (u.host !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(obj));
}

function registerPrefsRoutes(ctx, scope) {
  const server = scope?.webServer;
  if (!server || typeof server.register !== 'function') return;
  const mount = () => {
    try {
      return server.register({
        kind: 'prefix',
        path: PREFS_ROUTE_PREFIX,
        auth: 'anonymous',
        handler: async (req, res) => {
          if (!isLoopback(req) || !isSameOrigin(req)) {
            return sendJson(res, 403, { ok: false, error: 'forbidden' });
          }
          let pathname = '';
          try { pathname = new URL(req.url || '/', 'http://local').pathname; } catch { pathname = ''; }
          if (pathname !== PREFS_ROUTE_PREFIX) return sendJson(res, 404, { ok: false, error: 'not found' });
          if (req.method === 'GET') return sendJson(res, 200, { ok: true, state: readState() });
          if (req.method !== 'POST') return sendJson(res, 405, { ok: false, error: 'method not allowed' });
          const ct = String(req.headers?.['content-type'] || '');
          if (!/application\/json/i.test(ct)) return sendJson(res, 415, { ok: false, error: 'content-type must be application/json' });
          let body = '';
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 32 * 1024) return sendJson(res, 413, { ok: false, error: 'payload too large' });
          }
          let parsed;
          try { parsed = JSON.parse(body); } catch { return sendJson(res, 400, { ok: false, error: 'invalid json' }); }
          const patch = parsed && parsed.patch;
          if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
            return sendJson(res, 400, { ok: false, error: 'missing patch' });
          }
          return sendJson(res, 200, { ok: true, state: writeState(patch) });
        },
      });
    } catch (err) {
      warnSink?.(`dsh-antigravity-soul: prefs route unavailable: ${String(err)}`);
      return () => {};
    }
  };
  if (typeof scope?.effect === 'function') scope.effect(mount, 'antigravity-soul: durable prefs route');
  else mount();
}

const ALLOWED_FONTS = Object.freeze({
  'InterVariable.woff2': 'font/woff2',
  'JetBrainsMonoVariable.woff2': 'font/woff2',
  'JetBrainsMonoItalicVariable.woff2': 'font/woff2',
});

const LIGHT_PREPAINT = 'body{background-color:#fafafa;--dsh-boot-bg:#fafafa}';
const DARK_PREPAINT = 'body{background-color:#131313;--dsh-boot-bg:#131313}';
const SYSTEM_PREPAINT = `${LIGHT_PREPAINT}@media(prefers-color-scheme:dark){${DARK_PREPAINT}}`;
const RUNTIME_PREPAINT =
  'html[data-ds-theme-source] body:not([data-ds-dark-theme]){background-color:#fafafa;--dsh-boot-bg:#fafafa}'
  + 'body[data-ds-dark-theme]{background-color:#131313;--dsh-boot-bg:#131313}';

/**
 * Derive a matching pre-paint stylesheet from the boot-theme style already
 * prepended by `dsh-client-ui-theme`, preventing white flashes in dark mode.
 * @param table - Host webserver index-injection list.
 * @returns CSS text safe to append after the built-in boot style.
 */
export function buildPrepaintStyle(table) {
  const bootStyle = Array.isArray(table)
    ? table.find((item) => item?.kind === 'style' && typeof item.text === 'string' && item.text.includes('--dsh-boot-bg'))
    : undefined;
  const text = bootStyle?.text ?? '';
  if (text.includes('prefers-color-scheme:dark') || text.includes('prefers-color-scheme: dark')) {
    return `${SYSTEM_PREPAINT}${RUNTIME_PREPAINT}`;
  }
  if (text.includes('color-scheme:dark') || text.includes('color-scheme: dark')) {
    return `${DARK_PREPAINT}${RUNTIME_PREPAINT}`;
  }
  if (text.includes('color-scheme:light') || text.includes('color-scheme: light')) {
    return `${LIGHT_PREPAINT}${RUNTIME_PREPAINT}`;
  }
  return `${SYSTEM_PREPAINT}${RUNTIME_PREPAINT}`;
}

/**
 * Register a strictly allow-listed anonymous static font WebResourceRoute on
 * the host webserver when available (supporting HTTP, Electron dsh-app://
 * forwarding, and in-process readResource), fully unregistered on plugin unload.
 */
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
 * Attach optional pre-paint boot CSS and self-hosted font routes when the host
 * webserver service is present.
 * @param ctx - Host Cordis plugin context.
 */
export function apply(ctx) {
  if (!ctx || typeof ctx !== 'object') return;
  warnSink = typeof ctx?.logger?.warn === 'function' ? (msg) => ctx.logger.warn(msg) : null;
  if (typeof ctx.on === 'function') {
    ctx.on('webserver/index-inject', (table) => {
      if (!Array.isArray(table)) return;
      table.push({ kind: 'style', text: buildPrepaintStyle(table) });
    });
  }
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scope) => {
      registerFontRoutes(ctx, scope);
      registerPrefsRoutes(ctx, scope);
    });
  } else if (ctx.webServer) {
    registerFontRoutes(ctx, ctx);
    registerPrefsRoutes(ctx, ctx);
  }
}
