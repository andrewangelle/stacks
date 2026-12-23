import { Suspense } from 'react';
import { RiArrowRightSLine } from 'react-icons/ri';
import {
  CardTitleDetailsChecklistAccordionChevron,
  CardTitleDetailsChecklistAccordionContent,
  CardTitleDetailsChecklistAccordionCount,
  CardTitleDetailsChecklistAccordionHeader,
  CardTitleDetailsChecklistAccordionItem,
  CardTitleDetailsChecklistAccordionTitle,
  CardTitleDetailsChecklistAccordionTrigger,
} from '~/components/Lists/CardTitleDetails/CardTitleDetails.styled';
import { CardTitleDetailsChecklist } from '~/components/Lists/CardTitleDetails/CardTitleDetailsChecklist';
import { CardTitleDetailsChecklistFallback } from '~/components/Lists/CardTitleDetails/CardTitleDetailsChecklistFallback';
import { useGetCardTitleDetailsChecklists } from '~/services/checklists/checklists.query';

type CardTitleDetailsChecklistAccordionProps = {
  cardId: string;
  checklistId: string;
};

export function CardTitleDetailsChecklistAccordion({
  cardId,
  checklistId,
}: CardTitleDetailsChecklistAccordionProps) {
  const { data: checklistViews } = useGetCardTitleDetailsChecklists({
    cardId,
  });
  const checklist = checklistViews?.checklists.find(
    (checklist) => checklist.id === checklistId,
  );

  if (!checklist) return null;
  return (
    <CardTitleDetailsChecklistAccordionItem
      key={checklist.id}
      value={checklist.id}
    >
      <CardTitleDetailsChecklistAccordionHeader>
        <CardTitleDetailsChecklistAccordionTrigger
          onClick={(event) => event.stopPropagation()}
        >
          <CardTitleDetailsChecklistAccordionChevron>
            <RiArrowRightSLine size={16} />
          </CardTitleDetailsChecklistAccordionChevron>

          <CardTitleDetailsChecklistAccordionTitle>
            {checklist.checklistTitle}
          </CardTitleDetailsChecklistAccordionTitle>

          <CardTitleDetailsChecklistAccordionCount>
            {checklist.completedItems}/{checklist.totalItems}
          </CardTitleDetailsChecklistAccordionCount>
        </CardTitleDetailsChecklistAccordionTrigger>
      </CardTitleDetailsChecklistAccordionHeader>

      <CardTitleDetailsChecklistAccordionContent
        onPointerDown={(event) => event.stopPropagation()}
      >
        <Suspense fallback={<CardTitleDetailsChecklistFallback />}>
          <CardTitleDetailsChecklist checklistId={checklist.id} collapsible />
        </Suspense>
      </CardTitleDetailsChecklistAccordionContent>
    </CardTitleDetailsChecklistAccordionItem>
  );
}
