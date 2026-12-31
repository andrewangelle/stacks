import type { User } from '@clerk/tanstack-react-start/server';
import { db } from '~/db/prisma';
import type { WithUserId } from '~/db/withUserId';
import type { SetCommentsVisibleArgs } from '~/services/user/user.schemas';

export async function upsertUser(claims: User): Promise<void> {
  const email =
    claims.emailAddresses[0].emailAddress ?? `user-${claims.id}@local.invalid`;

  await db.orm.public.User.upsert({
    create: { id: claims.id, email },
    update: { email },
  });
}

export async function isUserPersisted(id: string) {
  return db.orm.public.User.where({ id }).firstOrThrow();
}

export async function getUserPreferencesQuery({ userId }: WithUserId<object>) {
  const user = await db.orm.public.User.where({ id: userId })
    .select('commentsVisible')
    .first();

  return { commentsVisible: user?.commentsVisible ?? true };
}

export async function setCommentsVisibleQuery({
  userId,
  commentsVisible,
}: WithUserId<SetCommentsVisibleArgs>) {
  const user = await db.orm.public.User.where({ id: userId })
    .select('commentsVisible')
    .updateFirst({ commentsVisible });

  if (!user) {
    throw new Error('User Not found');
  }

  return user;
}
