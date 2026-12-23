import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '~/middleware/auth';
import {
  CreateChecklistSchema,
  DeleteChecklistSchema,
  ReorderChecklistsSchema,
  UpdateChecklistSchema,
} from '~/services/checklists/checklists.schemas';
import {
  createChecklistQuery,
  deleteChecklistQuery,
  reorderChecklistsQuery,
  updateChecklistQuery,
} from '~/services/checklists/checklists.server';

export const createChecklist = createServerFn({ method: 'POST' })
  .validator(CreateChecklistSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    createChecklistQuery({ ...data, userId: context.uid }),
  );

export const deleteChecklist = createServerFn({ method: 'POST' })
  .validator(DeleteChecklistSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    deleteChecklistQuery({ ...data, userId: context.uid }),
  );

export const updateChecklist = createServerFn({ method: 'POST' })
  .validator(UpdateChecklistSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    updateChecklistQuery({ ...data, userId: context.uid }),
  );

export const reorderChecklists = createServerFn({ method: 'POST' })
  .validator(ReorderChecklistsSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    reorderChecklistsQuery({ ...data, userId: context.uid }),
  );
