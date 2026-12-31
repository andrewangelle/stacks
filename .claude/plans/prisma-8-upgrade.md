# Prisma 7.8 → 8

One changeset moves the whole app to Prisma 8: dependencies, schema, migrations, every
query, client code, fixtures, CI, docs and agent skills. No Prisma 7 code, alias or
schema file is left at the end. App behavior, tables and data stay the same.



## Decisions

| Decision | Choice |
| --- | --- |
| Schema | `prisma/contract.prisma` in v8 syntax replaces `prisma/schema.prisma` |
| Generated contract | `src/generated/prisma`, still gitignored and built by `db:generate` |
| Migrations | One baseline in `migrations/` replaces the 16 in `prisma/migrations/` |
| Client | `src/db/prisma.ts` exports `db` in place of `prisma` |
| Comment count | `card.activities.comments` in place of `card._count.activities` |
| Activity cursor | Stays an id; the server looks up that row's `createdAt` |

## Changes

### Dependencies and scripts

- Remove `@prisma/client` and `@prisma/adapter-pg`.
- Set `prisma` to `^8.0.1`. Add `@prisma/orm-postgres`, `@prisma/orm-framework`,
  `@prisma/orm-family-sql`, `@prisma/orm-target-postgres` and `@prisma/orm-toolchain` at
  `^8.0.1`, plus the peer dependencies `temporal-polyfill` `^1.0.8` and `@types/pg`
  `^8.20.0`.
- Set `engines.node` to `>=26.0.0`.

| Script | Prisma command |
| --- | --- |
| `db:generate` | `prisma contract emit` |
| `db:plan` (new) | `prisma migration plan` |
| `db:migrate` | `prisma db migrate` |
| `db:deploy` | `prisma db migrate --no-advance-ref` |
| `test:db:migrate` | `prisma db migrate --yes --no-advance-ref`, keeping the `E2E_DATABASE_URL` fallback |

`--no-advance-ref` stops test and deploy runs from rewriting `migrations/app/refs/db.json`.

### Schema and migrations

1. Point `prisma.config.ts` at the old schema with `prisma7Schema()` and the
   `postgres17` and `postgresDriver` capabilities, then run
   `prisma contract print --output prisma/contract.prisma`.
2. Delete `schema.prisma` and switch the config to its final form:

```ts
import 'dotenv/config';
import { defineConfig } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

export default definePrismaConfig({
  orm: defineConfig({
    contract: 'prisma/contract.prisma',
    output: 'src/generated/prisma',
    migrations: { dir: 'migrations' },
    db: { connection: process.env.DATABASE_URL },
  }),
});
```

3. Generate the baseline against a throwaway Postgres 17 container built from the 16 old
   migrations: `contract emit`, `db sign`, then `migration plan --name baseline`. Commit
   all of `migrations/`, including `refs` and `snapshots`.
4. Delete `prisma/migrations/`.

### Client: `src/db/prisma.ts`

- Build `db` with `postgres({ contract, url })`. Keep the `DATABASE_URL` check and the
  `globalThis` reuse in development.
- Replace development query logging with a `beforeEncode` middleware that logs `plan.sql`.
- Set `transactionOptions: { timeout: 5000 }` to match v7's default.
- Export `Transaction` (`Parameters<Parameters<typeof db.transaction>[0]>[0]`) and the row
  types `Activity`, `Checklist` and `ChecklistItem`
  (`Scalars<Models.public_Activity>` and so on). Components use `import type`.
- `src/db/index.ts` re-exports `db`.

### Services

All seven: `user`, `boards`, `activity`, `lists`, `checklists`, `checklistItems`, `cards`.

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

**Where a direct translation is wrong**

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

### Client code

- `boards.cache.ts` (`patchCardCommentsCount`), `cards.query.ts` (new cards start at
  `activities: { comments: 0 }`) and `lists.query.ts` (`toListCardItem`).
- Row types in `DeleteCommentPopover`, `EditCommentActions`, `EditCommentForm`,
  `EditableComment` and `checklistItems.query.ts`.

### Tests

- Convert the six files in `tests/fixtures/`:
  - `reset.ts`: one `db.transaction`, deleting in the same child-first order.
  - `seedListCard.ts`: `Checklist` and `ChecklistItem` in place of
    `ReturnType<typeof prisma…>`.
  - `setCommentsVisible.ts`: throw on `null`.
- Add e2e coverage where missing: scrolling activity past the first page, and the card
  front's comment count after adding and deleting a comment.
- Existing specs should not need edits. If one fails, fix the source.

### Build and CI

- `vite.config.ts`: replace `@prisma/client` with `@prisma/orm-postgres` in
  `optimizeDeps.exclude` and `ssr.external`, and adjust if the built server cannot load it.
- `netlify.toml`: `prisma contract emit && vite build`.
- `biome.json`: exclude `migrations`.
- `.source/workflows/ci.ts`: remove `binaries.prisma.sh` from `egress`. Both CI workflows
  already call `pnpm db:generate`.

### Docs and agent skills

- Update commands and examples in `tests/README.md`, `.cursor/e2e-testing.md` and
  `.cursor/skills/add-get-by-id-query/SKILL.md`.
- Add to `.claude/CLAUDE.md`: a missed update or delete returns `null`, and a cursor needs
  every sorted column.
- Remove the v7 skills `prisma-cli`, `prisma-client-api`, `prisma-database-setup`,
  `prisma-driver-adapter-implementation` and `prisma-upgrade-v7` from `.agents/skills`,
  `.claude/skills` and `skills-lock.json`. Then run `pnpm prisma skills sync`.

## Verification

- `pnpm test:types`, `pnpm lint:check` (never `--unsafe`) and `pnpm build` pass.
- These return nothing:
  - `git grep -nE '@prisma/(client|adapter-pg)|_count|\$transaction|relationLoadStrategy' -- src tests`
  - `git grep -nP "import \{[^}]*\bprisma\b" -- src tests`
- The client bundle contains no `pg` or `@prisma/orm-*` code.
- The built server loads `/boards` with the user row present, and again with it deleted.
  The second run is the only one that covers `upsertUser`.
- Full e2e passes on chromium and webkit. The local container needs no reset; the baseline
  skips tables that already exist.

## Release (you run the database commands)

1. Sign dev, then check `/boards`, a board, a card and a short-id URL against it:
   `pnpm prisma db sign --no-advance-ref`
2. Check the Netlify deploy preview, including Sentry query spans.
3. Create a Neon branch of production as a backup, then sign production:
   `pnpm prisma db sign --db "<production url>" --no-advance-ref`
4. Merge and deploy.

Signing adds a `prisma` schema and does not touch your tables. If it reports differences,
stop and fix the drift. To roll back, redeploy the previous build; v7 still works on the
same database.

Later schema changes: edit `contract.prisma`, then `pnpm db:generate`,
`pnpm db:plan --name <change>` and `pnpm db:migrate`.

## Tested so far

In a scratch project with this repo's schema and migrations:

- The converted `contract.prisma` produces the same storage hash as `schema.prisma`. A
  Postgres 17 database built from the 16 migrations signs and verifies against it.
- Every query form above works and typechecks in strict mode, including ownership filters
  up to four relations deep.
- The boards query is one statement and returns the same data as v7, at about the same
  speed (619 ms and 649 ms medians on 5.35 MB).

Not tested yet: the Vite and Netlify builds, Neon, Sentry query spans and the e2e suite.
