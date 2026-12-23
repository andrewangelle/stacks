import type { MouseEvent } from 'react';
import { BiCommentDetail } from 'react-icons/bi';
import { IoMdList } from 'react-icons/io';
import { RiCheckboxLine } from 'react-icons/ri';
import {
  CardTitleDetailsChecklistTotalsContainer,
  CardTitleDetailsContentIconsContainer,
} from '~/components/Lists/CardTitleDetails/CardTitleDetails.styled';
import { Tooltip } from '~/components/shared/Tooltip/Tooltip';
import { useCardTitleDetailsVisibility } from '~/hooks/useCardTitleDetailsVisibility';
import { useListId } from '~/hooks/useListId';
import { useGetCardTitleDetailsChecklists } from '~/services/checklists/checklists.query';
import { useGetCardByListId } from '~/services/lists/lists.query';
import { Flex } from '~/styles/Page.styled';

type CardTitleDetailsContentIconsProps = {
  cardId: string;
  isOpen: boolean;
  toggleOpen: (
    event: MouseEvent<HTMLDivElement, globalThis.MouseEvent>,
  ) => void;
};

export function CardTitleDetailsContentIcons({
  cardId,
  isOpen,
  toggleOpen,
}: CardTitleDetailsContentIconsProps) {
  const listId = useListId();
  const { data: card } = useGetCardByListId({ listId, cardId });
  const { data } = useGetCardTitleDetailsChecklists({ cardId });
  const { commentsCount, hasChecklistDetails } =
    useCardTitleDetailsVisibility(cardId);

  const checklistTooltipText = data?.isAllCompleted
    ? 'Checklist items'
    : isOpen
      ? 'Collapse checklists'
      : 'Expand checklists';

  return (
    <CardTitleDetailsContentIconsContainer $commentsCount={commentsCount}>
      {commentsCount > 0 && (
        <Tooltip content="Comments">
          <Flex style={{ fontSize: '12px', lineHeight: '16px', gap: '4px' }}>
            <BiCommentDetail
              size={15}
              data-testid="BiCommentDetail"
              style={{ position: 'relative', top: '1px' }}
            />
            {commentsCount}
          </Flex>
        </Tooltip>
      )}

      {card?.cardDescription && (
        <Tooltip content="Description">
          <Flex style={{ fontSize: '12px', lineHeight: '16px', gap: '4px' }}>
            <IoMdList size={15} />
          </Flex>
        </Tooltip>
      )}

      {hasChecklistDetails && (
        <Tooltip content={checklistTooltipText}>
          <CardTitleDetailsChecklistTotalsContainer
            $isAllCompleted={data?.isAllCompleted ?? false}
            $isOpen={isOpen}
            onClick={toggleOpen}
          >
            <RiCheckboxLine size={14} />
            {data?.completedItemsForCard} / {data?.totalItemsForCard}
          </CardTitleDetailsChecklistTotalsContainer>
        </Tooltip>
      )}
    </CardTitleDetailsContentIconsContainer>
  );
}
