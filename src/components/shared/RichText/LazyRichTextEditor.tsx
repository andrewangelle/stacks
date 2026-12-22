import { lazy, Suspense } from 'react';
import { RichTextEditorFallback } from '~/components/shared/RichText/RichText.styled';
import type { RichTextEditorProps } from '~/components/shared/RichText/RichTextEditor';

type LazyRichTextEditorProps = Omit<RichTextEditorProps, 'minHeight'> &
  Partial<Pick<RichTextEditorProps, 'minHeight'>>;

const RichTextEditor = lazy(async () => {
  const module = await import('~/components/shared/RichText/RichTextEditor');

  return { default: module.RichTextEditor };
});

export function LazyRichTextEditor({
  minHeight = '90px',
  ...editorProps
}: LazyRichTextEditorProps) {
  return (
    <Suspense fallback={<RichTextEditorFallback $minHeight={minHeight} />}>
      <RichTextEditor minHeight={minHeight} {...editorProps} />
    </Suspense>
  );
}
