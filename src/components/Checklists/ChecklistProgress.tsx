import {
  ChecklistContentColumn,
  ChecklistLeadingColumn,
} from '~/components/ChecklistItem/ChecklistItem.styled';
import {
  ChecklistProgressIndicator,
  ChecklistProgressPercentage,
  ChecklistProgressRoot,
  ChecklistProgressRow,
} from '~/components/Checklists/Checklists.styled';
import { useGetChecklistItems } from '~/services/checklistItems/checklistItems.query';

export function ChecklistProgress({ checklistId }: { checklistId: string }) {
  const { data } = useGetChecklistItems({ checklistId });
  const completedItems = data?.filter((item) => item.isCompleted);
  const progressPercent = getPercent(data?.length, completedItems?.length);
  const progressFill =
    completedItems?.length === data?.length ? '#5B7F24' : 'black';

  return (
    <ChecklistProgressRow>
      <ChecklistLeadingColumn>
        <ChecklistProgressPercentage>
          {`${progressPercent}%`}
        </ChecklistProgressPercentage>
      </ChecklistLeadingColumn>

      <ChecklistContentColumn>
        <ChecklistProgressRoot>
          <ChecklistProgressIndicator
            style={{
              width: `${progressPercent}%`,
              backgroundColor: progressFill,
            }}
          />
        </ChecklistProgressRoot>
      </ChecklistContentColumn>
    </ChecklistProgressRow>
  );
}

function getPercent(total?: number, completed?: number) {
  const value = (completed || 0) / (total || 0);
  return Math.round((Number.isNaN(value) ? 0 : value) * 100);
}
