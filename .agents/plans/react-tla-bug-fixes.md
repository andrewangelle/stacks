# Fix the five bugs found with react-tla

Five bugs that appear when two operations overlap, or when card or form state outlives
what it was for. Each phase ships on its own, in this order: small, easily triggered
fixes first, the data-layer change last.

| Phase | Bug | Size |
| --- | --- | --- |
| 1 | A draft follows the user to another card and is saved there | One file |
| 2 | Two quick checklist adds show one item three times and hide the other | One file |
| 3 | Creating cards quickly loses activity entries | Four files |
| 4 | The move forms show a stale or impossible position | Four files |
| 5 | Undoing a failed write also undoes other writes | Data layer, 20 call sites |

## Evidence

`tests/react-tla/` runs as part of `pnpm test`:

- `findings.test.ts` drives each bug through the real UI, holding server replies to force the
  order. Its ten tests describe the correct behavior and are marked `test.fail`, so the suite
  stays green now and goes red when a bug is fixed. **Each phase removes the markers it
  satisfies.** The tests have only been seen failing, for the reason each one states.
- `models.test.ts` checks the TLA+ model of each design: it holds with the fix and breaks
  without it, for the small sizes listed there.

```sh
pnpm test tests/react-tla/
```

They need the `@0no-co/react-tla` dev dependency, still an uncommitted change in
`package.json`.

## Decisions

| Decision | Choice |
| --- | --- |
| Unsaved draft when following a card link | Discarded, as closing the card does today |
| Card position in the move forms | The index in the cached list, not the `position` column |
| Activity entry for a new card | Logged from the create mutation, still on the client |
| Failed write | Drop that write and reapply the others over the last confirmed tree |
| Failed activity edit or delete | Undo that entry only |

## Phase 1: Card state follows the card

**Cause.** `/board/$id/card/$cardId` keeps the same component when only `cardId` changes,
and nothing in `Card.tsx` is keyed. The description and comment drafts both leak.

**Change**, in `src/components/Cards/Card.tsx`:

- Add `key={cardId}` to `CardHeader` and to `CardModalBody`.
- Do not key `Card` itself. That would remount the dialog, replay its opening animation and
  reset the column width, which `Card` holds.

**Tests:** the two under "drafts across a card link".

**Check by eye:** following a card link must not flash the modal or lose keyboard focus.

## Phase 2: One temporary id per checklist item

**Cause.** Every unsaved item has the id `'placeholder'`, so the first reply replaces all of
them and React gets duplicate keys.

**Change**, in `useCreateChecklistItem` (`src/services/checklistItems/checklistItems.query.ts`):

- Create the id in `onMutate` from a module counter (`placeholder-1`, `placeholder-2`) and
  return it with the snapshot. Avoid `crypto.randomUUID()`: it is missing on plain-HTTP
  origins, such as a phone on the LAN dev server.
- In `onSuccess(result, variables, context)`, replace only `context.placeholderId`.

**Test:** "lists both checklist items…".

## Phase 3: Log every created card

**Cause.** `AddNewCard`, `AddNewCardAtPosition` and `ConvertChecklistItemToCardButton` log
from an effect on the hook's `isSuccess`. A mutation hook reports only its latest call, so an
earlier create is never logged. The test confirms this for `AddNewCard`; the other two use
the same pattern.

**Change:**

- `useCreateCard({ onCreated })` in `src/services/cards/cards.query.ts` calls
  `onCreated(newCard)` at the end of its existing `onSuccess`, which runs for every call.
- The three components pass `onCreated` and drop the effect, plus `reset`, `isSuccess` and
  `data`. `AddNewCardAtPosition` keeps `isPending`.
- `ConvertChecklistItemToCardButton` also deletes the checklist item in `onCreated`, after
  logging. Read the label and card id before calling `createCard`.

**Test:** "logs both cards…". The existing convert test covers the third component.

## Phase 4: Derive the position in the move forms

**Cause.** Two separate faults:

1. The forms read `position`, which drifts from the real order. Dragging a card does not
   update it in the cache. Deleting a card or list leaves a gap on the server too, so
   renumbering the cache alone would not survive a reload. With the second of three cards
   deleted, the form opens at 3 when 2 positions exist.
2. An effect sets `selectedPosition` only while it is `-1`, so it never follows a change of
   list or board. The list form has this fault too.

**Change:**

- `useMoveCardSelectOptions`: find the card's index in `currentList.cards`. Store only the
  user's choice (`number | null`) and derive the rest, which removes the position effect:

  ```ts
  const selectedPosition =
    chosenPosition ?? (isSameList ? currentIndex + 1 : 1);
  ```

  Wrap `setSelectedList` and `setSelectedBoardId` so each also clears the choice. Return
  `currentIndex` and `isSameList`.
- `useMoveListSelectOptions`: the same, using the list's index on its board and clearing on
  a board change. Return that index as `currentPosition`.
- `PositionSelect`: take `currentPosition` and `isSameList` as props, as
  `MoveListPositionSelect` does. It now looks the card up from the route, so by reading the
  code it cannot mark the current position in the board's edit popover.
- `MoveCardForm`: pass the new props. `MoveListMenu` should need no change.

**Tests:** the four under "move form position".

## Phase 5: Undo one write, not the whole tree

**Cause.** Each optimistic write snapshots the whole `['boards']` tree and restores it on
failure. That erases writes made since, and can bring back an earlier write that failed.
Nothing corrects it for up to an hour (`staleTime`). It can also reach the database: the
description form sends the cached title along, overwriting a rename that had been saved.

### 5a. Send only what changed

Worth shipping first; it stops the database damage without the larger change.

- `CardDescription`: drop `cardTitle`. `CardEditableTitle`: drop `cardDescription`.
- `ChecklistItem` and `CardTitleDetailsChecklist`: drop `label`.
  `EditableChecklistLabel`: drop `isCompleted`.

The schemas already make these optional and the server skips missing fields. Board title and
color are both required by `UpdateBoardSchema`. Make them optional, have `useUpdateBoard` fall
back to the current title as it already does for color, then send only the title from
`BoardHeader` and only the color from `ChangeBoardBackground`.

### 5b. Replace snapshots with replayable patches

In `src/services/boards/boards.cache.ts`, keep the last confirmed tree and the pending
writes. What the user sees is always the pending writes applied over the confirmed tree.
`['boards']` stays the only cache components read.

```ts
type BoardsPatch = (boards: BoardsPayload) => BoardsPayload;

let confirmed: BoardsPayload | undefined;
let pending: BoardsPatch[] = [];
let fetchesLanded = 0;

function showPendingOverConfirmed() {
  if (confirmed && getBoardsCache()) {
    queryClient.setQueryData<BoardsPayload>(
      boardsQueryKey,
      pending.reduce((boards, patch) => patch(boards), confirmed),
    );
  }
}

export function writeOptimistically(patch: BoardsPatch) {
  const boards = getBoardsCache();

  if (!boards) {
    return { commit() {}, rollback: invalidateBoardsCache };
  }

  if (pending.length === 0) {
    confirmed = boards;
  }

  const fetchesAtStart = fetchesLanded;
  pending = [...pending, patch];
  showPendingOverConfirmed();

  function settle() {
    pending = pending.filter((candidate) => candidate !== patch);
  }

  return {
    commit(saved: BoardsPatch = patch) {
      settle();
      confirmed = confirmed && saved(confirmed);
      showPendingOverConfirmed();

      // An overlapping fetch may have read the server before or after this write.
      if (
        fetchesLanded !== fetchesAtStart ||
        queryClient.isFetching({ queryKey: boardsQueryKey })
      ) {
        invalidateBoardsCache();
      }
    },
    rollback() {
      settle();
      showPendingOverConfirmed();
    },
  };
}
```

Two more pieces in the same file:

- `setBoardsCache(patch)`, for writes the server has already confirmed, patches `confirmed`
  and calls `showPendingOverConfirmed()` while anything is pending. Otherwise it works as now.
- A query-cache subscription handles refetches. On an `updated` event for `['boards']` whose
  action is `success` and not `manual`, while writes are pending: set `confirmed` to the
  fetched data, increment `fetchesLanded`, and show the pending writes over it.

A throwaway prototype of this logic passed against the installed `QueryClient`: both failure
orders, two writes to one field, a refetch during a write, and a fetch that read too early. A
mounted component never saw a pending write flicker. The prototype did not include the
`getBoardsCache()` guard. `RollbackRefetch.tla` checks the same design.

### 5c. Convert the call sites

1. Make the `patch*` helpers return a `BoardsPatch` instead of writing to the cache. Callers
   become `writeOptimistically(patchCard(id, fn))` or `setBoardsCache(patchCard(id, fn))`.
2. In the mutation hooks, `onMutate` returns the write, `onSuccess` calls `write.commit()`
   and `onError` calls `write?.rollback()`. The drag functions in `*.cache.ts` do the same
   with `.then` and `.catch`.
3. Delete `restoreBoardsCache` once nothing uses it.

| File | Optimistic writes |
| --- | --- |
| `boards.query.ts` | update, delete |
| `lists.query.ts`, `lists.cache.ts` | update, move, delete; reorder |
| `cards.query.ts`, `cards.cache.ts` | description expanded, update; reorder, move |
| `checklists.query.ts`, `checklists.cache.ts` | update, expanded; reorder |
| `checklistItems.query.ts`, `checklistItems.cache.ts` | create, update, delete; reorder, move |
| `activity.query.ts` | show details, comment count on delete |

**Patches run more than once, on trees that may have changed**, so they must not depend on
values captured from an old tree:

- Reorders capture the ordered ids, not indexes, and leave unknown ids at the end.
- `moveCardToNewList` and `moveChecklistItemToNewChecklist` find the moved item inside the
  patch. They capture only its id and target.
- Inserts do nothing if the id is already present.
- Checklist item creation commits a different patch from the one it showed:
  `write.commit(appendItem(result))`. This replaces phase 2's `placeholderId` swap.

### 5d. Activity edits and deletes

`useUpdateActivity` and `useDeleteActivity` restore a snapshot of the card's activity, so a
failed delete can drop an entry added meanwhile. This comes from reading the code; it has not
been reproduced. On error, put back only that entry: the old content for an edit, or the
entry in `createdAt` order for a delete. Do not reuse 5b, because `fetchNextPage` builds on
the pages currently shown, so they cannot stand for confirmed data.

**Tests:** the two under "overlapping writes". Add two more: after 5a, a description save must
not send the title; after 5b, a card reorder must survive another write failing.

### Not covered

Two quick writes to the *same* field can reach the server out of order, leaving the client
and server different until the next fetch. That happens today and this plan does not change it.

## Finish

- Add a short `AGENTS.md` entry: optimistic patches are replayed, so they must find their
  target in the tree they are given.
- Update the header comment in `boards.cache.ts` to describe confirmed and pending writes.
- Once no `test.fail` is left, update the comment at the top of `findings.test.ts` and its row
  in `tests/README.md`.

After each phase run `pnpm test:types`, `pnpm lint:check` and the affected test files on
chromium. Before merging run `pnpm build` and `pnpm test:all`.
