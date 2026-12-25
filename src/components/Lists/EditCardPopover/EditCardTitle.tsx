import type { Dispatch, MouseEvent, SetStateAction } from 'react';
import { useEffect, useRef } from 'react';
import { CardTitleDetailsContentIcons } from '~/components/Lists/CardTitleDetails/CardTitleDetailsContentIcons';
import {
  EditCardSaveButton,
  EditCardTextareaContainer,
  EditCardTitleContainer,
  EditCardTitleTextarea,
} from '~/components/Lists/EditCardPopover/EditCardPopover.styled';
import { useIsMobile } from '~/hooks/useIsMobile';
import { useListId } from '~/hooks/useListId';
import { useUpdateCard } from '~/services/cards/cards.query';
import {
  useGetCardTitleDetailsChecklists,
  useSetCardChecklistExpanded,
} from '~/services/checklists/checklists.query';
import { useGetCardByListId } from '~/services/lists/lists.query';

export type EditCardTitleProps = {
  id: string;
  editedTitle: string;
  setEditedTitle: Dispatch<SetStateAction<string | undefined>>;
  handleEditOpenChange: (nextOpen: boolean) => void;
};

export function EditCardTitle({
  id,
  editedTitle,
  setEditedTitle,
  handleEditOpenChange,
}: EditCardTitleProps) {
  const listId = useListId();
  const { data: card } = useGetCardByListId({ cardId: id, listId });
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const updateCard = useUpdateCard();
  const { mutate: setChecklistExpanded } = useSetCardChecklistExpanded();
  const { data } = useGetCardTitleDetailsChecklists({
    cardId: id,
  });
  const isMobile = useIsMobile();

  const isOpen = data?.isChecklistsExpanded ?? false;

  function toggleOpen(event: MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setChecklistExpanded({ cardId: id, isChecklistsExpanded: !isOpen });
  }

  function handleSave() {
    if (editedTitle.trim() && editedTitle !== card?.cardTitle) {
      updateCard({ cardId: id, listId, cardTitle: editedTitle.trim() });
    }
    handleEditOpenChange(false);
  }

  useEffect(() => {
    if (!isMobile) {
      textareaRef.current?.select();
    }
  }, [isMobile]);

  return (
    <EditCardTitleContainer ref={containerRef}>
      <EditCardTextareaContainer>
        <EditCardTitleTextarea
          ref={textareaRef}
          value={editedTitle}
          onChange={(e) => setEditedTitle(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSave();
            }
          }}
        />

        <CardTitleDetailsContentIcons
          cardId={id}
          isOpen={isOpen}
          toggleOpen={toggleOpen}
        />
      </EditCardTextareaContainer>

      <EditCardSaveButton
        onClick={(e) => {
          e.stopPropagation();
          handleSave();
        }}
      >
        Save
      </EditCardSaveButton>
    </EditCardTitleContainer>
  );
}
