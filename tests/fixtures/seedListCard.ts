import { type Checklist, type ChecklistItem, db } from '~/db/prisma';
import { buildCard, buildList } from '~test/factories';
import { TEST_USER_ID } from '~test/mocks/constants';

type ChecklistSeed = {
  title: string;
  items: string[];
};

export async function seedListCard(data: {
  boardId: string;
  listTitle?: string;
  cardTitle?: string;
  checklists: ChecklistSeed[];
}) {
  const { listTitle } = buildList(data.listTitle);
  const { cardTitle } = buildCard(data.cardTitle);

  const list = await db.orm.public.List.create({
    listTitle,
    boardId: data.boardId,
    userId: TEST_USER_ID,
  });

  const card = await db.orm.public.Card.create({
    cardTitle,
    listId: list.id,
    userId: TEST_USER_ID,
  });

  const checklists: Checklist[] = [];
  const checklistItems: ChecklistItem[] = [];

  for (const [checklistIndex, checklistSeed] of data.checklists.entries()) {
    const checklist = await db.orm.public.Checklist.create({
      checklistTitle: checklistSeed.title,
      cardId: card.id,
      listId: list.id,
      userId: TEST_USER_ID,
      position: checklistIndex,
    });

    checklists.push(checklist);

    for (const [itemIndex, label] of checklistSeed.items.entries()) {
      const item = await db.orm.public.ChecklistItem.create({
        label,
        cardId: card.id,
        checklistId: checklist.id,
        listId: list.id,
        userId: TEST_USER_ID,
        position: itemIndex,
      });

      checklistItems.push(item);
    }
  }

  return { list, card, checklists, checklistItems };
}
