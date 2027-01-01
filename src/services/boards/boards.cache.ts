import { hashKey } from '@tanstack/react-query';
import { queryClient } from '~/query';
import type { getBoards } from '~/services/boards/boards.functions';

/**
 * The `['boards']` query holds the user's entire workspace — the result of the
 * single joined query in boards.server.ts. Every read hook selects its slice
 * out of this tree (see the *.query.ts files), and every mutation patches the
 * tree through the helpers below, so there are no copies to fall out of sync.
 *
 * While writes are in flight, the tree on screen is `pending` applied over
 * `confirmed`, the last tree the server agreed to. A failed write is dropped
 * from `pending` and the rest are replayed, so it takes nothing else with it.
 * Patches therefore run more than once, on trees that may have changed: each
 * has to find its target in the tree it is given.
 *
 * Card activity is the single exception: it is cached per card, because it
 * scales with history rather than with current state. See activity.cache.ts.
 */

export type BoardsPayload = Awaited<ReturnType<typeof getBoards>>;
export type BoardPayload = BoardsPayload[number];
export type ListPayload = BoardPayload['lists'][number];
export type CardPayload = ListPayload['cards'][number];
export type ChecklistPayload = CardPayload['checklists'][number];
export type ChecklistItemPayload = ChecklistPayload['items'][number];

export const boardsQueryKey = ['boards'] as const;

/**
 * Board ids in route params may be the 8-char masked prefix from a shared URL;
 * ids in the payload are always full. An empty candidate matches nothing.
 */
export function boardIdMatches(board: { id: string }, idOrPrefix: string) {
  return idOrPrefix !== '' && board.id.startsWith(idOrPrefix);
}

export function getBoardsCache() {
  return queryClient.getQueryData<BoardsPayload>(boardsQueryKey);
}

export function invalidateBoardsCache() {
  return queryClient.invalidateQueries({ queryKey: boardsQueryKey });
}

export type BoardsPatch = (boards: BoardsPayload) => BoardsPayload;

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

queryClient.getQueryCache().subscribe((event) => {
  if (
    pending.length > 0 &&
    event.type === 'updated' &&
    event.action.type === 'success' &&
    !event.action.manual &&
    event.query.queryHash === hashKey(boardsQueryKey)
  ) {
    confirmed = event.action.data;
    fetchesLanded += 1;
    showPendingOverConfirmed();
  }
});

/** Show a write before the server confirms it, then settle it either way. */
export function writeOptimistically(patch: BoardsPatch) {
  const boards = getBoardsCache();

  if (!boards) {
    return {
      commit() {},
      rollback() {
        invalidateBoardsCache();
      },
    };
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

/** Apply a write the server has already confirmed. */
export function setBoardsCache(patch: BoardsPatch) {
  if (pending.length > 0) {
    confirmed = confirmed && patch(confirmed);
    showPendingOverConfirmed();
    return;
  }

  queryClient.setQueryData<BoardsPayload>(
    boardsQueryKey,
    (boards) => boards && patch(boards),
  );
}

export function findBoard(boards: BoardsPayload, boardId: string) {
  return boards.find((board) => boardIdMatches(board, boardId));
}

export function findList(boards: BoardsPayload, listId: string) {
  for (const board of boards) {
    const list = board.lists.find((candidate) => candidate.id === listId);

    if (list) {
      return list;
    }
  }

  return undefined;
}

export function findCard(boards: BoardsPayload, cardId: string) {
  for (const board of boards) {
    for (const list of board.lists) {
      const card = list.cards.find((candidate) => candidate.id === cardId);

      if (card) {
        return card;
      }
    }
  }

  return undefined;
}

export function findChecklist(boards: BoardsPayload, checklistId: string) {
  for (const board of boards) {
    for (const list of board.lists) {
      for (const card of list.cards) {
        const checklist = card.checklists.find(
          (candidate) => candidate.id === checklistId,
        );

        if (checklist) {
          return checklist;
        }
      }
    }
  }

  return undefined;
}

export function findChecklistItem(boards: BoardsPayload, itemId: string) {
  for (const board of boards) {
    for (const list of board.lists) {
      for (const card of list.cards) {
        for (const checklist of card.checklists) {
          const item = checklist.items.find(
            (candidate) => candidate.id === itemId,
          );

          if (item) {
            return item;
          }
        }
      }
    }
  }

  return undefined;
}

/**
 * Patchers replace one node and clone the containers on the path to it.
 * setQueryData's structural sharing restores reference identity for branches
 * that end up deep-equal, so selector results stay stable for untouched data.
 */
export function patchBoard(
  boardId: string,
  patch: (board: BoardPayload) => BoardPayload,
): BoardsPatch {
  return (boards) =>
    boards.map((board) =>
      boardIdMatches(board, boardId) ? patch(board) : board,
    );
}

export function patchBoardLists(
  boardId: string,
  patch: (lists: ListPayload[]) => ListPayload[],
) {
  return patchBoard(boardId, (board) => ({
    ...board,
    lists: patch(board.lists),
  }));
}

export function patchList(
  listId: string,
  patch: (list: ListPayload) => ListPayload,
): BoardsPatch {
  return (boards) =>
    boards.map((board) => ({
      ...board,
      lists: board.lists.map((list) =>
        list.id === listId ? patch(list) : list,
      ),
    }));
}

export function removeList(listId: string): BoardsPatch {
  return (boards) =>
    boards.map((board) => ({
      ...board,
      lists: board.lists.filter((list) => list.id !== listId),
    }));
}

export function patchListCards(
  listId: string,
  patch: (cards: CardPayload[]) => CardPayload[],
) {
  return patchList(listId, (list) => ({ ...list, cards: patch(list.cards) }));
}

export function patchCard(
  cardId: string,
  patch: (card: CardPayload) => CardPayload,
): BoardsPatch {
  return (boards) =>
    boards.map((board) => ({
      ...board,
      lists: board.lists.map((list) => ({
        ...list,
        cards: list.cards.map((card) =>
          card.id === cardId ? patch(card) : card,
        ),
      })),
    }));
}

export function removeCard(cardId: string): BoardsPatch {
  return (boards) =>
    boards.map((board) => ({
      ...board,
      lists: board.lists.map((list) => ({
        ...list,
        cards: list.cards.filter((card) => card.id !== cardId),
      })),
    }));
}

export function patchCardChecklists(
  cardId: string,
  patch: (checklists: ChecklistPayload[]) => ChecklistPayload[],
) {
  return patchCard(cardId, (card) => ({
    ...card,
    checklists: patch(card.checklists),
  }));
}

/**
 * Keep the card front's comment count in step with the per-card activity cache.
 * The count is the only thing the boards tree knows about activity.
 */
export function patchCardCommentsCount(cardId: string, delta: number) {
  return patchCard(cardId, (card) => ({
    ...card,
    activities: {
      comments: Math.max(card.activities.comments + delta, 0),
    },
  }));
}

function patchEveryChecklist(
  patch: (checklist: ChecklistPayload) => ChecklistPayload,
): BoardsPatch {
  return (boards) =>
    boards.map((board) => ({
      ...board,
      lists: board.lists.map((list) => ({
        ...list,
        cards: list.cards.map((card) => ({
          ...card,
          checklists: card.checklists.map(patch),
        })),
      })),
    }));
}

export function patchChecklist(
  checklistId: string,
  patch: (checklist: ChecklistPayload) => ChecklistPayload,
) {
  return patchEveryChecklist((checklist) =>
    checklist.id === checklistId ? patch(checklist) : checklist,
  );
}

export function patchChecklistItems(
  checklistId: string,
  patch: (items: ChecklistItemPayload[]) => ChecklistItemPayload[],
) {
  return patchChecklist(checklistId, (checklist) => ({
    ...checklist,
    items: patch(checklist.items),
  }));
}

/** Items can move between checklists, so this looks for the item in all of them. */
export function patchChecklistItem(
  itemId: string,
  patch: (item: ChecklistItemPayload) => ChecklistItemPayload,
) {
  return patchEveryChecklist((checklist) => ({
    ...checklist,
    items: checklist.items.map((item) =>
      item.id === itemId ? patch(item) : item,
    ),
  }));
}

export function removeChecklistItem(itemId: string) {
  return patchEveryChecklist((checklist) => ({
    ...checklist,
    items: checklist.items.filter((item) => item.id !== itemId),
  }));
}
