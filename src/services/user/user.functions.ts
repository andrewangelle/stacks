import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '~/middleware/auth';
import { SetCommentsVisibleSchema } from '~/services/user/user.schemas';
import {
  getUserPreferencesQuery,
  setCommentsVisibleQuery,
} from '~/services/user/user.server';

export const getUserPreferences = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) =>
    getUserPreferencesQuery({ userId: context.uid }),
  );

export const setCommentsVisible = createServerFn({ method: 'POST' })
  .validator(SetCommentsVisibleSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    setCommentsVisibleQuery({ ...data, userId: context.uid }),
  );
