import { db, type Transaction } from '~/db/prisma';
import type { WithUserId } from '~/db/withUserId';
import type {
  CreateListArgs,
  DeleteListArgs,
  MoveListArgs,
  ReorderListsArgs,
  UpdateListArgs,
} from '~/services/lists/lists.schemas';

/** A board's lists, when `userId` owns the board. */
function ownedBoardLists(
  orm: Transaction['orm'],
  userId: string,
  boardId: string,
) {
  return orm.public.List.where({ boardId }).where((list) =>
    list.board.some({ userId }),
  );
}

export async function createListQuery(data: WithUserId<CreateListArgs>) {
  const board = await db.orm.public.Stack.where({
    id: data.boardId,
    userId: data.userId,
  }).first();

  if (!board) {
    throw new Error('Forbidden');
  }

  const { total: position } = await ownedBoardLists(
    db.orm,
    data.userId,
    data.boardId,
  ).aggregate((lists) => ({ total: lists.count() }));

  const result = await db.orm.public.List.create({
    listTitle: data.listTitle,
    boardId: data.boardId,
    userId: data.userId,
    position,
  });

  return result;
}

export async function updateListQuery(data: WithUserId<UpdateListArgs>) {
  const updated = await db.orm.public.List.where({
    id: data.listId,
    userId: data.userId,
  }).updateAndCount({ listTitle: data.listTitle });

  if (updated === 0) {
    return [];
  }

  return db.orm.public.List.where({ id: data.listId }).all();
}

export async function deleteListQuery(data: WithUserId<DeleteListArgs>) {
  const result = await db.orm.public.List.where({
    id: data.listId,
    userId: data.userId,
  }).first();

  if (!result) {
    throw new Error('List Not found');
  }

  await db.orm.public.List.where({ id: result.id }).deleteFirst();

  return result;
}

export async function reorderListsQuery(data: WithUserId<ReorderListsArgs>) {
  const existingLists = await ownedBoardLists(db.orm, data.userId, data.boardId)
    .select('id')
    .orderBy([(list) => list.position.asc(), (list) => list.createdAt.asc()])
    .all();

  const existingIds = new Set(existingLists.map((list) => list.id));

  if (
    data.orderedIds.length !== existingIds.size ||
    !data.orderedIds.every((id) => existingIds.has(id))
  ) {
    throw new Error('Invalid reorder');
  }

  await db.transaction((tx) => renumberLists(tx, data.userId, data.orderedIds));
}

/**
 * Move a list to a position on any board the user owns — its own board (a reposition) or a
 * different board. Rewrites positions so order stays contiguous; the list's cards travel with
 * it because they stay linked to the list, not the board.
 */
export async function moveListQuery(data: WithUserId<MoveListArgs>) {
  const list = await db.orm.public.List.where({ id: data.listId })
    .where((candidate) => candidate.board.some({ userId: data.userId }))
    .select('id', 'boardId')
    .first();

  if (!list) {
    throw new Error('Forbidden');
  }

  const targetBoard = await db.orm.public.Stack.where({
    id: data.targetBoardId,
    userId: data.userId,
  }).first();

  if (!targetBoard) {
    throw new Error('Invalid move');
  }

  const movedToNewBoard = list.boardId !== targetBoard.id;

  await db.transaction(async (tx) => {
    if (movedToNewBoard) {
      await tx.orm.public.List.where({
        id: data.listId,
        userId: data.userId,
      }).updateAndCount({ boardId: targetBoard.id });
      const sourceIds = await orderedListIds(tx, data.userId, list.boardId);
      await renumberLists(tx, data.userId, sourceIds);
    }

    const targetIds = withListAt(
      await orderedListIds(tx, data.userId, targetBoard.id),
      data.listId,
      data.targetIndex,
    );
    await renumberLists(tx, data.userId, targetIds);
  });
}

/** A board's list ids in display order. */
async function orderedListIds(
  tx: Transaction,
  userId: string,
  boardId: string,
) {
  const lists = await ownedBoardLists(tx.orm, userId, boardId)
    .orderBy([(list) => list.position.asc(), (list) => list.createdAt.asc()])
    .select('id')
    .all();
  return lists.map((list) => list.id);
}

/** `ids` with `listId` placed at `index`, dropping any existing entry first. */
function withListAt(ids: string[], listId: string, index: number) {
  const rest = ids.filter((id) => id !== listId);
  const clampedIndex = Math.min(Math.max(index, 0), rest.length);
  rest.splice(clampedIndex, 0, listId);
  return rest;
}

/** Persist `orderedIds` as contiguous 0-based positions. */
async function renumberLists(
  tx: Transaction,
  userId: string,
  orderedIds: string[],
) {
  for (let position = 0; position < orderedIds.length; position++) {
    await tx.orm.public.List.where({
      id: orderedIds[position],
      userId,
    }).updateAndCount({ position });
  }
}
