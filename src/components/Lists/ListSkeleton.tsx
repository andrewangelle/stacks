import {
  AddListButtonSkeleton,
  ListCardSkeleton,
  ListCardsSkeletonRow,
  ListCountSkeleton,
  ListHeaderSkeletonRow,
  ListNameSkeleton,
  ListSkeletonContainer,
} from '~/components/Lists/List.styled';

export function ListSkeleton() {
  return (
    <ListSkeletonContainer $isMobile={false}>
      <ListHeaderSkeletonRow>
        <ListNameSkeleton />
        <ListCountSkeleton />
      </ListHeaderSkeletonRow>

      <ListCardsSkeletonRow>
        <ListCardSkeleton
          style={{
            margin: '2px 0px 8px 8px',
            width: '245px',
            height: '30px',
          }}
        />
        <AddListButtonSkeleton />
      </ListCardsSkeletonRow>
    </ListSkeletonContainer>
  );
}
