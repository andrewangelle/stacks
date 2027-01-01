import { useMutation, useQuery } from '@tanstack/react-query';
import type { ChecklistItem } from '~/db/prisma';
import {
  type BoardsPayload,
  findChecklist,
  patchChecklistItem,
  patchChecklistItems,
  removeChecklistItem,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import { boardsQueryOptions } from '~/services/boards/boards.query';
import {
  createChecklistItem,
  deleteChecklistItem,
  updateChecklistItem,
} from '~/services/checklistItems/checklistItems.functions';
import type {
  CreateChecklistItemArgs,
  DeleteChecklistItemArgs,
  GetChecklistItemByIdArgs,
  GetChecklistItemsArgs,
  UpdateChecklistItemArgs,
} from '~/services/checklistItems/checklistItems.schemas';
import { insertOnce } from '~/utils/ordering';

export function useGetChecklistItem(data: GetChecklistItemByIdArgs) {
  return useQuery({
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      return findChecklist(boards, data.checklistId)?.items.find(
        (item) => item.id === data.itemId,
      );
    },
  });
}

export function useGetChecklistItems(data: GetChecklistItemsArgs) {
  return useQuery({
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      return findChecklist(boards, data.checklistId)?.items ?? [];
    },
  });
}

let placeholderCount = 0;

export function useCreateChecklistItem() {
  const mutation = useMutation({
    mutationFn(data: CreateChecklistItemArgs) {
      return createChecklistItem({
        data,
      });
    },

    onMutate(variables) {
      placeholderCount += 1;

      const placeholder = {
        ...variables,
        id: `placeholder-${placeholderCount}`,
      } as ChecklistItem;

      return writeOptimistically(
        patchChecklistItems(variables.checklistId, (items) =>
          insertOnce(items, placeholder),
        ),
      );
    },

    onSuccess(result, variables, write) {
      write.commit(
        patchChecklistItems(variables.checklistId, (items) =>
          insertOnce(items, result),
        ),
      );
    },

    onError(_error, _variables, write) {
      write?.rollback();
    },
  });

  return mutation.mutate;
}

export function useUpdateChecklistItem() {
  return useMutation({
    mutationFn(data: UpdateChecklistItemArgs) {
      return updateChecklistItem({
        data,
      });
    },

    onMutate(variables) {
      return writeOptimistically(
        patchChecklistItem(variables.itemId, (item) => ({
          ...item,
          ...variables,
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

export function useDeleteChecklistItem() {
  const mutation = useMutation({
    mutationFn(data: DeleteChecklistItemArgs) {
      return deleteChecklistItem({
        data,
      });
    },

    onMutate(variables) {
      return writeOptimistically(removeChecklistItem(variables.itemId));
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
