import {
  CardModalContent,
  CardModalHiddenTitle,
  CardModalOverlay,
  CardModalPortal,
  CardModalRoot,
} from '~/components/Cards/Card.styled';
import { useIsMobile } from '~/hooks/useIsMobile';
import { useCommentsVisible } from '~/services/user/user.query';

export function CardFallback() {
  const isMobile = useIsMobile();
  const commentsVisible = useCommentsVisible();

  return (
    <CardModalRoot open>
      <CardModalPortal>
        <CardModalOverlay $reserveMenuSpace={!isMobile}>
          <CardModalContent
            $reserveMenuSpace={!isMobile}
            $commentsVisible={commentsVisible}
            aria-describedby={undefined}
          >
            <CardModalHiddenTitle>Loading card</CardModalHiddenTitle>
          </CardModalContent>
        </CardModalOverlay>
      </CardModalPortal>
    </CardModalRoot>
  );
}
