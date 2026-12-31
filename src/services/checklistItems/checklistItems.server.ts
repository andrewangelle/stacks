import { db, type Transaction } from '~/db/prisma';
import type { WithUserId } from '~/db/withUserId';
import type {
  CreateChecklistItemArgs,
  DeleteChecklistItemArgs,
  MoveChecklistItemArgs,
  ReorderChecklistItemsArgs,
  UpdateChecklistItemArgs,
} from '~/services/checklistItems/checklistItems.schemas';

/** A checklist's items, when it sits on a board `userId` owns. */
function ownedChecklistItems(
  orm: Transaction['orm'],
  userId: string,
  checklistId: string,
) {
  return orm.public.ChecklistItem.where({ checklistId }).where((item) =>
    item.checklist.some((checklist) =>
      checklist.card.some((card) =>
        card.list.some((list) => list.board.some({ userId })),
      ),
    ),
  );
}

export async function createChecklistItemQuery(
  data: WithUserId<CreateChecklistItemArgs>,
) {
  const checklist = await db.orm.public.Checklist.where({
    id: data.checklistId,
    cardId: data.cardId,
    listId: data.listId,
    userId: data.userId,
  }).first();

  if (!checklist) {
    throw new Error('Forbidden');
  }

  const { total: position } = await ownedChecklistItems(
    db.orm,
    data.userId,
    data.checklistId,
  ).aggregate((items) => ({ total: items.count() }));

  const result = await db.orm.public.ChecklistItem.create({
    label: data.label,
    cardId: data.cardId,
    checklistId: data.checklistId,
    listId: data.listId,
    userId: data.userId,
    isCompleted: false,
    position,
  });

  return result;
}

export async function updateChecklistItemQuery(
  data: WithUserId<UpdateChecklistItemArgs>,
) {
  const patch: { label?: string; isCompleted?: boolean } = {};

  if (typeof data.label === 'string') {
    patch.label = data.label;
  }

  if (typeof data.isCompleted === 'boolean') {
    patch.isCompleted = data.isCompleted;
  }

  await db.orm.public.ChecklistItem.where({
    id: data.itemId,
    userId: data.userId,
  }).updateAndCount(patch);

  return db.orm.public.ChecklistItem.where({ id: data.itemId }).all();
}

export async function deleteChecklistItemQuery(
  data: WithUserId<DeleteChecklistItemArgs>,
) {
  const result = await db.orm.public.ChecklistItem.where({
    id: data.itemId,
    userId: data.userId,
  }).first();

  if (!result) {
    throw new Error('Checklist Item Not found');
  }

  await db.orm.public.ChecklistItem.where({ id: result.id }).deleteFirst();

  return result;
}

export async function reorderChecklistItemsQuery(
  data: WithUserId<ReorderChecklistItemsArgs>,
) {
  const existingItems = await ownedChecklistItems(
    db.orm,
    data.userId,
    data.checklistId,
  )
    .select('id')
    .orderBy([(item) => item.position.asc(), (item) => item.createdAt.asc()])
    .all();

  const existingIds = new Set(existingItems.map((item) => item.id));

  if (
    data.orderedIds.length !== existingIds.size ||
    !data.orderedIds.every((id) => existingIds.has(id))
  ) {
    throw new Error('Invalid reorder');
  }

  await db.transaction(async (tx) => {
    for (const [position, id] of data.orderedIds.entries()) {
      await tx.orm.public.ChecklistItem.where({
        id,
        userId: data.userId,
      }).updateAndCount({ position });
    }
  });
}

/**
 * Move a checklist item to another checklist on the same card. Items cannot move
 * between cards. Same pattern as moveCardQuery: update foreign key, then renumber
 * positions in both source and target checklists inside one transaction.
 */
export async function moveChecklistItemQuery(
  data: WithUserId<MoveChecklistItemArgs>,
) {
  const item = await db.orm.public.ChecklistItem.where({
    id: data.itemId,
    checklistId: data.sourceChecklistId,
    userId: data.userId,
  })
    .select('id', 'cardId', 'listId')
    .first();

  if (!item) {
    throw new Error('Forbidden');
  }

  const targetChecklist = await db.orm.public.Checklist.where({
    id: data.targetChecklistId,
    cardId: item.cardId,
    userId: data.userId,
  }).first();

  if (!targetChecklist || data.sourceChecklistId === data.targetChecklistId) {
    throw new Error('Invalid move');
  }

  await db.transaction(async (tx) => {
    const sourceItems = await ownedChecklistItems(
      tx.orm,
      data.userId,
      data.sourceChecklistId,
    )
      .orderBy([(item) => item.position.asc(), (item) => item.createdAt.asc()])
      .select('id')
      .all();

    const targetItems = await ownedChecklistItems(
      tx.orm,
      data.userId,
      data.targetChecklistId,
    )
      .orderBy([(item) => item.position.asc(), (item) => item.createdAt.asc()])
      .select('id')
      .all();

    await tx.orm.public.ChecklistItem.where({
      id: data.itemId,
      userId: data.userId,
    }).updateAndCount({ checklistId: data.targetChecklistId });

    const remainingSource = sourceItems.filter(
      (sourceItem) => sourceItem.id !== data.itemId,
    );

    for (let position = 0; position < remainingSource.length; position++) {
      await tx.orm.public.ChecklistItem.where({
        id: remainingSource[position].id,
        userId: data.userId,
      }).updateAndCount({ position });
    }

    const targetIds = targetItems.map((targetItem) => targetItem.id);
    const clampedIndex = Math.min(
      Math.max(data.targetIndex, 0),
      targetIds.length,
    );
    targetIds.splice(clampedIndex, 0, data.itemId);

    for (let position = 0; position < targetIds.length; position++) {
      await tx.orm.public.ChecklistItem.where({
        id: targetIds[position],
        userId: data.userId,
      }).updateAndCount({ position });
    }
  });
}
