# Vendored files

| File         | What                 | Version | Licence                      | SHA-256                                                            |
| ------------ | -------------------- | ------- | ---------------------------- | ------------------------------------------------------------------ |
| `axe.min.js` | axe-core (Deque Labs) | 4.14.0  | MPL-2.0, see `AXE-LICENSE` | `20c09fe157a8a34a30e241aaa1fcdade657734f08ab379ecfbeb7d45cc46e878` |

Copied unmodified from the npm package `axe-core@4.14.0`. It is only ever injected into the
page under test by `check/browser.ts`; the plugin itself has no runtime npm dependencies.

| `css-baseline.json` | CSS Baseline status per compat key, derived from web-features | 3.46.0 | Apache-2.0 | rebuilt by `plugin/scripts/build-css-baseline.mjs` |
