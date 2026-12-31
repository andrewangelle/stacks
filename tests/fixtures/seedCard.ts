import { db } from '~/db/prisma';
import { buildCard, buildList } from '~test/factories';
import { TEST_USER_ID } from '~test/mocks/constants';

export async function seedCard(data: {
  boardId: string;
  listId?: string;
  listTitle?: string;
  cardTitle?: string;
}) {
  const { cardTitle } = buildCard(data.cardTitle);

  // Append to an existing list when given a listId, so a list can hold several
  // cards; otherwise create a fresh list for this card.
  const list = data.listId
    ? await db.orm.public.List.where({ id: data.listId }).first()
    : await db.orm.public.List.create({
        listTitle: buildList(data.listTitle).listTitle,
        boardId: data.boardId,
        userId: TEST_USER_ID,
      });

  if (!list || list.userId !== TEST_USER_ID) {
    throw new Error('List not found for seed-card');
  }

  const { total: position } = await db.orm.public.Card.where({
    listId: list.id,
  }).aggregate((cards) => ({ total: cards.count() }));

  const card = await db.orm.public.Card.create({
    cardTitle,
    listId: list.id,
    userId: TEST_USER_ID,
    position,
  });

  return { list, card };
}
