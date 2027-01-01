import {
  type BoardsPatch,
  type ChecklistItemPayload,
  findChecklist,
  findChecklistItem,
  getBoardsCache,
  patchChecklistItems,
  removeChecklistItem,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import {
  moveChecklistItem as moveChecklistItemServer,
  reorderChecklistItems as reorderChecklistItemsServer,
} from '~/services/checklistItems/checklistItems.functions';
import type { MoveChecklistItemArgs } from '~/services/checklistItems/checklistItems.schemas';
import { idsAfterMove, insertOnce, orderByIds } from '~/utils/ordering';

export function getCachedChecklistItems(
  checklistId: string,
): ChecklistItemPayload[] {
  const boards = getBoardsCache();
  return boards ? (findChecklist(boards, checklistId)?.items ?? []) : [];
}

export function reorderChecklistItemsByIndex(
  checklistId: string,
  fromIndex: number,
  toIndex: number,
) {
  const orderedIds = idsAfterMove(
    getCachedChecklistItems(checklistId),
    fromIndex,
    toIndex,
  );
  const write = writeOptimistically(
    patchChecklistItems(checklistId, (items) => orderByIds(items, orderedIds)),
  );

  reorderChecklistItemsServer({ data: { checklistId, orderedIds } })
    .then(() => write.commit())
    .catch(() => write.rollback());
}

export function reorderChecklistItemsByVisibleIndex({
  checklistId,
  items,
  visibleItems,
  fromVisible,
  toVisible,
}: {
  checklistId: string;
  items: ChecklistItemPayload[];
  visibleItems: ChecklistItemPayload[];
  fromVisible: number;
  toVisible: number;
}) {
  const fromIndex = items.findIndex(
    (item) => item.id === visibleItems[fromVisible]?.id,
  );
  const toIndex = items.findIndex(
    (item) => item.id === visibleItems[toVisible]?.id,
  );

  if (fromIndex === -1 || toIndex === -1) return;

  reorderChecklistItemsByIndex(checklistId, fromIndex, toIndex);
}

/** Map a drag index from visible-only UI to the full checklist item order in the database. */
export function resolveTargetFullIndex(
  targetItems: ChecklistItemPayload[],
  targetVisibleIndex: number,
  hideCheckedItems: boolean,
) {
  if (!hideCheckedItems) {
    return Math.min(Math.max(targetVisibleIndex, 0), targetItems.length);
  }

  const targetVisibleItems = targetItems.filter((item) => !item.isCompleted);

  if (targetVisibleIndex >= targetVisibleItems.length) {
    return targetItems.length;
  }

  const anchorId = targetVisibleItems[targetVisibleIndex]?.id;
  const fullIndex = targetItems.findIndex((item) => item.id === anchorId);

  return fullIndex === -1 ? targetItems.length : fullIndex;
}

/**
 * Optimistic cache update + server persist when a checklist item moves to
 * another checklist on the same card. targetVisibleIndex comes from sortable
 * indices, which respect hideCheckedItems in the UI; resolveTargetFullIndex
 * maps that to the full item array order the server stores.
 */
export function moveChecklistItemToNewChecklist({
  itemId,
  sourceChecklistId,
  targetChecklistId,
  targetVisibleIndex,
}: {
  itemId: string;
  sourceChecklistId: string;
  targetChecklistId: string;
  targetVisibleIndex: number;
}) {
  const boards = getBoardsCache();

  if (!boards || !findChecklistItem(boards, itemId)) {
    return;
  }

  const targetChecklist = findChecklist(boards, targetChecklistId);
  const targetFullIndex = resolveTargetFullIndex(
    targetChecklist?.items ?? [],
    targetVisibleIndex,
    targetChecklist?.hideCheckedItems ?? false,
  );

  const move = {
    itemId,
    sourceChecklistId,
    targetChecklistId,
    targetIndex: targetFullIndex,
  };
  const write = writeOptimistically(patchChecklistItemPosition(move));

  moveChecklistItemServer({ data: move })
    .then(() => write.commit())
    .catch(() => write.rollback());
}

function patchChecklistItemPosition({
  itemId,
  targetChecklistId,
  targetIndex,
}: MoveChecklistItemArgs): BoardsPatch {
  return (boards) => {
    const item = findChecklistItem(boards, itemId);

    if (!item || !findChecklist(boards, targetChecklistId)) {
      return boards;
    }

    const insertMovedItem = patchChecklistItems(targetChecklistId, (items) =>
      insertOnce(
        items,
        { ...item, checklistId: targetChecklistId },
        targetIndex,
      ),
    );

    return insertMovedItem(removeChecklistItem(itemId)(boards));
  };
}
