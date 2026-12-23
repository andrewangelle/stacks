import { Popover } from 'radix-ui';
import { useState } from 'react';
import {
  DeleteListButton,
  ListActionsOption,
  ListActionsOptionsContainer,
  ListActionsPopoverButton,
  ListActionsPopoverButtonBack,
  ListActionsPopoverButtonText,
  ListActionsPopoverClose,
  ListActionsPopoverHeader,
  ListActionsPopoverTrigger,
} from '~/components/Lists/ListActions/ListActions.styled';
import { MoveListMenu } from '~/components/Lists/ListActions/MoveListMenu';
import { Tooltip } from '~/components/shared/Tooltip/Tooltip';
import { useCurrentBoardId } from '~/hooks/useCurrentBoardId';
import { useListId } from '~/hooks/useListId';
import { useDeleteList } from '~/services/lists/lists.query';
import {
  PopoverOptionsContent,
  PopoverOptionsContentContainer,
} from '~/styles/Page.styled';

type Views = 'actions' | 'move' | 'delete';

const viewTitles: Record<Views, string> = {
  actions: 'List actions',
  move: 'Move list',
  delete: 'Are you sure?',
};

export function ListActions() {
  const listId = useListId();
  const boardId = useCurrentBoardId();
  const deleteList = useDeleteList();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<Views>('actions');

  function closePopover(open: boolean) {
    setOpen(open);
    setView('actions');
  }

  return (
    <Popover.Root open={open} onOpenChange={closePopover}>
      <ListActionsPopoverTrigger>
        <Tooltip content="List actions">
          <ListActionsPopoverButton $isOpen={open}>
            <ListActionsPopoverButtonText>...</ListActionsPopoverButtonText>
          </ListActionsPopoverButton>
        </Tooltip>
      </ListActionsPopoverTrigger>

      <Popover.Portal>
        <PopoverOptionsContent>
          <ListActionsPopoverHeader>
            <div>
              <ListActionsPopoverButtonBack
                tabIndex={view !== 'actions' ? 0 : -1}
                $isActive={view !== 'actions'}
                onClick={() => setView('actions')}
              >
                {view !== 'actions' ? '<' : ''}
              </ListActionsPopoverButtonBack>
            </div>

            <div>{viewTitles[view]}</div>

            <ListActionsPopoverClose>X</ListActionsPopoverClose>
          </ListActionsPopoverHeader>

          {view === 'actions' && (
            <ListActionsOptionsContainer>
              <ListActionsOption onClick={() => setView('move')}>
                Move list
              </ListActionsOption>

              <ListActionsOption onClick={() => setView('delete')}>
                Archive this list
              </ListActionsOption>
            </ListActionsOptionsContainer>
          )}

          {view === 'move' && (
            <MoveListMenu id={listId} closeMenu={() => closePopover(false)} />
          )}

          {view === 'delete' && (
            <PopoverOptionsContentContainer>
              This list will be deleted
              <DeleteListButton
                onClick={() =>
                  deleteList({
                    listId,
                    boardId,
                  })
                }
              >
                Delete list
              </DeleteListButton>
            </PopoverOptionsContentContainer>
          )}
        </PopoverOptionsContent>
      </Popover.Portal>
    </Popover.Root>
  );
}
