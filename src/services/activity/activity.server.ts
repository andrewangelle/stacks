import { type Activity, db } from '~/db/prisma';
import type { WithUserId } from '~/db/withUserId';
import type {
  CreateActivityArgs,
  DeleteActivityArgs,
  GetActivityArgs,
  UpdateActivityArgs,
} from '~/services/activity/activity.schemas';

export const ACTIVITY_PAGE_SIZE = 10;

export async function getActivitiesQuery(data: WithUserId<GetActivityArgs>) {
  const cardActivities = db.orm.public.Activity.where({
    cardId: data.cardId,
    userId: data.userId,
  });

  const newestFirst = cardActivities
    .orderBy([
      (activity) => activity.createdAt.desc(),
      (activity) => activity.id.desc(),
    ])
    .limit(ACTIVITY_PAGE_SIZE);

  if (data.cursor) {
    const cursorEntry = await cardActivities
      .where({ id: data.cursor })
      .select('id', 'createdAt')
      .first();

    if (!cursorEntry) {
      return toActivityPage([], null);
    }

    return toActivityPage(await newestFirst.cursor(cursorEntry).all(), null);
  }

  // The panel pins the card's oldest entry — the one recording its creation —
  // to the bottom of the list in every view, so it has to arrive before the
  // pages have been scrolled all the way back to it. Only the first page
  // carries it; later pages inherit it from the cache.
  const [items, firstEntry] = await Promise.all([
    newestFirst.all(),
    cardActivities
      .orderBy([
        (activity) => activity.createdAt.asc(),
        (activity) => activity.id.asc(),
      ])
      .first(),
  ]);

  return toActivityPage(items, firstEntry);
}

function toActivityPage(items: Activity[], firstEntry: Activity | null) {
  const lastItem = items[items.length - 1];

  return {
    items,
    firstEntry,
    nextCursor: items.length === ACTIVITY_PAGE_SIZE ? lastItem.id : null,
  };
}

export async function createActivityQuery(
  data: WithUserId<CreateActivityArgs>,
) {
  const board = await db.orm.public.Stack.where({
    id: data.boardId,
    userId: data.userId,
  }).first();

  if (!board) {
    throw new Error('Forbidden');
  }

  const result = await db.orm.public.Activity.create({
    ...data,
    userId: data.userId,
  });

  return result;
}

export async function updateActivityQuery(
  data: WithUserId<UpdateActivityArgs>,
) {
  const count = await db.orm.public.Activity.where({
    id: data.activityId,
    userId: data.userId,
  }).updateAndCount({ content: data.content });

  return { count };
}

export async function deleteActivityQuery(
  data: WithUserId<DeleteActivityArgs>,
) {
  const activity = await db.orm.public.Activity.where({
    id: data.activityId,
    userId: data.userId,
  }).deleteFirst();

  if (!activity) {
    throw new Error('Activity Not found');
  }

  return activity;
}
