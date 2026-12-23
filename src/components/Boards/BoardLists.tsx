import { useSuspenseQuery } from '@tanstack/react-query';
import { Fragment, type ReactNode, Suspense } from 'react';
import { AddLists } from '~/components/Lists/AddList';
import { List } from '~/components/Lists/List';
import { ListSkeleton } from '~/components/Lists/ListSkeleton';
import { Draggable } from '~/components/shared/dnd/Draggable';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import { reorderDraggedList } from '~/services/lists/lists.cache';
import { listsQueryOptions } from '~/services/lists/lists.query';

export function BoardLists({ children }: { children?: ReactNode }) {
  const boardId = useCurrentBoardId();
  const { data: lists = [] } = useSuspenseQuery(listsQueryOptions(boardId));

  return (
    <Fragment>
      {lists?.map((list, index) => (
        <Draggable
          key={list.id}
          id={list.id}
          name={list.listTitle}
          type="list"
          index={index}
          group={boardId}
          onReorder={(fromIndex, toIndex) =>
            reorderDraggedList(boardId, fromIndex, toIndex)
          }
        >
          <Suspense fallback={<ListSkeleton key={list.id} />}>
            <List id={list.id} />
          </Suspense>
        </Draggable>
      ))}
      {boardId && <AddLists />}
      {children}
    </Fragment>
  );
}
