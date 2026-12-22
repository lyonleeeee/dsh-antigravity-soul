// Entry alias so host-side reload tooling (which probes <pkg>/lib/index.js by convention)
// can re-import this package after edits. The real entry is ../index.js (package.json "exports").
export * from '../index.js';
