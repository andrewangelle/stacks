import {
  type BoardsPatch,
  boardIdMatches,
  findBoard,
  findList,
  getBoardsCache,
  type ListPayload,
  patchBoardLists,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import { reorderLists as reorderListsServer } from '~/services/lists/lists.functions';
import type { MoveListArgs } from '~/services/lists/lists.schemas';
import { idsAfterMove, insertOnce, orderByIds } from '~/utils/ordering';

export function reorderDraggedList(
  boardId: string,
  fromIndex: number,
  toIndex: number,
) {
  const boards = getBoardsCache();
  // `boardId` here is the route param, which is masked to an 8-char prefix on
  // the board url. The server matches board ids exactly, so send the full id
  // off the board we just resolved out of the cache.
  const board = boards ? findBoard(boards, boardId) : undefined;

  if (!board || board.lists.length === 0) {
    return;
  }

  const orderedIds = idsAfterMove(board.lists, fromIndex, toIndex);
  const write = writeOptimistically(
    patchBoardLists(board.id, (lists) =>
      orderByIds(lists, orderedIds).map(withPosition),
    ),
  );

  reorderListsServer({ data: { boardId: board.id, orderedIds } })
    .then(() => write.commit())
    .catch(() => write.rollback());
}

/**
 * Pull the list out of whichever board holds it and splice it into the target
 * board at the requested index, renumbering both boards' positions the way the
 * server will.
 */
export function patchListPosition({
  listId,
  targetBoardId,
  targetIndex,
}: MoveListArgs): BoardsPatch {
  return (boards) => {
    const movedList = findList(boards, listId);

    if (!movedList || !findBoard(boards, targetBoardId)) {
      return boards;
    }

    return boards.map((board) => {
      const withoutMoved = board.lists.filter((list) => list.id !== listId);

      if (boardIdMatches(board, targetBoardId)) {
        const lists = insertOnce(
          withoutMoved,
          { ...movedList, boardId: board.id },
          targetIndex,
        );
        return { ...board, lists: lists.map(withPosition) };
      }

      if (withoutMoved.length === board.lists.length) {
        return board;
      }

      return { ...board, lists: withoutMoved.map(withPosition) };
    });
  };
}

function withPosition(list: ListPayload, position: number) {
  return list.position === position ? list : { ...list, position };
}
