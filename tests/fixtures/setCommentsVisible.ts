import { db } from '~/db/prisma';
import { TEST_USER_ID } from '~test/mocks/constants';

export async function setCommentsVisible(data: { commentsVisible: boolean }) {
  const user = await db.orm.public.User.where({ id: TEST_USER_ID })
    .select('commentsVisible')
    .updateFirst({ commentsVisible: data.commentsVisible });

  if (!user) {
    throw new Error('Test user not found');
  }

  return user;
}
