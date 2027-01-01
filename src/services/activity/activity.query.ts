import {
  useInfiniteQuery,
  useMutation,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from '@tanstack/react-query';
import {
  type ActivitiesPage,
  type ActivitiesPayload,
  activitiesQueryKey,
  findActivity,
  flattenActivities,
  patchActivities,
  prependActivity,
  restoreActivity,
  selectFirstActivity,
} from '~/services/activity/activity.cache';
import {
  createActivity,
  deleteActivity,
  getActivities,
  updateActivity,
} from '~/services/activity/activity.functions';
import type {
  CreateActivityArgs,
  DeleteActivityArgs,
  GetActivityArgs,
  GetActivityByIdArgs,
  UpdateActivityArgs,
} from '~/services/activity/activity.schemas';
import {
  type BoardsPayload,
  findCard,
  patchCard,
  patchCardCommentsCount,
  setBoardsCache,
  writeOptimistically,
} from '~/services/boards/boards.cache';
import { boardsQueryOptions } from '~/services/boards/boards.query';
import { setCardActivityDetails } from '~/services/cards/cards.functions';
import type { SetCardActivityDetailsArgs } from '~/services/cards/cards.schemas';

/**
 * One paginated cache entry per card backs every read below. The type filters
 * are applied to the pages already loaded rather than pushed into the query,
 * so a card keeps a single cursor to advance and a single cache to patch —
 * scrolling the panel is what deepens the comments view too.
 */
export function activitiesQueryOptions(cardId: string) {
  return {
    queryKey: activitiesQueryKey(cardId),
    queryFn({ pageParam }: { pageParam: string | null }) {
      return getActivities({ data: { cardId, cursor: pageParam } });
    },
    initialPageParam: null as string | null,
    getNextPageParam(lastPage: ActivitiesPage) {
      return lastPage.nextCursor;
    },
    enabled: cardId !== '',
  };
}

export function useGetActivity(data: GetActivityArgs) {
  return useSuspenseInfiniteQuery({
    ...activitiesQueryOptions(data.cardId),
    select: flattenActivities,
  });
}

export function useGetActivityFeed(data: GetActivityArgs) {
  return useInfiniteQuery({
    ...activitiesQueryOptions(data.cardId),
    select(activities: ActivitiesPayload) {
      return flattenActivities(activities).filter(
        (item) => item.type === 'feed',
      );
    },
  });
}

export function useGetComments(data: GetActivityArgs) {
  return useInfiniteQuery({
    ...activitiesQueryOptions(data.cardId),
    select(activities: ActivitiesPayload) {
      return flattenActivities(activities).filter(
        (item) => item.type === 'comment',
      );
    },
  });
}

/** The card's oldest entry, which the panel pins in both details views. */
export function useGetFirstActivity(data: GetActivityArgs) {
  return useInfiniteQuery({
    ...activitiesQueryOptions(data.cardId),
    select: selectFirstActivity,
  });
}

export function useGetActivityById(
  data: GetActivityByIdArgs & GetActivityArgs,
) {
  return useInfiniteQuery({
    ...activitiesQueryOptions(data.cardId),
    select(activities: ActivitiesPayload) {
      const entry = flattenActivities(activities).find(
        (item) => item.id === data.activityId,
      );

      if (entry) {
        return entry;
      }

      // The pinned first entry renders before the pages have been scrolled back
      // to the page that holds it, so it has to be findable on its own.
      const firstEntry = selectFirstActivity(activities);

      return firstEntry?.id === data.activityId ? firstEntry : undefined;
    },
  });
}

/**
 * Whether the panel lists the whole feed or comments only. It is a property of
 * the card rather than of the session, so it lives on the card in the boards
 * tree and survives a reload — see `useSetShowActivityDetails`.
 */
export function useGetShowActivityDetails(data: GetActivityArgs) {
  return useSuspenseQuery({
    ...boardsQueryOptions,
    select(boards: BoardsPayload) {
      return findCard(boards, data.cardId)?.showActivityDetails ?? true;
    },
  });
}

export function useSetShowActivityDetails() {
  const mutation = useMutation({
    mutationFn(data: SetCardActivityDetailsArgs) {
      return setCardActivityDetails({ data });
    },

    onMutate(variables) {
      return writeOptimistically(
        patchCard(variables.cardId, (card) => ({
          ...card,
          showActivityDetails: variables.showActivityDetails,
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

export function useCreateActivity() {
  const mutation = useMutation({
    mutationFn(data: CreateActivityArgs) {
      return createActivity({ data });
    },

    onSuccess(result, variables) {
      prependActivity(variables.cardId, result);

      if (result.type === 'comment') {
        setBoardsCache(patchCardCommentsCount(variables.cardId, 1));
      }
    },
  });

  return mutation.mutate;
}

export function useUpdateActivity() {
  const mutation = useMutation({
    mutationFn(data: UpdateActivityArgs) {
      return updateActivity({
        data,
      });
    },

    onMutate(variables) {
      const previous = findActivity(variables.cardId, variables.activityId);

      patchActivities(variables.cardId, (activities) =>
        activities.map((item) =>
          item.id === variables.activityId
            ? { ...item, content: variables.content }
            : item,
        ),
      );

      return { previous };
    },

    onError(_error, variables, context) {
      const previous = context?.previous;

      if (previous) {
        patchActivities(variables.cardId, (activities) =>
          activities.map((item) =>
            item.id === previous.id && item.content === variables.content
              ? { ...item, content: previous.content }
              : item,
          ),
        );
      }
    },
  });

  return mutation.mutate;
}

export function useDeleteActivity() {
  const mutation = useMutation({
    mutationFn(data: DeleteActivityArgs) {
      return deleteActivity({ data });
    },

    onMutate(variables) {
      const deleted = findActivity(variables.cardId, variables.activityId);

      patchActivities(variables.cardId, (activities) =>
        activities.filter((item) => item.id !== variables.activityId),
      );

      const countWrite =
        deleted?.type === 'comment'
          ? writeOptimistically(patchCardCommentsCount(variables.cardId, -1))
          : undefined;

      return { deleted, countWrite };
    },

    onSuccess(_result, _variables, { countWrite }) {
      countWrite?.commit();
    },

    onError(_error, variables, context) {
      if (context?.deleted) {
        restoreActivity(variables.cardId, context.deleted);
      }

      context?.countWrite?.rollback();
    },
  });

  return mutation.mutate;
}
