import { createFileRoute, redirect } from '@tanstack/react-router';
import { CompositeComponent } from '@tanstack/react-start/rsc';
import { Suspense } from 'react';
import { BoardListsFallback } from '~/components/Boards/Board.styled';
import { BoardLists } from '~/components/Boards/BoardLists';
import { Card } from '~/components/Cards/Card';
import { CardFallback } from '~/components/Cards/CardFallback';
import { BoardHeader } from '~/components/Nav/BoardHeader';
import { NavBarContainer } from '~/components/Nav/Nav.styled';
import { UserNavContent } from '~/components/Nav/UserNavContent';
import { getBoardPageServer } from '~/components/server/Board.functions';
import {
  getBoardHeaderServer,
  getNavBarServer,
} from '~/components/server/Nav.functions';
import { BoardPageScrollRefProvider } from '~/hooks/useBoardPageScrollRef';
import { boardsQueryOptions } from '~/services/boards/boards.query';
import { getBoardIdByCardId } from '~/services/cards/cards.functions';
import { userPreferencesQueryOptions } from '~/services/user/user.query';

export const Route = createFileRoute('/card/$cardId')({
  async loader({ context, params }) {
    if (!context.userId) {
      context.queryClient.clear();
      throw redirect({ to: '/auth/sign-in' });
    }

    await context.queryClient.query({
      ...boardsQueryOptions,
      staleTime: 'static',
    });

    if (!context.isMobile) {
      await context.queryClient.query({
        ...userPreferencesQueryOptions,
        staleTime: 'static',
      });
    }

    const cardQuery = await getBoardIdByCardId({
      data: { cardId: params.cardId },
    });

    if (!cardQuery) {
      throw redirect({ to: '/boards' });
    }

    const [NavBarServer, BoardHeaderServer, BoardPageServer] =
      await Promise.all([
        getNavBarServer({
          data: { boardId: cardQuery.boardId },
        }),
        getBoardHeaderServer({
          data: { boardId: cardQuery.boardId },
        }),
        context.isMobile
          ? null
          : await getBoardPageServer({ data: { boardId: cardQuery.boardId } }),
      ]);
    return {
      boardId: cardQuery.boardId,
      cardId: cardQuery.cardId,
      boardColor: cardQuery.boardColor,
      isMobile: context.isMobile,
      BoardPageServer,
      NavBarServer,
      BoardHeaderServer,
    };
  },

  component: function CardRoute() {
    const {
      BoardPageServer,
      NavBarServer,
      BoardHeaderServer,
      boardColor,
      isMobile,
    } = Route.useLoaderData();

    return (
      <>
        <NavBarContainer>
          <CompositeComponent src={NavBarServer.src}>
            <UserNavContent />
          </CompositeComponent>

          <CompositeComponent src={BoardHeaderServer.src}>
            <BoardHeader />
          </CompositeComponent>
        </NavBarContainer>

        {isMobile ? (
          <Suspense fallback={<CardFallback />}>
            <Card variant="page" />
          </Suspense>
        ) : (
          BoardPageServer && (
            <CompositeComponent src={BoardPageServer.src}>
              <BoardPageScrollRefProvider>
                <Suspense
                  fallback={<BoardListsFallback $background={boardColor} />}
                >
                  <BoardLists>
                    <Suspense fallback={<CardFallback />}>
                      <Card />
                    </Suspense>
                  </BoardLists>
                </Suspense>
              </BoardPageScrollRefProvider>
            </CompositeComponent>
          )
        )}
      </>
    );
  },
});
