import { db } from '~/db/prisma';
import type { WithUserId } from '~/db/withUserId';
import type {
  CreateChecklistArgs,
  DeleteChecklistArgs,
  ReorderChecklistsArgs,
  UpdateChecklistArgs,
} from '~/services/checklists/checklists.schemas';

/** A card's checklists, when the card sits on a board `userId` owns. */
function ownedCardChecklists(cardId: string, userId: string) {
  return db.orm.public.Checklist.where({ cardId }).where((checklist) =>
    checklist.card.some((card) =>
      card.list.some((list) => list.board.some({ userId })),
    ),
  );
}

export async function createChecklistQuery(
  data: WithUserId<CreateChecklistArgs>,
) {
  const card = await db.orm.public.Card.where({
    id: data.cardId,
    listId: data.listId,
  })
    .where((candidate) =>
      candidate.list.some((list) => list.board.some({ userId: data.userId })),
    )
    .first();

  if (!card) {
    throw new Error('Forbidden');
  }

  const { total: position } = await ownedCardChecklists(
    data.cardId,
    data.userId,
  ).aggregate((checklists) => ({ total: checklists.count() }));

  const result = await db.orm.public.Checklist.create({
    checklistTitle: data.checklistTitle,
    cardId: data.cardId,
    userId: data.userId,
    listId: data.listId,
    position,
  });

  return result;
}

export async function deleteChecklistQuery(
  data: WithUserId<DeleteChecklistArgs>,
) {
  const result = await db.orm.public.Checklist.where({
    id: data.checklistId,
    userId: data.userId,
  }).first();

  if (!result) {
    throw new Error('Checklist Not found');
  }

  await db.orm.public.Checklist.where({ id: result.id }).deleteFirst();

  return result;
}

export async function updateChecklistQuery(
  data: WithUserId<UpdateChecklistArgs>,
) {
  const patch: {
    checklistTitle?: string;
    hideCheckedItems?: boolean;
    isExpanded?: boolean;
  } = {};

  if (typeof data.checklistTitle === 'string') {
    patch.checklistTitle = data.checklistTitle;
  }

  if (typeof data.hideCheckedItems === 'boolean') {
    patch.hideCheckedItems = data.hideCheckedItems;
  }

  if (typeof data.isExpanded === 'boolean') {
    patch.isExpanded = data.isExpanded;
  }

  const checklist = await db.orm.public.Checklist.where({
    id: data.checklistId,
    userId: data.userId,
  }).updateFirst(patch);

  if (!checklist) {
    throw new Error('Checklist Not found');
  }

  return checklist;
}

export async function reorderChecklistsQuery(
  data: WithUserId<ReorderChecklistsArgs>,
) {
  const existingChecklists = await ownedCardChecklists(data.cardId, data.userId)
    .select('id')
    .orderBy([
      (checklist) => checklist.position.asc(),
      (checklist) => checklist.createdAt.asc(),
    ])
    .all();

  const existingIds = new Set(
    existingChecklists.map((checklist) => checklist.id),
  );

  if (
    data.orderedIds.length !== existingIds.size ||
    !data.orderedIds.every((id) => existingIds.has(id))
  ) {
    throw new Error('Invalid reorder');
  }

  await db.transaction(async (tx) => {
    for (const [position, id] of data.orderedIds.entries()) {
      await tx.orm.public.Checklist.where({
        id,
        userId: data.userId,
      }).updateAndCount({ position });
    }
  });
}
