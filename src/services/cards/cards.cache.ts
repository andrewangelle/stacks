import {
  type BoardsPatch,
  findCard,
  findList,
  getBoardsCache,
  patchListCards,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import {
  moveCard as moveCardServer,
  reorderCards as reorderCardsServer,
} from '~/services/cards/cards.functions';
import type { MoveCardArgs } from '~/services/cards/cards.schemas';
import { idsAfterMove, insertOnce, orderByIds } from '~/utils/ordering';

export function reorderCardsByIndex(
  listId: string,
  fromIndex: number,
  toIndex: number,
) {
  const boards = getBoardsCache();
  const cards = boards ? (findList(boards, listId)?.cards ?? []) : [];

  if (cards.length === 0) {
    return;
  }

  const orderedIds = idsAfterMove(cards, fromIndex, toIndex);
  const write = writeOptimistically(
    patchListCards(listId, (current) => orderByIds(current, orderedIds)),
  );

  reorderCardsServer({ data: { listId, orderedIds } })
    .then(() => write.commit())
    .catch(() => write.rollback());
}

/**
 * Optimistic cache update + server persist for a card moving to another list on
 * the same board. Called only after afterCrossContainerDrop has reverted the
 * DOM — do not call directly from dragEnd without that sequence.
 */
export function moveCardToNewList(move: MoveCardArgs) {
  const boards = getBoardsCache();

  if (!boards || !findCard(boards, move.cardId)) {
    return;
  }

  const write = writeOptimistically(patchCardPosition(move));

  moveCardServer({ data: move })
    .then(() => write.commit())
    .catch(() => write.rollback());
}

function patchCardPosition({
  cardId,
  targetListId,
  targetIndex,
}: MoveCardArgs): BoardsPatch {
  return (boards) => {
    const movedCard = findCard(boards, cardId);

    if (!movedCard || !findList(boards, targetListId)) {
      return boards;
    }

    return boards.map((board) => ({
      ...board,
      lists: board.lists.map((list) => {
        const withoutMoved = list.cards.filter((card) => card.id !== cardId);

        if (list.id !== targetListId) {
          return { ...list, cards: withoutMoved };
        }

        return {
          ...list,
          cards: insertOnce(
            withoutMoved,
            { ...movedCard, listId: targetListId },
            targetIndex,
          ),
        };
      }),
    }));
  };
}
