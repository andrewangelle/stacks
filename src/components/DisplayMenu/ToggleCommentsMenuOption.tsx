import type { RefObject } from 'react';
import { BiCommentDetail } from 'react-icons/bi';
import {
  DisplayMenuToggleButton,
  DisplayMenuToggleLabel,
  ToggleCommentsMenuOptionContainer,
} from '~/components/DisplayMenu/DisplayMenu.styled';
import { Tooltip } from '~/components/shared/Tooltip/Tooltip';
import {
  useCommentsVisible,
  useSetCommentsVisible,
} from '~/services/user/user.query';

type ToggleCommentsMenuOptionProps = {
  hidden: boolean;
  menuRef: RefObject<HTMLDivElement | null>;
};

export function ToggleCommentsMenuOption({
  hidden,
  menuRef,
}: ToggleCommentsMenuOptionProps) {
  const commentsVisible = useCommentsVisible();
  const setCommentsVisible = useSetCommentsVisible();
  const selected = !commentsVisible;

  return (
    <ToggleCommentsMenuOptionContainer
      ref={menuRef}
      $isMobile={false}
      $hidden={hidden}
    >
      <Tooltip content={selected ? 'Show comments' : 'Hide comments'}>
        <DisplayMenuToggleButton
          $selected={selected}
          aria-pressed={selected}
          onClick={() =>
            setCommentsVisible({ commentsVisible: !commentsVisible })
          }
        >
          <BiCommentDetail size={16} />
          <DisplayMenuToggleLabel $selected={selected}>
            Comments
          </DisplayMenuToggleLabel>
        </DisplayMenuToggleButton>
      </Tooltip>
    </ToggleCommentsMenuOptionContainer>
  );
}
