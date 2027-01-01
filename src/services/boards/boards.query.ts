import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import {
  type BoardsPayload,
  boardIdMatches,
  boardsQueryKey,
  findBoard,
  patchBoard,
  setBoardsCache,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import {
  createBoard,
  deleteBoard,
  getBoards,
  updateBoard,
} from '~/services/boards/boards.functions';
import type {
  CreateBoardArgs,
  DeleteBoardArgs,
  UpdateBoardArgs,
} from '~/services/boards/boards.schemas';
import { insertOnce } from '~/utils/ordering';

export const boardsQueryOptions = {
  queryKey: boardsQueryKey,
  queryFn() {
    return getBoards();
  },
};

export function useGetBoards() {
  return useSuspenseQuery(boardsQueryOptions);
}

export function boardByIdQueryOptions(boardId: string) {
  return {
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      return findBoard(boards, boardId);
    },
  };
}

export function useGetBoard() {
  const boardId = useCurrentBoardId();
  return useSuspenseQuery(boardByIdQueryOptions(boardId));
}

export function useGetBoardById({ id }: { id: string }) {
  return useSuspenseQuery(boardByIdQueryOptions(id));
}

export function useCreateBoard() {
  const mutation = useMutation({
    mutationFn(data: CreateBoardArgs) {
      return createBoard({
        data,
      });
    },

    onSuccess(result) {
      if (result) {
        setBoardsCache((boards) =>
          insertOnce(boards, { ...result, lists: [] }),
        );
      }
    },
  });

  return mutation.mutate;
}

export function useUpdateBoard() {
  const mutation = useMutation({
    mutationFn({ boardId, boardTitle, boardColor }: UpdateBoardArgs) {
      return updateBoard({
        data: { boardId, boardTitle, boardColor },
      });
    },

    onMutate(variables) {
      return writeOptimistically(
        patchBoard(variables.boardId, (board) => ({
          ...board,
          boardTitle: variables.boardTitle ?? board.boardTitle,
          boardColor: variables.boardColor ?? board.boardColor,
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

export function useDeleteBoard() {
  const mutation = useMutation({
    mutationFn(data: DeleteBoardArgs) {
      return deleteBoard({ data });
    },

    onMutate(variables) {
      return writeOptimistically((boards) =>
        boards.filter((board) => !boardIdMatches(board, variables.boardId)),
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
