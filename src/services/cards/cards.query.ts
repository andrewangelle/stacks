import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { invalidateActivitiesCache } from '~/services/activity/activity.cache';
import {
  type BoardsPayload,
  type CardPayload,
  findCard,
  invalidateBoardsCache,
  patchCard,
  patchListCards,
  removeCard,
  setBoardsCache,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import { boardsQueryOptions } from '~/services/boards/boards.query';
import {
  createCard,
  deleteCard,
  moveCard,
  setCardDescriptionExpanded,
  updateCard,
} from '~/services/cards/cards.functions';
import type {
  CreateCardArgs,
  DeleteCardArgs,
  MoveCardArgs,
  SetCardDescriptionExpandedArgs,
  UpdateCardArgs,
} from '~/services/cards/cards.schemas';
import { toListCardItem } from '~/services/lists/lists.query';
import { insertOnce } from '~/utils/ordering';

export function cardByIdQueryOptions(cardId: string) {
  return {
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      return findCard(boards, cardId);
    },
  };
}

export function useGetCardById(args: { id: string }) {
  return useSuspenseQuery(cardByIdQueryOptions(args.id));
}

export function useGetCard(args: { id: string }) {
  return useSuspenseQuery({
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      const card = findCard(boards, args.id);
      return card
        ? { ...toListCardItem(card), listId: card.listId }
        : undefined;
    },
  });
}

export function useSetDescriptionExpanded() {
  const mutation = useMutation({
    mutationFn(data: SetCardDescriptionExpandedArgs) {
      return setCardDescriptionExpanded({ data });
    },

    onMutate(variables) {
      return writeOptimistically(
        patchCard(variables.cardId, (card) => ({
          ...card,
          isDescriptionExpanded: variables.isDescriptionExpanded,
        })),
      );
    },

    onSuccess(_result, _variables, write) {
      write.commit();
    },

    onError(_error, _variables, write) {
      write?.rollback();
    },
  });

  return mutation.mutate;
}

export function useCreateCard({
  onCreated,
}: {
  onCreated: (card: CardPayload) => void;
}) {
  return useMutation({
    mutationFn({ cardTitle, listId, position }: CreateCardArgs) {
      return createCard({ data: { cardTitle, listId, position } });
    },

    onSuccess(result, variables) {
      const newCard = {
        ...result,
        checklists: [],
        activities: { comments: 0 },
      } as CardPayload;

      setBoardsCache(
        patchListCards(variables.listId, (cards) =>
          insertOnce(cards, newCard, variables.position),
        ),
      );

      onCreated(newCard);
    },
  });
}

export function useUpdateCard() {
  const mutation = useMutation({
    mutationFn(data: UpdateCardArgs) {
      return updateCard({
        data,
      });
    },

    onMutate(variables) {
      return writeOptimistically(
        patchCard(variables.cardId, (card) => ({
          ...card,
          cardTitle: variables.cardTitle ?? card.cardTitle,
          cardDescription: variables.cardDescription ?? card.cardDescription,
          isCompleted: variables.isCompleted ?? card.isCompleted,
        })),
      );
    },

    onSuccess(_result, _variables, write) {
      write.commit();
    },

    onError(_error, _variables, write) {
      write?.rollback();
    },
  });

  return mutation.mutate;
}

type MoveCardMutationArgs = MoveCardArgs & {
  sourceBoardId: string;
  targetBoardId: string;
};

export function useMoveCardMutation() {
  return useMutation({
    mutationFn({
      sourceBoardId: _sourceBoardId,
      targetBoardId: _targetBoardId,
      ...data
    }: MoveCardMutationArgs) {
      return moveCard({ data });
    },
    onSuccess(_result, variables) {
      invalidateBoardsCache();
      invalidateActivitiesCache(variables.cardId);
    },
  });
}

export function useDeleteCard() {
  const mutation = useMutation({
    mutationFn(data: DeleteCardArgs) {
      return deleteCard({ data });
    },
    onSuccess(_result, variables) {
      setBoardsCache(removeCard(variables.cardId));
    },
  });

  return mutation.mutate;
}
