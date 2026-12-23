import { createServerFn } from '@tanstack/react-start';
import { createCompositeComponent } from '@tanstack/react-start/rsc';
import type { ReactNode } from 'react';
import type { BoardBackground } from '~/components/Boards/Boards.styled';
import { BoardPageBackground } from '~/components/Nav/Nav.styled';
import { authMiddleware } from '~/middleware/auth';
import { getBoardColor } from '~/services/boards/boards.functions';
import { GetBoardByIdSchema } from '~/services/boards/boards.schemas';

export type BoardPageServerProps = {
  children?: ReactNode;
};

export const getBoardPageServer = createServerFn()
  .validator(GetBoardByIdSchema)
  .middleware([authMiddleware])
  .handler(async ({ data }) => ({
    src: await createCompositeComponent(async (props: BoardPageServerProps) => {
      const response = await getBoardColor({ data });
      return (
        <BoardPageBackground
          key={response?.boardColor}
          $background={response?.boardColor as BoardBackground}
        >
          {props.children}
        </BoardPageBackground>
      );
    }),
  }));
