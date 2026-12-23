import { useState } from 'react';
import {
  ChecklistTitle,
  ChecklistTitleButton,
  EditChecklistTitleForm,
  EditChecklistTitleInput,
} from '~/components/Checklists/Checklists.styled';
import { useOutsideClick } from '~/hooks/useOutsideClick';
import {
  useGetChecklist,
  useUpdateChecklist,
} from '~/services/checklists/checklists.query';
import { Flex } from '~/styles/Page.styled';
import { onEnter } from '~/utils/keyboard';

type ChecklistEditableTitleProps = {
  id: string;
};

export function ChecklistEditableTitle({ id }: ChecklistEditableTitleProps) {
  const [isEditingTitle, setEditingTitle] = useState(false);
  const { data: checklist } = useGetChecklist({ checklistId: id });
  const [editedTitle, setEditedTitle] = useState('');
  const { mutate: updateChecklist } = useUpdateChecklist();
  const outsideClickRef = useOutsideClick(
    onOutsideTitleEditClick,
    isEditingTitle,
  );

  function openEditTitle() {
    setEditingTitle(true);
    setEditedTitle(checklist?.checklistTitle ?? '');
  }

  function onOutsideTitleEditClick() {
    setEditingTitle(false);

    if (editedTitle !== checklist?.checklistTitle) {
      updateChecklist({
        checklistId: id,
        checklistTitle: editedTitle,
        cardId: checklist?.cardId ?? '',
      });
    }
  }

  return (
    <Flex style={{ alignItems: 'center', minWidth: 0, flex: '1 1 auto' }}>
      {!isEditingTitle && (
        <ChecklistTitle>
          <ChecklistTitleButton
            aria-label={`Rename ${checklist?.checklistTitle ?? 'checklist'}`}
            onClick={openEditTitle}
          >
            {checklist?.checklistTitle}
          </ChecklistTitleButton>
        </ChecklistTitle>
      )}

      {isEditingTitle && (
        <EditChecklistTitleForm ref={outsideClickRef}>
          <EditChecklistTitleInput
            value={editedTitle}
            autoFocus
            onChange={(event) =>
              setEditedTitle((_prevState) => event.target.value)
            }
            onKeyDown={onEnter(onOutsideTitleEditClick)}
          />
        </EditChecklistTitleForm>
      )}
    </Flex>
  );
}
