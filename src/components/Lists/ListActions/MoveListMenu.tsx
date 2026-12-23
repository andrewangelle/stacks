import { Suspense } from 'react';
import { SelectSkeleton } from '~/components/Cards/MoveCardMenu/MoveCardMenu.styled';
import {
  MoveListButton,
  MoveListFieldsContainer,
} from '~/components/Lists/ListActions/ListActions.styled';
import { MoveListBoardSelect } from '~/components/Lists/ListActions/MoveListBoardSelect';
import { MoveListPositionSelect } from '~/components/Lists/ListActions/MoveListPositionSelect';
import {
  ComboboxLabel,
  ComboboxWrapper,
} from '~/components/shared/Combobox/Combobox.styled';
import { useMoveListSelectOptions } from '~/hooks/useMoveListSelectOptions';
import { useMoveListMutation } from '~/services/lists/lists.query';

type MoveListMenuProps = {
  id: string;
  closeMenu: () => void;
};

export function MoveListMenu({ id, closeMenu }: MoveListMenuProps) {
  const { mutate: moveList, isPending: isMovingList } = useMoveListMutation();
  const {
    isListsLoading,
    selectedBoardId,
    currentBoardId,
    currentPosition,
    isSameBoard,
    positions,
    selectedPosition,
    setSelectedBoardId,
    setSelectedPosition,
  } = useMoveListSelectOptions({ listId: id });

  const canMove = Boolean(currentBoardId && selectedPosition > 0);

  function handleMove() {
    if (!canMove) {
      return;
    }

    closeMenu();

    moveList({
      listId: id,
      targetBoardId: selectedBoardId,
      targetIndex: selectedPosition - 1,
    });
  }

  return (
    <MoveListFieldsContainer>
      <Suspense
        fallback={
          <ComboboxWrapper>
            <ComboboxLabel>Board</ComboboxLabel>
            <SelectSkeleton style={{ minHeight: '44px' }} />
          </ComboboxWrapper>
        }
      >
        <MoveListBoardSelect
          selectedBoardId={selectedBoardId}
          currentBoardId={currentBoardId}
          setSelectedBoardId={setSelectedBoardId}
        />
      </Suspense>

      <MoveListPositionSelect
        isListsLoading={isListsLoading}
        positions={positions}
        isSameBoard={isSameBoard}
        currentPosition={currentPosition}
        selectedPosition={selectedPosition}
        setSelectedPosition={setSelectedPosition}
      />

      <MoveListButton onClick={handleMove} disabled={!canMove || isMovingList}>
        Move
      </MoveListButton>
    </MoveListFieldsContainer>
  );
}
