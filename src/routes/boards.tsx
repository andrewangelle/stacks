import { noop } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { CompositeComponent } from '@tanstack/react-start/rsc';
import { Suspense } from 'react';
import { BoardListFallback } from '~/components/Boards/BoardListFallback';
import { Boards } from '~/components/Boards/Boards';
import { BoardsContainer } from '~/components/Boards/Boards.styled';
import { NavBarContainer } from '~/components/Nav/Nav.styled';
import { NavBarFallback } from '~/components/Nav/NavBarClient';
import { UserNavContent } from '~/components/Nav/UserNavContent';
import { getBoardsServer } from '~/components/server/Boards.functions';
import { getNavBarServer } from '~/components/server/Nav.functions';
import { useIsMobile } from '~/hooks/useIsMobile';
import { boardsQueryOptions } from '~/services/boards/boards.query';

export const Route = createFileRoute('/boards')({
  async loader({ context }) {
    if (!context.userId) {
      context.queryClient.clear();
      throw redirect({ to: '/auth/sign-in' });
    }

    const boards = context.queryClient.query(boardsQueryOptions).catch(noop);

    const loaderData = {
      BoardsServer: await getBoardsServer({
        data: { isMobile: context.isMobile },
      }),
      NavBarServer: await getNavBarServer(),
    };

    await boards;

    return loaderData;
  },

  pendingComponent: function BoardsPending() {
    const isMobile = useIsMobile();
    return (
      <>
        <NavBarFallback />
        <BoardsContainer $isMobile={isMobile}>
          <BoardListFallback />
        </BoardsContainer>
      </>
    );
  },

  component: function BoardsRoute() {
    const { BoardsServer, NavBarServer } = Route.useLoaderData();
    return (
      <>
        <NavBarContainer>
          <CompositeComponent src={NavBarServer.src}>
            <UserNavContent />
          </CompositeComponent>
        </NavBarContainer>

        <CompositeComponent src={BoardsServer.src}>
          <Suspense fallback={<BoardListFallback />}>
            <Boards />
          </Suspense>
        </CompositeComponent>
      </>
    );
  },
});
