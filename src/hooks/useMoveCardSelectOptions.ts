import { useEffect, useState } from 'react';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import {
  useGetListByCardId,
  useGetListsByBoardId,
} from '~/services/lists/lists.query';

export function useMoveCardSelectOptions({ cardId }: { cardId: string }) {
  const { data: currentList } = useGetListByCardId({ id: cardId });
  const [selectedBoardId, setSelectedBoardId] = useState(useCurrentBoardId());
  const [selectedList, setSelectedList] = useState(currentList?.id ?? '');
  const [chosenPosition, setChosenPosition] = useState<number | null>(null);
  const { data: lists, isLoading: isListsLoading } = useGetListsByBoardId({
    boardId: selectedBoardId,
  });
  const isSameList = currentList?.id === selectedList;
  const currentIndex =
    currentList?.cards.findIndex((card) => card.id === cardId) ?? -1;
  const selectedPosition =
    chosenPosition ?? (isSameList ? currentIndex + 1 : 1);

  const selectionIsValid = lists?.some((list) => list.id === selectedList);
  const defaultListId =
    // Fall back to the card's own list when it lives on this board, else the first.
    lists?.find((list) => list.id === currentList?.id)?.id ?? lists?.[0]?.id;
  const selectedListData = lists?.find((list) => list.id === selectedList);
  const listPositions = selectedListData?.cards?.length ?? 0;
  const positions = isSameList ? listPositions : listPositions + 1;

  function chooseBoard(boardId: string) {
    setSelectedBoardId(boardId);
    setChosenPosition(null);
  }

  function chooseList(listId: string) {
    setSelectedList(listId);
    setChosenPosition(null);
  }

  useEffect(() => {
    // Re-anchor the selection whenever switching boards leaves it pointing at a
    // list that no longer exists.
    if (defaultListId && !selectionIsValid) {
      setSelectedList(defaultListId);
    }
  }, [defaultListId, selectionIsValid]);

  return {
    isListsLoading,
    selectedBoardId,
    lists,
    currentListId: currentList?.id,
    selectedList,
    selectionIsValid,
    positions,
    currentIndex,
    isSameList,
    selectedPosition,
    setSelectedList: chooseList,
    setSelectedBoardId: chooseBoard,
    setSelectedPosition: setChosenPosition,
  };
}
