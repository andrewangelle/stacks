import {
  findCard,
  getBoardsCache,
  patchCardChecklists,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import { reorderChecklists as reorderChecklistsServer } from '~/services/checklists/checklists.functions';
import { idsAfterMove, orderByIds } from '~/utils/ordering';

export function reorderChecklistsByIndex(
  cardId: string,
  fromIndex: number,
  toIndex: number,
) {
  const boards = getBoardsCache();
  const checklists = boards ? (findCard(boards, cardId)?.checklists ?? []) : [];

  if (checklists.length === 0) {
    return;
  }

  const orderedIds = idsAfterMove(checklists, fromIndex, toIndex);
  const write = writeOptimistically(
    patchCardChecklists(cardId, (current) => orderByIds(current, orderedIds)),
  );

  reorderChecklistsServer({ data: { cardId, orderedIds } })
    .then(() => write.commit())
    .catch(() => write.rollback());
}

export type CardChecklistViewSource = {
  isChecklistsExpanded: boolean;
  expandedChecklistId: string | null;
  checklists: {
    id: string;
    checklistTitle: string;
    items: { label: string; isCompleted: boolean }[];
  }[];
};

export function toCardChecklistView(card: CardChecklistViewSource) {
  let completedItemsForCard = 0;
  let totalItemsForCard = 0;

  const checklistsWithStats = card.checklists.map((checklist) => {
    const completedItems = checklist.items.filter((item) => item.isCompleted);
    const totalItems = checklist.items.length;

    completedItemsForCard += completedItems.length;
    totalItemsForCard += totalItems;

    return {
      id: checklist.id,
      checklistTitle: checklist.checklistTitle,
      completedItems: completedItems.length,
      totalItems,
      titles: completedItems.map((item) => item.label),
    };
  });

  return {
    isChecklistsExpanded: card.isChecklistsExpanded,
    expandedChecklistId: card.expandedChecklistId,
    completedItemsForCard,
    totalItemsForCard,
    checklists: checklistsWithStats.filter(
      (checklist) => checklist.totalItems > 0,
    ),
  };
}
