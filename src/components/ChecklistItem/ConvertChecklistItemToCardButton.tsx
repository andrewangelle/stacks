import { useEffect } from 'react';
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
  const deleteChecklistItem = useDeleteChecklistItem({ checklistId });
  const {
    mutate: createCard,
    isSuccess: isCardCreated,
    data: response,
  } = useCreateCard();

  function convertToCard() {
    if (checklistItem) {
      createCard({
        listId: checklistItem.listId,
        cardTitle: checklistItem.label,
      });
    }
  }

  useEffect(() => {
    if (isCardCreated && response?.id && checklistItem) {
      createActivity({
        cardId: response?.id,
        listId: checklistItem.listId,
        boardId,
        type: 'feed',
        content: `converted this card from a checklist item on {{ linkTo:${checklistItem.cardId} }}`,
      });

      deleteChecklistItem({
        itemId: id,
      });
    }
  }, [
    isCardCreated,
    response,
    checklistItem,
    boardId,
    createActivity,
    deleteChecklistItem,
    id,
  ]);

  return (
    <ChecklistItemOptionsListItem
      data-testid="ConvertChecklistItemToCardButton"
      onClick={convertToCard}
    >
      Convert to card
    </ChecklistItemOptionsListItem>
  );
}
