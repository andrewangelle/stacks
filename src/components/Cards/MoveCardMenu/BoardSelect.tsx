import type { RefObject } from 'react';
import {
  Combobox,
  type ComboboxItemType,
} from '~/components/shared/Combobox/Combobox';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import { useGetBoards } from '~/services/boards/boards.query';

type BoardSelectProps = {
  cardId: string;
  selectedBoardId?: string;
  setSelectedBoardId: (boardId: string) => void;
  ref: RefObject<HTMLDivElement | null>;
};

export function BoardSelect({
  selectedBoardId,
  setSelectedBoardId,
}: BoardSelectProps) {
  const boardId = useCurrentBoardId();
  const { data: boards } = useGetBoards();

  const selectedBoard = selectedBoardId
    ? boards?.find((board) => board.id.startsWith(selectedBoardId))
    : undefined;

  const items =
    boards?.map((board) => ({
      id: board.id,
      label: board.boardTitle,
      current: board.id.startsWith(boardId),
    })) ?? [];

  const selectedItem =
    items.find((item) => item.id === selectedBoard?.id) ?? null;

  function onSelectedItemChange(item: ComboboxItemType | null) {
    if (item) {
      setSelectedBoardId(item.id);
    }
  }

  return (
    <Combobox
      testId="Board"
      label="Board"
      items={items}
      selectedItem={selectedItem}
      onSelectedItemChange={onSelectedItemChange}
    />
  );
}
