import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { CompositeComponent } from '@tanstack/react-start/rsc';
import { Suspense } from 'react';
import { BoardHeaderFallback } from '~/components/Boards/Board.styled';
import { BoardLists } from '~/components/Boards/BoardLists';
import type { BoardBackground } from '~/components/Boards/Boards.styled';
import { DisplayMenu } from '~/components/DisplayMenu/DisplayMenu';
import { ListSkeleton } from '~/components/Lists/ListSkeleton';
import { BoardHeader } from '~/components/Nav/BoardHeader';
import { NavBarContainer } from '~/components/Nav/Nav.styled';
import { UserNavContent } from '~/components/Nav/UserNavContent';
import { getBoardPageServer } from '~/components/server/Board.functions';
import {
  getBoardHeaderServer,
  getNavBarServer,
} from '~/components/server/Nav.functions';
import { BoardPageScrollRefProvider } from '~/hooks/useBoardPageScrollRef';
import { getBoardColor } from '~/services/boards/boards.functions';
import { userPreferencesQueryOptions } from '~/services/user/user.query';

export const Route = createFileRoute('/board/$id')({
  async loader({ context, params }) {
    if (!context.userId) {
      context.queryClient.clear();
      throw redirect({ to: '/auth/sign-in' });
    }

    if (!context.isMobile) {
      await context.queryClient.query({
        ...userPreferencesQueryOptions,
        staleTime: 'static',
      });
    }

    const [boardColor, NavBarServer, BoardPageServer, BoardHeaderServer] =
      await Promise.all([
        getBoardColor({
          data: { boardId: params.id },
        }),
        getNavBarServer({
          data: { boardId: params.id },
        }),
        getBoardPageServer({
          data: { boardId: params.id },
        }),
        getBoardHeaderServer({
          data: { boardId: params.id },
        }),
      ]);

    return {
      boardId: params.id,
      boardColor: boardColor ?? 'blue',
      NavBarServer,
      BoardPageServer,
      BoardHeaderServer,
    };
  },

  component: function BoardRoute() {
    const { BoardPageServer, NavBarServer, BoardHeaderServer, boardColor } =
      Route.useLoaderData();
    return (
      <>
        <NavBarContainer>
          <CompositeComponent src={NavBarServer.src}>
            <UserNavContent />
          </CompositeComponent>

          <CompositeComponent src={BoardHeaderServer.src}>
            <Suspense
              fallback={
                <BoardHeaderFallback
                  $background={boardColor as BoardBackground}
                />
              }
            >
              <BoardHeader />
            </Suspense>
          </CompositeComponent>
        </NavBarContainer>

        <CompositeComponent src={BoardPageServer.src}>
          <BoardPageScrollRefProvider>
            <Suspense
              fallback={
                <BoardPageListsSkeleton data-testid="BoardPageListsSkeleton" />
              }
            >
              <BoardLists>
                <Outlet />
              </BoardLists>
            </Suspense>
          </BoardPageScrollRefProvider>
        </CompositeComponent>

        <DisplayMenu />
      </>
    );
  },
});

function BoardPageListsSkeleton() {
  return ['list1', 'list2', 'list3'].map((list) => <ListSkeleton key={list} />);
}
