import { db, type Transaction } from '~/db/prisma';
import type { WithUserId } from '~/db/withUserId';
import type { CardPayload } from '~/services/boards/boards.cache';
import type {
  CreateCardArgs,
  DeleteCardArgs,
  GetCardByIdArgs,
  MoveCardArgs,
  ReorderCardsArgs,
  SetCardActivityDetailsArgs,
  SetCardChecklistExpandedArgs,
  SetCardDescriptionExpandedArgs,
  UpdateCardArgs,
} from '~/services/cards/cards.schemas';

/** A list's cards, when the list sits on a board `userId` owns. */
function ownedListCards(
  orm: Transaction['orm'],
  userId: string,
  listId: string,
) {
  return orm.public.Card.where({ listId }).where((card) =>
    card.list.some((list) => list.board.some({ userId })),
  );
}

export async function getBoardIdByCardIdQuery(
  data: WithUserId<GetCardByIdArgs>,
) {
  const cardWithBoard = db.orm.public.Card.where((card) =>
    card.list.some((list) => list.board.some({ userId: data.userId })),
  )
    .select('id')
    .include('list', (list) =>
      list
        .select('boardId')
        .include('board', (board) => board.select('boardColor')),
    );

  const card =
    (await cardWithBoard.where({ id: data.cardId }).first()) ??
    (await cardWithBoard
      .where((candidate) => candidate.id.like(`${data.cardId}%`))
      .first());

  if (!card?.list?.board) {
    return null;
  }

  return {
    boardId: card.list.boardId,
    cardId: card.id,
    boardColor: card.list.board.boardColor,
  };
}

export async function createCardQuery(
  data: WithUserId<CreateCardArgs>,
): Promise<CardPayload> {
  const list = await db.orm.public.List.where({ id: data.listId })
    .where((candidate) => candidate.board.some({ userId: data.userId }))
    .first();

  if (!list) {
    throw new Error('Forbidden');
  }

  if (data.position === undefined) {
    const { total: position } = await ownedListCards(
      db.orm,
      data.userId,
      data.listId,
    ).aggregate((cards) => ({ total: cards.count() }));

    const result = await db.orm.public.Card.create({
      cardTitle: data.cardTitle,
      listId: data.listId,
      userId: data.userId,
      position,
    });

    return result as CardPayload;
  }

  const insertPosition = data.position;

  const result = await db.transaction(async (tx) => {
    const orderedIds = await orderedCardIds(tx, data.userId, data.listId);

    const clampedPosition = Math.min(
      Math.max(insertPosition, 0),
      orderedIds.length,
    );

    const newCard = await tx.orm.public.Card.create({
      cardTitle: data.cardTitle,
      listId: data.listId,
      userId: data.userId,
      position: clampedPosition,
    });

    orderedIds.splice(clampedPosition, 0, newCard.id);

    await renumber(tx, data.userId, orderedIds);

    return { ...newCard, position: clampedPosition };
  });

  return result as CardPayload;
}

export async function updateCardQuery(data: WithUserId<UpdateCardArgs>) {
  const patch: {
    cardDescription?: string;
    cardTitle?: string;
    isCompleted?: boolean;
  } = {};
  if (data.cardDescription !== undefined) {
    patch.cardDescription = data.cardDescription;
  }
  if (data.cardTitle !== undefined) {
    patch.cardTitle = data.cardTitle;
  }
  if (typeof data.isCompleted === 'boolean') {
    patch.isCompleted = data.isCompleted;
  }

  await db.orm.public.Card.where({
    id: data.cardId,
    userId: data.userId,
  }).updateAndCount(patch);

  return db.orm.public.Card.where({ id: data.cardId }).all();
}

export async function setCardChecklistExpandedQuery(
  data: WithUserId<SetCardChecklistExpandedArgs>,
) {
  const patch: {
    isChecklistsExpanded?: boolean;
    expandedChecklistId?: string | null;
  } = {};

  if (typeof data.isChecklistsExpanded === 'boolean') {
    patch.isChecklistsExpanded = data.isChecklistsExpanded;
  }

  if (data.expandedChecklistId !== undefined) {
    if (data.expandedChecklistId) {
      const checklist = await db.orm.public.Checklist.where({
        id: data.expandedChecklistId,
        cardId: data.cardId,
        userId: data.userId,
      })
        .select('id')
        .first();
      patch.expandedChecklistId = checklist ? checklist.id : null;
    } else {
      patch.expandedChecklistId = null;
    }
  }

  await db.orm.public.Card.where({
    id: data.cardId,
    userId: data.userId,
  }).updateAndCount(patch);

  return db.orm.public.Card.where({ id: data.cardId, userId: data.userId })
    .select('id', 'isChecklistsExpanded', 'expandedChecklistId')
    .first();
}

export async function setCardActivityDetailsQuery(
  data: WithUserId<SetCardActivityDetailsArgs>,
) {
  await db.orm.public.Card.where({
    id: data.cardId,
    userId: data.userId,
  }).updateAndCount({ showActivityDetails: data.showActivityDetails });

  return db.orm.public.Card.where({ id: data.cardId, userId: data.userId })
    .select('id', 'showActivityDetails')
    .first();
}

export async function setCardDescriptionExpandedQuery(
  data: WithUserId<SetCardDescriptionExpandedArgs>,
) {
  await db.orm.public.Card.where({
    id: data.cardId,
    userId: data.userId,
  }).updateAndCount({ isDescriptionExpanded: data.isDescriptionExpanded });

  return db.orm.public.Card.where({ id: data.cardId, userId: data.userId })
    .select('id', 'isDescriptionExpanded')
    .first();
}

export async function deleteCardQuery(data: WithUserId<DeleteCardArgs>) {
  const result = await db.orm.public.Card.where({
    id: data.cardId,
    userId: data.userId,
  }).first();

  if (!result) {
    throw new Error('Card Not found');
  }

  await db.orm.public.Card.where({ id: result.id }).deleteFirst();

  return result;
}

export async function reorderCardsQuery(data: WithUserId<ReorderCardsArgs>) {
  const existingCards = await ownedListCards(db.orm, data.userId, data.listId)
    .select('id')
    .orderBy([(card) => card.position.asc(), (card) => card.createdAt.asc()])
    .all();

  const existingIds = new Set(existingCards.map((card) => card.id));

  if (
    data.orderedIds.length !== existingIds.size ||
    !data.orderedIds.every((id) => existingIds.has(id))
  ) {
    throw new Error('Invalid reorder');
  }

  await db.transaction((tx) => renumber(tx, data.userId, data.orderedIds));
}

export async function moveCardQuery(data: WithUserId<MoveCardArgs>) {
  const card = await ownedListCards(db.orm, data.userId, data.sourceListId)
    .where({ id: data.cardId, userId: data.userId })
    .select('id')
    .include('list', (list) => list.select('boardId'))
    .first();

  if (!card?.list) {
    throw new Error('Forbidden');
  }

  const targetList = await db.orm.public.List.where({ id: data.targetListId })
    .where((list) => list.board.some({ userId: data.userId }))
    .first();

  if (!targetList) {
    throw new Error('Invalid move');
  }

  const movedToNewList = data.sourceListId !== data.targetListId;

  await db.transaction(async (tx) => {
    if (movedToNewList) {
      await tx.orm.public.Card.where({
        id: data.cardId,
        userId: data.userId,
      }).updateAndCount({ listId: data.targetListId });
      const sourceIds = await orderedCardIds(
        tx,
        data.userId,
        data.sourceListId,
      );
      await renumber(tx, data.userId, sourceIds);
    }

    const targetIds = withCardAt(
      await orderedCardIds(tx, data.userId, data.targetListId),
      data.cardId,
      data.targetIndex,
    );
    await renumber(tx, data.userId, targetIds);
  });

  await recordCardMoveActivity(data, {
    sourceBoardId: card.list.boardId,
    targetBoardId: targetList.boardId,
  });
}

/** A list's card ids in display order. */
async function orderedCardIds(tx: Transaction, userId: string, listId: string) {
  const cards = await ownedListCards(tx.orm, userId, listId)
    .orderBy([(card) => card.position.asc(), (card) => card.createdAt.asc()])
    .select('id')
    .all();
  return cards.map((card) => card.id);
}

/** `ids` with `cardId` placed at `index`, dropping any existing entry first. */
function withCardAt(ids: string[], cardId: string, index: number) {
  const rest = ids.filter((id) => id !== cardId);
  const clampedIndex = Math.min(Math.max(index, 0), rest.length);
  rest.splice(clampedIndex, 0, cardId);
  return rest;
}

/** Persist `orderedIds` as contiguous 0-based positions. */
async function renumber(tx: Transaction, userId: string, orderedIds: string[]) {
  for (let position = 0; position < orderedIds.length; position++) {
    await tx.orm.public.Card.where({
      id: orderedIds[position],
      userId,
    }).updateAndCount({ position });
  }
}

/** Log the move to the card's activity feed, unless it was a same-list reposition. */
async function recordCardMoveActivity(
  data: WithUserId<MoveCardArgs>,
  boards: { sourceBoardId: string; targetBoardId: string },
) {
  const link = transferLink(data, boards);

  if (!link) {
    return;
  }

  const entry = {
    cardId: data.cardId,
    listId: data.targetListId,
    boardId: boards.targetBoardId,
    userId: data.userId,
    type: 'feed',
  };

  await db.orm.public.Activity.create({
    ...entry,
    content: `transferred this card from {{ ${link.from} }}`,
  });
  await db.orm.public.Activity.create({
    ...entry,
    content: `transferred this card to {{ ${link.to} }}`,
  });
}

/**
 * Link tokens describing the move: board links when the board changed, list links when only
 * the list changed, or null for a same-list reposition (no activity).
 */
function transferLink(
  data: WithUserId<MoveCardArgs>,
  boards: { sourceBoardId: string; targetBoardId: string },
) {
  if (boards.sourceBoardId !== boards.targetBoardId) {
    return {
      from: `linkToBoard:${boards.sourceBoardId}`,
      to: `linkToBoard:${boards.targetBoardId}`,
    };
  }

  if (data.sourceListId !== data.targetListId) {
    return {
      from: `linkToList:${data.sourceListId}`,
      to: `linkToList:${data.targetListId}`,
    };
  }

  return null;
}
