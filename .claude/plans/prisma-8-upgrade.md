# Prisma 7.8 → 8.0.1, single refactor

Move the whole data layer to Prisma 8 in one change, with no period where both
versions run. The app's behavior, the database tables and the data do not change.

Written 2026-12-26 against `bf7847c`. Follows Prisma's
[one-pass guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql).

## Decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Schema | Keep `prisma/schema.prisma`, read through `prisma7Schema()` | It emits unmodified; no new syntax to learn in the same change |
| Emitted contract | `src/generated/prisma`, still gitignored | Same path and lifecycle as today's client, so the CI and Netlify generate steps stay. Prisma suggests committing it; that can change later |
| Migrations | New root `migrations/`, delete `prisma/migrations/` | Prisma 8 does not read the old folder; git keeps the history |
| Client export | `db` from `src/db/prisma.ts` (was `prisma`) | Matches Prisma 8 docs without moving the file |
| Comment count | `card.activities.comments` (was `card._count.activities`) | Says what it counts, and needs no remapping of the boards tree |
| Activity cursor | Keep the id cursor; look up its row on the server | No change to the server function's input or the client cache |

## What was verified

Tested in a scratch project on Postgres 16, using this repo's schema and migrations:

- `contract emit` accepts the schema; `db sign` accepts a database built by the
  existing 16 migrations.
- The full boards query runs as one statement and returned the same data as v7
  (with the count remapped). Medians on 5.35 MB: v8 619 ms, v7 649 ms.
- Prefix lookup, paging, transactions, `updatedAt`, and the `Scalars` and
  transaction types all work, and typecheck in strict mode.
- `DateTime` reads as a JavaScript `Date`; `create` and `.cursor()` accept one.
- Ownership filters two, three and four relations deep match the owner's rows and
  return nothing for another user.
- `firstOrThrow()` throws `RUNTIME.NO_ROWS` on a miss.
- An empty update (`{}`) does not throw: `updateAndCount` returns 0 and
  `updateFirst` returns the row.
- Every v8 form in the Phase 2 table.
- `combine()` gives `activities.comments` as a number.
- The baseline builds an empty database. On an unsigned one that already has the v7
  tables, it left the tables and data alone and signed it.

**Not verified:** the Vite/Nitro/Netlify build, Sentry query spans, Neon, and the
e2e suite. Phase 1 has a gate for the build because it is the largest unknown.

## Prerequisites (you)

1. **Node 24.11+.** This machine has 24.6.0. `.nvmrc` says `24`, so
   `nvm install 24` is enough.
2. **Neon on Postgres 15+.** Run `SHOW server_version;` on dev and production.
   If either is on 15, use `postgres15` instead of `postgres16` in the config.
3. **No pending schema changes.** Both databases must have all 16 migrations.
4. **A green e2e baseline** on chromium before starting.

## Phase 1: dependencies, config and build gate

**`package.json`**

- Remove `@prisma/client` and `@prisma/adapter-pg`.
- Set `prisma` to `^8.0.1` (dev).
- Add `@prisma/orm-postgres`, `@prisma/orm-framework`, `@prisma/orm-family-sql`,
  `@prisma/orm-target-postgres` and `@prisma/orm-toolchain`, all `^8.0.1`, plus
  `temporal-polyfill` `^1.0.8` and `@types/pg` `^8.20.0`. `pg` is already new enough.
  `temporal-polyfill` is a required peer dependency even though this app only uses
  `Date`.
- Set `engines.node` to `^24.11.0 || >=26.0.0`.

| Script | New command |
| --- | --- |
| `db:generate` | `prisma contract emit` |
| `db:plan` (new) | `prisma migration plan` |
| `db:migrate` | `prisma db migrate` |
| `db:deploy` | `prisma db migrate --no-advance-ref` |
| `db:studio` | unchanged |
| `test:db:setup` | same, ending in `prisma db migrate --yes --no-advance-ref` |

`--no-advance-ref` stops test and deploy runs from rewriting
`migrations/app/refs/db.json`.

**`prisma.config.ts`**

```ts
import 'dotenv/config';
import {
  defineConfig,
  postgres16,
  postgresDriver,
  prisma7Schema,
} from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

export default definePrismaConfig({
  orm: defineConfig({
    contract: prisma7Schema('prisma/schema.prisma', {
      requiredCapabilities: [...postgres16, ...postgresDriver],
    }),
    output: 'src/generated/prisma',
    migrations: { dir: 'migrations' },
    db: { connection: process.env.DATABASE_URL },
  }),
});
```

**`src/db/prisma.ts`**

- Build the client with `postgres({ contract, url })` and export `db`.
- Keep the `DATABASE_URL` check and the `globalThis` reuse in development.
- Replace development query logging with a `beforeEncode` middleware that logs `plan.sql`.
- Set `transactionOptions: { timeout: 5000 }`. v7 timed interactive transactions
  out after 5 s; v8 has no limit by default.
- Export `Transaction`, which replaces `Prisma.TransactionClient`:
  `Parameters<Parameters<typeof db.transaction>[0]>[0]`.
- Export row types so components do not import from the generated folder:
  `export type Activity = Scalars<Models.public_Activity>`, `ChecklistItem` and
  `export type Checklist = Scalars<Models.public_Checklist>` (the fixtures need it).
  Components must use `import type`, so no server code reaches the client bundle.

`src/db/index.ts` re-exports `db`.

**Other config**

- `vite.config.ts`: replace `@prisma/client` in `optimizeDeps.exclude` and
  `ssr.external`. Start with `@prisma/orm-postgres`; the gate decides the final list.
- `netlify.toml`: `prisma contract emit && vite build`.
- `biome.json`: exclude `migrations`, since `**/*.json` would lint its generated files.
- `schema.prisma`: remove the `generator` block, which v8 ignores.
- `.github/workflows/ci.yml`: no command change; the step still calls `pnpm db:generate`.

### Build gate

Prove the production build works before converting the other five services.

1. Convert `user.server.ts` and `boards.server.ts`. `/boards` needs only these two, and
   it runs the largest query.
2. Temporarily add `export const prisma = db;` to `src/db/prisma.ts`. The build pulls in
   all seven services and stops on a missing export. Unconverted calls still compile and
   only fail if they run. `pnpm test:types` will fail until Phase 2 is done.
3. Build in a scratch copy with Sentry uploads off, and start the built server against a
   throwaway Postgres container that has the schema and a `users` row.
4. Load `/boards`.
5. Delete the user row and load `/boards` again. `upsertUser` only runs when
   `isUserPersisted` throws, so this is the only run that covers it. Confirm the row is
   back.

If this fails, fix the bundling before converting anything else.

## Phase 2: services

Convert in this order: `user`, `boards`, `activity`, `lists`, `checklists`,
`checklistItems`, `cards`. The first two are already done for the gate. After the last
one, delete the temporary `prisma` alias from `src/db/prisma.ts`.

| v7 | v8 |
| --- | --- |
| `findFirst`, `findUnique` | `.where({ … }).first()` |
| `findFirstOrThrow` | `.where({ … }).firstOrThrow()` |
| `findMany({ where, orderBy, take })` | `.where({ … }).orderBy([…]).limit(n).all()` |
| `select: { id: true, cardId: true }` | `.select('id', 'cardId')` |
| `select` through a relation | `.select('id').include('list', (l) => l.select('boardId'))`, nested as needed |
| `id: { startsWith: x }` | `` .where((r) => r.id.like(`${x}%`)) `` |
| `create({ data })` | `.create(data)` |
| `createMany({ data })` | `.createAndCount(data)` |
| `update({ where, data })` | `.where({ … }).updateFirst(data)` |
| `update` with `select` | `.where({ … }).select('commentsVisible').updateFirst(data)` |
| `updateMany` | `.where({ … }).updateAndCount(data)`, which returns a number |
| `upsert({ where: { id }, create, update })` | `.upsert({ create, update })`, which matches on the primary key |
| `delete({ where })` | `.where({ … }).deleteFirst()` |
| `deleteMany()` | `.where(all()).deleteAll()`; `all` comes from `@prisma/orm-postgres/orm-client` |
| `count({ where })` | `const { total } = await ….aggregate((a) => ({ total: a.count() }))` |
| `$transaction([...])` | `db.transaction(async (tx) => …)` with a loop, through `tx.orm` |

**Ownership filters.** Put plain columns in one `.where()` and the relation in a second;
the two are combined with AND:

```ts
db.orm.public.Card
  .where({ listId })
  .where((card) => card.list.some((list) => list.board.some({ userId })));
```

`checklists` and `checklistItems` nest the same way, one and two levels deeper. The
shared filter objects (`ownershipFilter`, `listOwnership`, `checklistOwnership`) cannot
be spread into a callback, so write the filter inline. Extract a helper only where it
repeats unchanged within a file.

### Places where a direct translation is wrong

1. **A miss no longer throws.** v7 `update` and `delete` throw when no row matches.
   v8 `updateFirst` and `deleteFirst` return `null`. The optimistic mutations roll
   back in `onError`, so a silent `null` would leave the wrong state on screen.
   Throw on `null` in `updateBoardQuery`, `updateChecklistQuery`,
   `deleteActivityQuery` and `setCommentsVisibleQuery`, and in the
   `setCommentsVisible` test fixture. The other deletes already check for the row first.
2. **`getActivitiesQuery` cursor.** v8 needs a value for every sorted column, so an
   id alone throws `ORM.CURSOR_VALUE_MISSING`. Read `id` and `createdAt` for
   `data.cursor`, scoped to the same card and user, and pass both to `.cursor()`.
   Drop `skip: 1`. If that row is gone, return an empty last page.
3. **`updateListQuery`.** `updated.count === 0` becomes `updated === 0`.
4. **`updateActivityQuery`.** It returns `{ count }` today. Keep that shape by
   wrapping the number.
5. **`undefined` in filters is an error.** v7 ignored it. The current filters look
   safe because Zod requires their fields; recheck each one while converting.
   `undefined` in create and update data is still ignored.
6. **`getBoardsQuery`.** Drop `relationLoadStrategy`. Count comments with
   `.include('activities', (a) => a.combine({ comments: a.where({ type: 'comment' }).count() }))`.

## Phase 3: client code and test fixtures

- `boards.cache.ts` (`patchCardCommentsCount`), `cards.query.ts` (new card starts at
  `activities: { comments: 0 }`) and `lists.query.ts` (`toListCardItem`).
- Row type imports in `DeleteCommentPopover`, `EditCommentActions`,
  `EditCommentForm`, `EditableComment` and `checklistItems.query.ts`.
- Six files in `tests/fixtures/`, using the Phase 2 table. Three need more than that:
  - `reset.ts`: one `db.transaction`, deleting table by table in the same child-first
    order.
  - `seedListCard.ts`: use the `Checklist` and `ChecklistItem` row types in place of
    `ReturnType<typeof prisma…>`.
  - `setCommentsVisible.ts`: throw on `null` (Phase 2, item 1).

Test specs should not need edits. If one fails, fix the source, not the test.

## Phase 4: migration handoff (you run these)

Do this before the e2e run, because `test:db:setup` needs the baseline. Use the
**dev** Neon database first:

```sh
pnpm db:generate
pnpm prisma db sign                 # adds a `prisma` schema; your tables are untouched
pnpm db:plan --name baseline        # writes migrations/app/<timestamp>_baseline
pnpm db:migrate                     # expect "(no operations)"
git rm -r prisma/migrations
```

If `db sign` reports differences, the database has drifted from the schema. Stop and
resolve that; do not force it. Commit all of `migrations/`, including `refs` and
`snapshots`.

The local e2e container needs no reset. `test:db:setup` applies the baseline to it, which
skips the tables that already exist.

From then on, a schema change is: edit `schema.prisma`, `pnpm db:generate`,
`pnpm db:plan --name <change>`, `pnpm db:migrate`.

## Phase 5: verification

Static checks can run together:

- `pnpm test:types` and `pnpm lint:check`. Never use `--unsafe`.
- `git grep -nE '@prisma/(client|adapter-pg)|_count|\$transaction|relationLoadStrategy' -- src tests`
  returns nothing.
- `git grep -nP "import \{[^}]*\bprisma\b" -- src tests` and
  `git grep -nE "export (const|\{) *prisma" -- src` return nothing. Use `-P` for the
  first: `\b` does not work with `-E` in this git.
- The client bundle contains no `pg` or `@prisma/orm-*` code.

Then:

1. Full e2e on chromium. Do not run it alongside another dev server or suite; it
   uses one worker, one database and port 3100. Then webkit, since CI can target it.
2. Add e2e coverage if missing: scrolling activity past the first page (cursor), and
   the card front's comment count after adding and deleting a comment.
3. Load `/boards`, a board, a card and a short-id URL in a browser against dev Neon.
4. Compare the boards query time on dev Neon with the current ~184 ms baseline.
5. Netlify deploy preview: load a page that queries the database, and check whether
   Sentry still records query spans. v7 was traced through `pg`, so it may carry over.

## Phase 6: release

1. Back up production, or create a Neon branch of it.
2. Before the deploy, sign production once:
   `pnpm prisma db sign --db "<production url>" --no-advance-ref`.
   The running v7 app is unaffected.
3. Merge and deploy, then check boards, a card move and a new comment.

**Rollback:** redeploy the previous build. No table changes, so v7 keeps working on
the same database. Avoid schema changes until v8 has settled in production.

## Docs to update

- `tests/README.md`, `.cursor/e2e-testing.md`: migration and generate commands.
- `.cursor/skills/add-get-by-id-query/SKILL.md`: the `findFirst` example.
- `.claude/CLAUDE.md`: a short note on misses returning `null` and the cursor rule.

## Out of scope

- Converting `schema.prisma` to v8's `contract.prisma` syntax.
- Batching the position-renumber loops.
- Replacing the installed Prisma 7 agent skills (`pnpm prisma skills sync`). Worth
  doing right after, since `prisma-client-api` and `prisma-cli` teach the old API.

## Size

About 35 files: 7 services, 6 fixtures, 8 client files, 2 in `src/db`, and the rest
config and docs. Roughly 100 query calls change.
