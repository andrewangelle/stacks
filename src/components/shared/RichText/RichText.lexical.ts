import { $isListNode } from '@lexical/list';
import {
  $createHeadingNode,
  $createQuoteNode,
  $isHeadingNode,
  $isQuoteNode,
} from '@lexical/rich-text';
import { $dfs } from '@lexical/utils';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isDecoratorNode,
  type LexicalNode,
} from 'lexical';
import { BLOCK_TYPE_OPTIONS } from '~/components/shared/RichText/RichText.constants';
import type { BlockType } from '~/components/shared/RichText/RichText.types';
import { parseRichText } from '~/components/shared/RichText/RichText.utils';

/** The editor-side counterpart of `isEmptyRichText`, read inside an update. */
export function $isBlankDocument() {
  const root = $getRoot();

  if (root.getTextContent().trim() !== '') {
    return false;
  }

  return !$dfs(root).some(({ node }) => $isDecoratorNode(node));
}

export function toInitialEditorState(value: string) {
  if (parseRichText(value)) {
    return value;
  }

  return () => {
    const root = $getRoot();

    for (const line of value.split('\n')) {
      const paragraph = $createParagraphNode();

      if (line !== '') {
        paragraph.append($createTextNode(line));
      }

      root.append(paragraph);
    }
  };
}

export function toBlockType(element: LexicalNode): BlockType {
  if ($isListNode(element)) {
    return element.getListType() === 'number' ? 'number' : 'bullet';
  }

  if ($isQuoteNode(element)) {
    return 'quote';
  }

  if ($isHeadingNode(element)) {
    const tag = element.getTag();

    return BLOCK_TYPE_OPTIONS.some((option) => option.value === tag)
      ? tag
      : 'paragraph';
  }

  return 'paragraph';
}

export function createBlockNode(
  blockType: Exclude<BlockType, 'bullet' | 'number'>,
) {
  if (blockType === 'quote') {
    return $createQuoteNode();
  }

  if (blockType === 'paragraph') {
    return $createParagraphNode();
  }

  return $createHeadingNode(blockType);
}
