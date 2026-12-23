import { useState } from 'react';
import { ActivityCommentContent } from '~/components/Activity/Activity.styled';
import { ActivitySkeleton } from '~/components/Activity/ActivitySkeleton';
import { EditCommentActions } from '~/components/Activity/EditCommentActions';
import { EditCommentForm } from '~/components/Activity/EditCommentForm';
import { RichTextContent } from '~/components/shared/RichText/RichTextContent';
import type { Activity } from '~/generated/prisma/client';
import { useCurrentCardId } from '~/hooks/useCurrentCardId';
import { useGetActivityById } from '~/services/activity/activity.query';

type EditableCommentProps = Pick<Activity, 'id'>;

export function EditableComment({ id }: EditableCommentProps) {
  const cardId = useCurrentCardId();
  const { isLoading, data } = useGetActivityById({ activityId: id, cardId });
  const [isEditing, setIsEditing] = useState(false);

  if (isLoading || !data) {
    return <ActivitySkeleton />;
  }

  if (isEditing) {
    return (
      <EditCommentForm
        id={id}
        content={data.content}
        setIsEditing={setIsEditing}
      />
    );
  }

  return (
    <>
      <ActivityCommentContent>
        <RichTextContent value={data.content} />
      </ActivityCommentContent>

      <EditCommentActions id={id} setIsEditing={setIsEditing} />
    </>
  );
}
