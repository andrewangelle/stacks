import { useState } from 'react';
import { FaPlus } from 'react-icons/fa';
import {
  AddCardButton,
  AddCardInput,
  AddNewCardAtPositionContainer,
  AddNewCardAtPositionPlus,
  CloseAddCardButton,
  DottedLine,
  ListCardSkeleton,
} from '~/components/Lists/List.styled';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import { useListId } from '~/hooks/useListId';
import { useCreateActivity } from '~/services/activity/activity.query';
import { useCreateCard } from '~/services/cards/cards.query';
import { Flex } from '~/styles/Page.styled';
import { onEnter } from '~/utils/keyboard';

type AddNewCardAtPositionProps = {
  position: number;
};

export function AddNewCardAtPosition({ position }: AddNewCardAtPositionProps) {
  const listId = useListId();
  const [isHovering, setIsHovering] = useState(false);
  const [isAddingCard, setIsAddingCard] = useState(false);
  const [newCardTitle, setNewCardTitle] = useState('');
  const createActivity = useCreateActivity();
  const boardId = useCurrentBoardId();
  const { mutate: createCard, isPending } = useCreateCard({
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

  function onCardCreate() {
    createCard({
      cardTitle: newCardTitle,
      listId,
      position: position + 1,
    });
    setIsAddingCard(false);
    setNewCardTitle('');
    setIsHovering(false);
  }

  if (isPending) {
    return (
      <div style={{ margin: '8px 0px' }}>
        <ListCardSkeleton />
      </div>
    );
  }

  return (
    <AddNewCardAtPositionContainer
      data-testid={`AddNewCardAtPosition-${position}`}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      {isAddingCard && (
        <div style={{ marginTop: '8px' }}>
          <AddCardInput
            value={newCardTitle}
            placeholder="Enter a title"
            autoFocus
            onChange={(event) =>
              setNewCardTitle((_prevState) => event.target.value)
            }
            onKeyDown={onEnter(onCardCreate)}
          />
        </div>
      )}

      <Flex style={{ marginBottom: '8px' }}>
        {!isAddingCard && isHovering && (
          <>
            <AddNewCardAtPositionPlus onClick={() => setIsAddingCard(true)}>
              <FaPlus size={12} />
            </AddNewCardAtPositionPlus>

            <DottedLine />
          </>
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
    </AddNewCardAtPositionContainer>
  );
}
