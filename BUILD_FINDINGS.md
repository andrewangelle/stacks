# Build output findings

Based on the `vite build` output from 2026-12-22 (Vite 8.1.4, Sentry 11.27.0).

Suggested changes were tried in a scratch copy with Sentry uploads turned off. No
app code in this repo was changed. "Tested" below means the build passed and `tsc`
was clean. Nothing was tested in a browser, deployed, or run against the e2e suite.

## Summary

| # | Item | Effort | Payoff |
| --- | --- | --- | --- |
| 1 | Routes are not code-split because of method shorthand | Small | Sign-in JS drops from 556 to 355 kB gzip |
| 2 | Clerk middleware blocks auto-instrumentation | 2 lines | Clears the warning, instruments request middleware |
| 3 | `tunnelRoute` is deprecated | A few lines | Clears the warning |
| 4 | `pg` is external | 1 line | Clears the warning, needed for query spans |
| 5 | `@sentry/server-runtime-injection` does not resolve at runtime | 1 dependency | Clears a runtime warning, likely needed for query spans |
| 6 | Lazy-load the rich text editor | Medium | Up to ~336 kB minified off card routes |
| 7 | Defer Sentry Replay | Small | ~41 kB gzip off every page |

Start with 1. Items 2-5 fit in one small Sentry change.

## Warnings that are easy to fix

### `Could not auto-instrument requestMiddleware`

`src/start.ts`. Sentry only wraps the array when every element is a plain
identifier, and `clerkMiddleware()` is a call. That one call makes it skip the
whole array. Tested; the warning goes away.

```ts
const clerkRequestMiddleware = clerkMiddleware();

export const startInstance = createStart(() => ({
  requestMiddleware: [
    sentryGlobalRequestMiddleware,
    clerkRequestMiddleware,
    csrfMiddleware,
  ],
  functionMiddleware: [sentryGlobalFunctionMiddleware],
}));
```

### `tunnelRoute` is deprecated

Tested; the warning goes away.

- `vite.config.ts`: remove `tunnelRoute` and the now-unused `sentryDsn`.
- `src/sentry.config.ts`: add `tunnel: true` to `Sentry.init`.
- `instrument.server.mjs`: add
  `integrations: [Sentry.serveTunnelIntegration()]` to `Sentry.init`.

`allowedDsns` is not needed: the server's own DSN is always allowed, and client
and server use the same one. After deploying, confirm that browser events still
reach Sentry through the same-origin path.

### `pg` is marked as external

`vite.config.ts`: change `ssr.external` to `['@prisma/client']`.

The comment there says `pg` is external because Vite chokes on the optional
`pg-native` import. The `pg-native` alias in the same file appears to cover that
already. Tested: the build passes, `pg` is bundled, and the built server loads and
answers a request to `/`. That request does not reach the database, so check a page
that runs a query before shipping.

Leave the `optimizeDeps.exclude` entry for `pg` alone. It solves a separate
dev-server problem.

### Not in the build log: a missing Sentry package at runtime

Loading the built server prints:

> Channel-based integrations will not record spans: your deployment is missing a
> file from `@sentry/server-runtime-injection`

The server bundle imports that package by name, but it is only a transitive
dependency, and pnpm does not expose it at the top level. Making it resolvable
cleared the message in the scratch copy. The equivalent here is:

```sh
pnpm add @sentry/server-runtime-injection@11.27.0
```

Keep its version in step with `@sentry/tanstackstart-react`. This was seen locally,
so look for the same message in the Netlify function logs first. Fixing the `pg`
warning alone may not produce query spans while this is unresolved.

## Warnings to ignore

- **`SOURCEMAP_BROKEN`**: comes from `@vitejs/plugin-rsc` internals, not this repo,
  so the fix belongs upstream. `build.rolldownOptions.checks.sourcemapBroken: false`
  should hide it, but would also hide real cases.
- **`PLUGIN_TIMINGS`**: informational. The scratch builds without Sentry uploads were
  much faster (client 1.9 s, not 9.5 s), so uploading is probably a large share of
  the build time.
- **SQLite `ExperimentalWarning`**: a Node notice, not something in this build config.
- **Sentry telemetry notice**: set `telemetry: false` in `sentryTanstackStart` to opt
  out.
- **Chunks larger than 500 kB**: a real signal, covered below. Don't just raise the
  limit.

## Optimizations to explore

### 1. Get route code splitting working

Every page currently downloads one 1,786 kB chunk, sign-in included.

TanStack Start splits routes automatically by default, but its compiler only matches
object *properties*. The routes use method shorthand, so it skips them without a
message:

```ts
component() { ... }                      // not split
component: function BoardsRoute() { ... } // split
```

Changing `component` and `pendingComponent` this way in the non-root routes gave
these totals (entry plus the route's static imports):

| Route | Before (gzip) | After (gzip) |
| --- | --- | --- |
| `/auth/sign-in` | 556 kB | 355 kB |
| `/boards` | 556 kB | 367 kB |
| `/board/$id` | 556 kB | 419 kB |
| `/board/$id/card/$cardId` | 556 kB | 550 kB |
| `/card/$cardId` | 556 kB | 567 kB |

Card routes stay flat until the editor is split out (next item). Run the e2e suite
on this one: it changes when route code loads, which can affect hydration timing and
Suspense fallbacks.

### 2. Lazy-load the rich text editor

Lexical is about 336 kB minified, the largest dependency in the client bundle.
`RichTextEditor` is imported statically in three places, but only appears once
someone starts editing:

- `src/components/Activity/AddComment.tsx`
- `src/components/Activity/EditCommentForm.tsx`
- `src/components/Cards/CardDescription/CardDescription.tsx`

`React.lazy` would keep it out of the initial card load. Not tested. Two things to
watch:

- `CardDescription.tsx` and `RichTextContent.tsx` import helpers from
  `RichText.utils.ts`, which imports from Lexical itself. The Lexical-free helpers may
  need their own file for the full saving.
- Give the editor its own `Suspense` boundary. A wider one that re-suspends would wipe
  the state of the subtree around it.

### 3. Defer Sentry Replay

Replay is about 128 kB minified and loads on every page. Removing it from the split
build cut every route by about 41 kB gzip. To keep the feature, load it after
hydration with a dynamic import and `Sentry.addIntegration`. The tradeoff is that
replays miss anything before it loads, including early errors.

### 4. Smaller items

- **Board loaders run in sequence.** Not a build issue, but seen while checking the
  routes: `board.$id.tsx` awaits the color, nav, page, and header calls one after
  another, although none uses another's result. `Promise.all` would remove that
  waterfall. `card.$cardId.tsx` can do the same after its card lookup.
- **Devtools fonts in the output.** `Inter-latin` and `BricolageGrotesque` (155 kB)
  come from `@tanstack/devtools`. No client JS or CSS references them, so users don't
  download them. This is only clutter in the deploy.
- **Possibly unused dependencies.** `@neondatabase/neon-js`,
  `@neondatabase/serverless`, `@netlify/functions`, and `@types/node-uuid` have no
  imports in `src`, `tests`, or `scripts`. Removing them would trim installs, not the
  bundle.
- **Stale `public/build`.** Leftover output from an older build setup. It is
  gitignored, but local builds copy it into `dist/client`.

## What is in the client bundle

Approximate minified size by package, from the scratch build's sourcemap:

| Package | kB |
| --- | --- |
| Lexical (all packages) | 336 |
| Sentry (all packages) | 295 |
| App code | 181 |
| react-dom | 179 |
| dnd-kit (all packages) | 106 |
| Clerk (all packages) | 102 |
| Radix (all packages) | 68 |
| @tanstack/query-core | 68 |
| @tanstack/router-core | 59 |
| styled-components | 51 |
| @tanstack/virtual-core | 39 |
| downshift | 36 |
| date-fns | 24 |
