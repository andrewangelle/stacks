import { Popover } from 'radix-ui';
import { useState } from 'react';
import { BsCheck2Square } from 'react-icons/bs';
import {
  CreateBoardCloseBorder,
  PopoverClose,
} from '~/components/Boards/Boards.styled';
import {
  CardModalActionButton,
  CardModalSiderButtonText,
  CreateChecklistPopoverTrigger,
} from '~/components/Cards/Card.styled';
import {
  ChecklistPopoverContent,
  ChecklistPopoverHeader,
  CreateChecklistAddButton,
  CreateChecklistInput,
  CreateChecklistTitle,
} from '~/components/Checklists/Checklists.styled';
import { Tooltip } from '~/components/shared/Tooltip/Tooltip';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import { useCurrentCardId } from '~/hooks/useCurrentCardId';
import { useCreateActivity } from '~/services/activity/activity.query';
import { useGetCardById } from '~/services/cards/cards.query';
import { useCreateChecklist } from '~/services/checklists/checklists.query';
import { onEnter } from '~/utils/keyboard';

export function CreateChecklist() {
  const [open, setOpen] = useState(false);
  const cardId = useCurrentCardId();
  const boardId = useCurrentBoardId();
  const { data } = useGetCardById({ id: cardId });

  const [checklistTitle, setChecklistTitle] = useState('');
  const createChecklist = useCreateChecklist();
  const createActivity = useCreateActivity();

  function addChecklist() {
    createChecklist({
      checklistTitle,
      cardId,
      listId: data?.listId ?? '',
    });

    createActivity({
      cardId,
      listId: data?.listId ?? '',
      boardId,
      type: 'feed',
      content: `added ${checklistTitle} to this card`,
    });

    setChecklistTitle('');
    setOpen(false);
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <CreateChecklistPopoverTrigger>
        <Tooltip content="Create checklist">
          <CardModalActionButton
            data-testid="CardModalActionButton"
            $isOpen={open}
          >
            <BsCheck2Square
              style={{ marginRight: '4px', position: 'relative', top: '2px' }}
            />
            <CardModalSiderButtonText>Checklist</CardModalSiderButtonText>
          </CardModalActionButton>
        </Tooltip>
      </CreateChecklistPopoverTrigger>

      <ChecklistPopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        alignOffset={4}
      >
        <ChecklistPopoverHeader>
          Add checklist
          <PopoverClose>X</PopoverClose>
        </ChecklistPopoverHeader>

        <CreateBoardCloseBorder />

        <CreateChecklistTitle>Title</CreateChecklistTitle>

        <CreateChecklistInput
          value={checklistTitle}
          autoFocus
          onChange={(event) => setChecklistTitle(event.target.value)}
          onKeyDown={onEnter(addChecklist)}
        />

        <CreateChecklistAddButton onClick={addChecklist}>
          Add
        </CreateChecklistAddButton>
      </ChecklistPopoverContent>
    </Popover.Root>
  );
}
