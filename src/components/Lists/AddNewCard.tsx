import { useEffect, useRef, useState } from 'react';
import {
  AddCardButton,
  AddCardFooter,
  AddCardInput,
  AddCardText,
  CloseAddCardButton,
} from '~/components/Lists/List.styled';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import { useListId } from '~/hooks/useListId';
import { useCreateActivity } from '~/services/activity/activity.query';
import { useCreateCard } from '~/services/cards/cards.query';
import { Flex } from '~/styles/Page.styled';
import { onEnter } from '~/utils/keyboard';

export function AddNewCard() {
  const listId = useListId();
  const [isAddingCard, setIsAddingCard] = useState(false);
  const [newCardTitle, setNewCardTitle] = useState('');
  const createActivity = useCreateActivity();
  const boardId = useCurrentBoardId();
  const { mutate: createCard } = useCreateCard({
    onCreated(newCard) {
      createActivity({
        boardId,
        cardId: newCard.id,
        listId: newCard.listId,
        type: 'feed',
        content: 'added this card',
      });
    },
  });
  const footerRef = useRef<HTMLDivElement | null>(null);

  function onCardCreate() {
    createCard({
      cardTitle: newCardTitle,
      listId,
    });
    setIsAddingCard(false);
    setNewCardTitle('');
  }

  useEffect(() => {
    const list = footerRef.current?.parentElement;
    if (!isAddingCard || !list) {
      return;
    }
    const observer = new ResizeObserver(() => {
      list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [isAddingCard]);

  return (
    <AddCardFooter ref={footerRef} data-editing={isAddingCard ? '' : undefined}>
      {isAddingCard && (
        <AddCardInput
          value={newCardTitle}
          placeholder="Enter a title"
          autoFocus
          onChange={(event) =>
            setNewCardTitle((_prevState) => event.target.value)
          }
          onKeyDown={onEnter(onCardCreate)}
        />
      )}

      <Flex>
        {!isAddingCard && (
          <AddCardText onClick={() => setIsAddingCard(true)}>
            + Add a card
          </AddCardText>
        )}

        {isAddingCard && (
          <AddCardButton onClick={onCardCreate}>Add card</AddCardButton>
        )}

        {isAddingCard && (
          <CloseAddCardButton $secondary onClick={() => setIsAddingCard(false)}>
            X
          </CloseAddCardButton>
        )}
      </Flex>
    </AddCardFooter>
  );
}
