import type { RefObject } from 'react';
import { SelectSkeleton } from '~/components/Cards/MoveCardMenu/MoveCardMenu.styled';
import {
  Combobox,
  type ComboboxItemType,
} from '~/components/shared/Combobox/Combobox';
import {
  ComboboxLabel,
  ComboboxWrapper,
} from '~/components/shared/Combobox/Combobox.styled';

type PositionSelectProps = {
  isListsLoading: boolean;
  positions: number;
  isSameList: boolean;
  currentPosition: number;
  selectedPosition?: number;
  setSelectedPosition: (position: number) => void;
  ref: RefObject<HTMLDivElement | null>;
};

export function PositionSelect({
  isListsLoading,
  positions,
  isSameList,
  currentPosition,
  selectedPosition,
  setSelectedPosition,
}: PositionSelectProps) {
  const items = Array.from({ length: positions }, (_, index) => index + 1).map(
    (position) => ({
      id: position.toString(),
      label: position.toString(),
      current: isSameList && currentPosition === position - 1,
    }),
  );

  const selectedItem =
    items.find((item) => item.id === selectedPosition?.toString()) ?? null;

  function onSelectedItemChange(item: ComboboxItemType | null) {
    if (item) {
      setSelectedPosition(Number(item.id));
    }
  }

  if (isListsLoading) {
    return (
      <ComboboxWrapper>
        <ComboboxLabel>Position</ComboboxLabel>
        <SelectSkeleton style={{ minHeight: '44px' }} />
      </ComboboxWrapper>
    );
  }

  return (
    <Combobox
      testId="Position"
      label="Position"
      items={items}
      selectedItem={selectedItem}
      onSelectedItemChange={onSelectedItemChange}
    />
  );
}
