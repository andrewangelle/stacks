import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import {
  type BoardsPayload,
  findCard,
  findChecklist,
  patchCard,
  patchCardChecklists,
  patchChecklist,
  setBoardsCache,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import { boardsQueryOptions } from '~/services/boards/boards.query';
import { setCardChecklistExpanded } from '~/services/cards/cards.functions';
import type { SetCardChecklistExpandedArgs } from '~/services/cards/cards.schemas';
import { toCardChecklistView } from '~/services/checklists/checklists.cache';
import {
  createChecklist,
  deleteChecklist,
  updateChecklist,
} from '~/services/checklists/checklists.functions';
import type {
  CreateChecklistArgs,
  DeleteChecklistArgs,
  GetChecklistByIdArgs,
  GetChecklistsArgs,
  UpdateChecklistArgs,
} from '~/services/checklists/checklists.schemas';
import { insertOnce } from '~/utils/ordering';

const emptyChecklistView = toCardChecklistView({
  isChecklistsExpanded: false,
  expandedChecklistId: null,
  checklists: [],
});

export function checklistByIdQueryOptions(data: GetChecklistByIdArgs) {
  return {
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      return findChecklist(boards, data.checklistId);
    },
  };
}

export function checklistsQueryOptions(cardId: string) {
  return {
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      return findCard(boards, cardId)?.checklists ?? [];
    },
  };
}

export function useGetChecklist(data: GetChecklistByIdArgs) {
  return useSuspenseQuery(checklistByIdQueryOptions(data));
}

export function useGetChecklists(data: GetChecklistsArgs) {
  return useSuspenseQuery(checklistsQueryOptions(data.cardId));
}

export function useCreateChecklist() {
  const mutation = useMutation({
    mutationFn(data: CreateChecklistArgs) {
      return createChecklist({
        data,
      });
    },

    onSuccess(result, variables) {
      setBoardsCache(
        patchCardChecklists(variables.cardId, (checklists) =>
          insertOnce(checklists, { ...result, items: [] }),
        ),
      );
    },
  });

  return mutation.mutate;
}

export function useDeleteChecklist() {
  const mutation = useMutation({
    mutationFn(data: DeleteChecklistArgs) {
      return deleteChecklist({
        data,
      });
    },

    onSuccess(_result, variables) {
      setBoardsCache(
        patchCardChecklists(variables.cardId, (checklists) =>
          checklists.filter(
            (checklist) => checklist.id !== variables.checklistId,
          ),
        ),
      );
    },
  });

  return mutation.mutate;
}

export function useUpdateChecklist() {
  return useMutation({
    mutationFn(data: UpdateChecklistArgs) {
      return updateChecklist({
        data,
      });
    },

    onMutate(variables) {
      return writeOptimistically(
        patchChecklist(variables.checklistId, (checklist) => ({
          ...checklist,
          checklistTitle: variables.checklistTitle ?? checklist.checklistTitle,
          hideCheckedItems:
            variables.hideCheckedItems ?? checklist.hideCheckedItems,
          isExpanded: variables.isExpanded ?? checklist.isExpanded,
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
}

export function useGetCardTitleDetailsChecklists(data: GetChecklistsArgs) {
  return useSuspenseQuery({
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      const card = findCard(boards, data.cardId);
      const view = card ? toCardChecklistView(card) : emptyChecklistView;

      const checklistsWithIncompleteItems = view.checklists.filter(
        (checklist) => checklist.completedItems < checklist.totalItems,
      );

      return {
        isChecklistsExpanded: view.isChecklistsExpanded,
        expandedChecklistId: view.expandedChecklistId,
        completedItemsForCard: view.completedItemsForCard,
        totalItemsForCard: view.totalItemsForCard,
        checklists: checklistsWithIncompleteItems,
        isAllCompleted: view.completedItemsForCard === view.totalItemsForCard,
        hasMultiple: checklistsWithIncompleteItems.length > 1,
        singleChecklistId: checklistsWithIncompleteItems[0]?.id,
      };
    },
  });
}

export function useSetCardChecklistExpanded() {
  return useMutation({
    mutationFn(data: SetCardChecklistExpandedArgs) {
      return setCardChecklistExpanded({ data });
    },
    onMutate(variables) {
      return writeOptimistically(
        patchCard(variables.cardId, (card) => ({
          ...card,
          isChecklistsExpanded:
            variables.isChecklistsExpanded ?? card.isChecklistsExpanded,
          expandedChecklistId:
            variables.expandedChecklistId !== undefined
              ? variables.expandedChecklistId
              : card.expandedChecklistId,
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
}
