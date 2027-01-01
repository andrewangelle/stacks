import { db } from '~/db/prisma';
import type { WithUserId } from '~/db/withUserId';
import type {
  CreateBoardArgs,
  DeleteBoardArgs,
  GetBoardByIdArgs,
  UpdateBoardArgs,
} from '~/services/boards/boards.schemas';

export function getBoardColorQuery(data: WithUserId<GetBoardByIdArgs>) {
  return db.orm.public.Stack.where({ userId: data.userId })
    .where((board) => board.id.like(`${data.boardId}%`))
    .select('boardColor')
    .first();
}

/**
 * Load the user's whole workspace — boards, lists, cards, and checklists with
 * their items — as one joined query, so the boards, board, and card screens all
 * render without further fetches. Every relation arrives sorted the way its
 * screen renders it; nothing downstream re-sorts or regroups.
 *
 * Card activity is deliberately absent: it grows with a card's history rather
 * than its current state, so only the comment count the card front renders is
 * joined here. The entries themselves load per card — see activity.query.ts.
 */
export function getBoardsQuery(data: { userId: string }) {
  return db.orm.public.Stack.where({ userId: data.userId })
    .orderBy((board) => board.createdAt.asc())
    .include('lists', (lists) =>
      lists
        .orderBy([
          (list) => list.position.asc(),
          (list) => list.createdAt.asc(),
        ])
        .include('cards', (cards) =>
          cards
            .orderBy([
              (card) => card.position.asc(),
              (card) => card.createdAt.asc(),
            ])
            .include('checklists', (checklists) =>
              checklists
                .orderBy([
                  (checklist) => checklist.position.asc(),
                  (checklist) => checklist.createdAt.asc(),
                ])
                .include('items', (items) =>
                  items.orderBy([
                    (item) => item.position.asc(),
                    (item) => item.createdAt.asc(),
                  ]),
                ),
            )
            .include('activities', (activities) =>
              activities.combine({
                comments: activities.where({ type: 'comment' }).count(),
              }),
            ),
        ),
    )
    .all();
}

export function createBoardQuery(data: WithUserId<CreateBoardArgs>) {
  return db.orm.public.Stack.create({
    userId: data.userId,
    boardTitle: data.boardTitle,
    boardColor: data.boardColor,
  });
}

export async function updateBoardQuery(data: WithUserId<UpdateBoardArgs>) {
  const patch: { boardTitle?: string; boardColor?: string } = {};

  if (data.boardTitle !== undefined) {
    patch.boardTitle = data.boardTitle;
  }

  if (data.boardColor !== undefined) {
    patch.boardColor = data.boardColor;
  }

  const board = await db.orm.public.Stack.where({
    id: data.boardId,
    userId: data.userId,
  }).updateFirst(patch);

  if (!board) {
    throw new Error('Board Not found');
  }

  return board;
}

export async function deleteBoardQuery(data: WithUserId<DeleteBoardArgs>) {
  const board = await db.orm.public.Stack.where({ userId: data.userId })
    .where((board) => board.id.like(`${data.boardId}%`))
    .first();

  if (!board) {
    throw new Error('Board Not found');
  }

  await db.orm.public.Stack.where({ id: board.id }).deleteFirst();

  return board;
}
