import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '~/middleware/auth';
import {
  CreateCardSchema,
  DeleteCardSchema,
  GetCardByIdSchema,
  MoveCardSchema,
  ReorderCardsSchema,
  SetCardActivityDetailsSchema,
  SetCardChecklistExpandedSchema,
  SetCardDescriptionExpandedSchema,
  UpdateCardSchema,
} from '~/services/cards/cards.schemas';
import {
  createCardQuery,
  deleteCardQuery,
  getBoardIdByCardIdQuery,
  moveCardQuery,
  reorderCardsQuery,
  setCardActivityDetailsQuery,
  setCardChecklistExpandedQuery,
  setCardDescriptionExpandedQuery,
  updateCardQuery,
} from '~/services/cards/cards.server';

export const getBoardIdByCardId = createServerFn({ method: 'GET' })
  .validator(GetCardByIdSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    getBoardIdByCardIdQuery({ ...data, userId: context.uid }),
  );

export const createCard = createServerFn({ method: 'POST' })
  .validator(CreateCardSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    createCardQuery({ ...data, userId: context.uid }),
  );

export const updateCard = createServerFn({ method: 'POST' })
  .validator(UpdateCardSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    updateCardQuery({ ...data, userId: context.uid }),
  );

export const setCardChecklistExpanded = createServerFn({ method: 'POST' })
  .validator(SetCardChecklistExpandedSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    setCardChecklistExpandedQuery({ ...data, userId: context.uid }),
  );

export const setCardActivityDetails = createServerFn({ method: 'POST' })
  .validator(SetCardActivityDetailsSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    setCardActivityDetailsQuery({ ...data, userId: context.uid }),
  );

export const setCardDescriptionExpanded = createServerFn({ method: 'POST' })
  .validator(SetCardDescriptionExpandedSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    setCardDescriptionExpandedQuery({ ...data, userId: context.uid }),
  );

export const deleteCard = createServerFn({ method: 'POST' })
  .validator(DeleteCardSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    deleteCardQuery({ ...data, userId: context.uid }),
  );

export const reorderCards = createServerFn({ method: 'POST' })
  .validator(ReorderCardsSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    reorderCardsQuery({ ...data, userId: context.uid }),
  );

export const moveCard = createServerFn({ method: 'POST' })
  .validator(MoveCardSchema)
  .middleware([authMiddleware])
  .handler(async ({ data, context }) =>
    moveCardQuery({ ...data, userId: context.uid }),
  );
