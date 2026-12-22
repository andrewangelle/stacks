import type { MouseEvent } from 'react';
import type {
  SerializedRichText,
  SerializedRichTextNode,
} from '~/components/shared/RichText/RichText.types';

export function parseRichText(value: string): SerializedRichText | null {
  if (!value.startsWith('{')) {
    return null;
  }

  try {
    const parsed = JSON.parse(value) as SerializedRichText;

    return parsed?.root?.type === 'root' ? parsed : null;
  } catch {
    return null;
  }
}

export function isEmptyRichText(value: string) {
  const parsed = parseRichText(value);

  if (!parsed) {
    return value.trim() === '';
  }

  return !hasContent(parsed.root);
}

/** A divider or an image carries no text but is still worth saving. */
const CONTENT_NODE_TYPES = new Set(['image', 'horizontalrule']);

function hasContent(node: SerializedRichTextNode): boolean {
  if (typeof node.text === 'string' && node.text.trim() !== '') {
    return true;
  }

  if (node.type !== undefined && CONTENT_NODE_TYPES.has(node.type)) {
    return true;
  }

  return (node.children ?? []).some(hasContent);
}

const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * A saved document is user input that `RichTextContent` renders straight into
 * `href` and `src`, so every URL read back out of it clears a scheme
 * allowlist first. Anything that fails to parse — a relative path included —
 * is treated as unverifiable and blanked rather than trusted.
 */
export function toSafeUrl(url: string | undefined) {
  if (!url) {
    return 'about:blank';
  }

  try {
    return SAFE_URL_PROTOCOLS.has(new URL(url).protocol) ? url : 'about:blank';
  } catch {
    return 'about:blank';
  }
}

/** Toolbar clicks must not pull focus, or the selection they act on is gone. */
export function keepSelection(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}
