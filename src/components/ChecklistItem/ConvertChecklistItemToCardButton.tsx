import { useRef } from 'react';
import { ChecklistItemOptionsListItem } from '~/components/ChecklistItem/ChecklistItem.styled';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import { useCreateActivity } from '~/services/activity/activity.query';
import { useCreateCard } from '~/services/cards/cards.query';
import {
  useDeleteChecklistItem,
  useGetChecklistItem,
} from '~/services/checklistItems/checklistItems.query';

type ConvertChecklistItemToCardButtonProps = {
  id: string;
  checklistId: string;
};

export function ConvertChecklistItemToCardButton({
  id,
  checklistId,
}: ConvertChecklistItemToCardButtonProps) {
  const { data: checklistItem } = useGetChecklistItem({
    itemId: id,
    checklistId,
  });
  const boardId = useCurrentBoardId();
  const createActivity = useCreateActivity();
  const deleteChecklistItem = useDeleteChecklistItem();
  const sourceCardId = useRef('');
  const { mutate: createCard } = useCreateCard({
    onCreated(newCard) {
      createActivity({
        cardId: newCard.id,
        listId: newCard.listId,
        boardId,
        type: 'feed',
        content: `converted this card from a checklist item on {{ linkTo:${sourceCardId.current} }}`,
      });

      deleteChecklistItem({ itemId: id });
    },
  });

  function convertToCard() {
    if (checklistItem) {
      sourceCardId.current = checklistItem.cardId;
      createCard({
        listId: checklistItem.listId,
        cardTitle: checklistItem.label,
      });
    }
  }

  return (
    <ChecklistItemOptionsListItem
      data-testid="ConvertChecklistItemToCardButton"
      onClick={convertToCard}
    >
      Convert to card
    </ChecklistItemOptionsListItem>
  );
}
