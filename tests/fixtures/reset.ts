import { faker } from '@faker-js/faker';
import { all } from '@prisma/orm-postgres/orm-client';
import { db } from '~/db/prisma';
import { TEST_USER_EMAIL, TEST_USER_ID } from '~test/mocks/constants';

export async function resetDB(seed = 42) {
  faker.seed(seed);

  // Delete children before parents so the FK constraints are satisfied without
  // relying on cascade ordering.
  await db.transaction(async (tx) => {
    await tx.orm.public.Activity.where(all()).deleteAll();
    await tx.orm.public.ChecklistItem.where(all()).deleteAll();
    await tx.orm.public.Checklist.where(all()).deleteAll();
    await tx.orm.public.Card.where(all()).deleteAll();
    await tx.orm.public.List.where(all()).deleteAll();
    await tx.orm.public.Stack.where(all()).deleteAll();
    await tx.orm.public.User.where(all()).deleteAll();
  });

  await db.orm.public.User.create({
    id: TEST_USER_ID,
    email: TEST_USER_EMAIL,
  });
}
