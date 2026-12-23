import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '~/middleware/auth';
import {
  CreateBoardSchema,
  DeleteBoardSchema,
  GetBoardByIdSchema,
  UpdateBoardSchema,
} from '~/services/boards/boards.schemas';
import {
  createBoardQuery,
  deleteBoardQuery,
  getBoardColorQuery,
  getBoardsQuery,
  updateBoardQuery,
} from '~/services/boards/boards.server';

export const getBoards = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => getBoardsQuery({ userId: context.uid }));

export const createBoard = createServerFn({ method: 'POST' })
  .validator(CreateBoardSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    createBoardQuery({ ...data, userId: context.uid }),
  );

export const getBoardColor = createServerFn({ method: 'GET' })
  .validator(GetBoardByIdSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    getBoardColorQuery({ ...data, userId: context.uid }),
  );

export const updateBoard = createServerFn({ method: 'POST' })
  .validator(UpdateBoardSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    updateBoardQuery({ ...data, userId: context.uid }),
  );

export const deleteBoard = createServerFn({ method: 'POST' })
  .validator(DeleteBoardSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    deleteBoardQuery({ ...data, userId: context.uid }),
  );
