import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import {
  type BoardsPayload,
  type CardPayload,
  findBoard,
  findList,
  type ListPayload,
  patchBoardLists,
  patchList,
  removeList,
  setBoardsCache,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import { boardsQueryOptions } from '~/services/boards/boards.query';
import { toCardChecklistView } from '~/services/checklists/checklists.cache';
import { patchListPosition } from '~/services/lists/lists.cache';
import {
  createList,
  deleteList,
  moveList,
  updateList,
} from '~/services/lists/lists.functions';
import type {
  CreateListArgs,
  DeleteListArgs,
  MoveListArgs,
  UpdateListArgs,
} from '~/services/lists/lists.schemas';
import { insertOnce } from '~/utils/ordering';

/**
 * The shape the board page renders: a list with its card fronts, where
 * `commentsCount` and `checklistView` are derived from the card's joined
 * comment count and its checklists in the boards tree.
 */
export type ListCardItem = ReturnType<typeof toListCardItem>;
export type ListItem = ReturnType<typeof toListItem>;

export function toListCardItem(card: CardPayload) {
  return {
    id: card.id,
    cardTitle: card.cardTitle,
    cardDescription: card.cardDescription,
    isCompleted: card.isCompleted,
    position: card.position,
    createdAt: card.createdAt,
    commentsCount: card.activities.comments,
    checklistView: toCardChecklistView(card),
  };
}

export function toListItem(list: ListPayload) {
  return {
    id: list.id,
    listTitle: list.listTitle,
    createdAt: list.createdAt,
    position: list.position,
    boardId: list.boardId,
    cards: list.cards.map(toListCardItem),
  };
}

export function listsQueryOptions(boardId: string) {
  return {
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      return findBoard(boards, boardId)?.lists.map(toListItem) ?? [];
    },
  };
}

export function useGetLists() {
  const boardId = useCurrentBoardId();
  return useSuspenseQuery(listsQueryOptions(boardId));
}

export function useGetListsByBoardId({ boardId }: { boardId: string }) {
  return useQuery(listsQueryOptions(boardId));
}

export function useGetListById({ id }: { id: string }) {
  return useSuspenseQuery({
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      const list = findList(boards, id);
      return list ? toListItem(list) : undefined;
    },
  });
}

export function useGetCardByListId({
  listId,
  cardId,
}: {
  listId: string;
  cardId: string;
}) {
  return useSuspenseQuery({
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      const list = findList(boards, listId);
      const listItem = list ? toListItem(list) : undefined;
      const card = listItem
        ? listItem.cards.find(({ id }) => id === cardId)
        : undefined;
      return card;
    },
  });
}

export function useGetListCardCount({ listId }: { listId: string }) {
  return useSuspenseQuery({
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      return findList(boards, listId)?.cards.length ?? 0;
    },
  });
}

export function useGetListByCardId({ id }: { id: string }) {
  return useSuspenseQuery({
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      for (const board of boards) {
        const list = board.lists.find((item) =>
          item.cards.some((card) => card.id === id),
        );

        if (list) {
          return toListItem(list);
        }
      }

      return undefined;
    },
  });
}

export function useUpdateList() {
  const mutation = useMutation({
    mutationFn(data: UpdateListArgs) {
      return updateList({
        data,
      });
    },

    onMutate(variables) {
      return writeOptimistically(
        patchList(variables.listId, (list) => ({
          ...list,
          listTitle: variables.listTitle,
        })),
      );
    },

    onSuccess(_result, _variables, write) {
      write.commit();
    },

    onError(_error, _variables, write) {
      write?.rollback();
    },
  });

  return mutation.mutate;
}

export function useCreateList() {
  const mutation = useMutation({
    mutationFn(args: CreateListArgs) {
      return createList({ data: args });
    },
    onSuccess(result, variables) {
      setBoardsCache(
        patchBoardLists(variables.boardId, (lists) =>
          insertOnce(lists, { ...result, cards: [] }),
        ),
      );
    },
  });

  return mutation.mutate;
}

/**
 * Move a list to a position on another board or reposition it within its own
 * board. The optimistic patch moves the list inside the boards tree, so neither
 * board refetches (and re-suspends into its loading skeleton).
 */
export function useMoveListMutation() {
  return useMutation({
    mutationFn(data: MoveListArgs) {
      return moveList({ data });
    },
    onMutate(variables) {
      return writeOptimistically(patchListPosition(variables));
    },

    onSuccess(_result, _variables, write) {
      write.commit();
    },

    onError(_error, _variables, write) {
      write?.rollback();
    },
  });
}

export function useDeleteList() {
  const mutation = useMutation({
    mutationFn(data: DeleteListArgs) {
      return deleteList({ data });
    },

    onMutate(variables) {
      return writeOptimistically(removeList(variables.listId));
    },

    onSuccess(_result, _variables, write) {
      write.commit();
    },

    onError(_error, _variables, write) {
      write?.rollback();
    },
  });

  return mutation.mutate;
}
