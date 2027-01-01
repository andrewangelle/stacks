import { useState } from 'react';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import {
  useGetListById,
  useGetListsByBoardId,
} from '~/services/lists/lists.query';

export function useMoveListSelectOptions({ listId }: { listId: string }) {
  const sourceBoardId = useCurrentBoardId();
  const { data: currentList } = useGetListById({ id: listId });
  // Default to the list's full board id (the url-masked current id can't be sent
  // to the server as a target, which matches board ids exactly).
  const [selectedBoardId, setSelectedBoardId] = useState(
    currentList?.boardId ?? sourceBoardId,
  );
  const [chosenPosition, setChosenPosition] = useState<number | null>(null);
  const { data: lists, isLoading: isListsLoading } = useGetListsByBoardId({
    boardId: selectedBoardId,
  });

  // The board url is masked to the first 8 chars, so the current board id can be
  // a prefix of the list's full board id; the combobox hands back full ids.
  const isSameBoard = currentList
    ? currentList.boardId.startsWith(selectedBoardId)
    : true;
  const listCount = lists?.length ?? 0;
  // A same-board move keeps the list among the existing slots; moving to another
  // board adds one slot for the incoming list.
  const positions = isSameBoard ? listCount : listCount + 1;

  const currentIndex = lists?.findIndex((list) => list.id === listId) ?? -1;
  const selectedPosition =
    chosenPosition ?? (isSameBoard ? currentIndex + 1 : 1);

  function chooseBoard(boardId: string) {
    setSelectedBoardId(boardId);
    setChosenPosition(null);
  }

  return {
    isListsLoading,
    sourceBoardId,
    selectedBoardId,
    currentBoardId: currentList?.boardId,
    currentPosition: currentIndex,
    isSameBoard,
    positions,
    selectedPosition,
    setSelectedBoardId: chooseBoard,
    setSelectedPosition: setChosenPosition,
  };
}
