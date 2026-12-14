import type { Node, Parent } from 'unist';

interface AstNode extends Node {
  type: string;
  value?: string;
  children?: AstNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

type CalloutVariant = 'info' | 'warning' | 'tip' | 'conclusion';

export interface RemarkQuestionMarkdownOptions {
  allowCallouts?: boolean;
}

const CALLOUT_REGEX =
  /^\[!(NOTE|INFO|WARNING|CAUTION|TIP|HINT|IMPORTANT|SUMMARY|CONCLUSION)\](?:[ \t]+([^\r\n]*))?(?:\r?\n|$)/i;

const INLINE_OPEN_TAG_REGEX = /^<(sub|sup)>$/i;
const INLINE_SELF_PAIR_REGEX = /^<(sub|sup)>([^<>]+)<\/\1>$/i;

const BLOCK_CONTAINERS = new Set(['root', 'blockquote', 'list', 'listItem']);

const mapCalloutMeta = (rawKind: string): { variant: CalloutVariant; defaultTitle: string } => {
  const upper = rawKind.toUpperCase();
  if (upper === 'WARNING' || upper === 'CAUTION') {
    return { variant: 'warning', defaultTitle: 'Cảnh báo' };
  }
  if (upper === 'TIP' || upper === 'HINT') {
    return { variant: 'tip', defaultTitle: 'Gợi ý' };
  }
  if (upper === 'IMPORTANT' || upper === 'SUMMARY' || upper === 'CONCLUSION') {
    return { variant: 'conclusion', defaultTitle: 'Kết luận' };
  }
  return { variant: 'info', defaultTitle: 'Thông tin' };
};

const transformCalloutBlockquote = (node: AstNode): void => {
  if (node.type !== 'blockquote' || !Array.isArray(node.children) || node.children.length === 0) {
    return;
  }

  const firstChild = node.children[0];
  if (
    firstChild.type !== 'paragraph' ||
    !Array.isArray(firstChild.children) ||
    firstChild.children.length === 0
  ) {
    return;
  }

  const firstInline = firstChild.children[0];
  if (firstInline.type !== 'text' || typeof firstInline.value !== 'string') {
    return;
  }

  const match = firstInline.value.match(CALLOUT_REGEX);
  if (!match) return;

  const { variant, defaultTitle } = mapCalloutMeta(match[1]);
  const customTitle = match[2]?.trim();
  const title = customTitle || defaultTitle;

  const remaining = firstInline.value.slice(match[0].length);
  if (remaining.length > 0) {
    firstInline.value = remaining;
  } else {
    firstChild.children.shift();
    if (firstChild.children[0]?.type === 'break') {
      firstChild.children.shift();
    }
    if (firstChild.children.length === 0) {
      node.children.shift();
    }
  }

  node.data = {
    ...(node.data ?? {}),
    hProperties: {
      ...(node.data?.hProperties ?? {}),
      'data-callout': variant,
      'data-callout-title': title,
    },
  };
};

/**
 * Converts whitelisted <sub>/<sup> pairs into safe inline elements, and turns every
 * remaining raw HTML node into literal text so legacy strings like `<div>` or `Vector<int>`
 * are preserved safely instead of being silently stripped or executed as HTML.
 */
const transformInlineChildren = (children: AstNode[]): AstNode[] => {
  const result: AstNode[] = [];
  let i = 0;

  while (i < children.length) {
    const node = children[i];

    if (node.type === 'html' && typeof node.value === 'string') {
      const trimmed = node.value.trim();

      const pairMatch = trimmed.match(INLINE_SELF_PAIR_REGEX);
      if (pairMatch) {
        const tag = pairMatch[1].toLowerCase();
        result.push({
          type: 'richInlineTag',
          data: { hName: tag },
          children: [{ type: 'text', value: pairMatch[2] }],
        });
        i += 1;
        continue;
      }

      const openMatch = trimmed.match(INLINE_OPEN_TAG_REGEX);
      if (openMatch) {
        const tag = openMatch[1].toLowerCase();
        const closePattern = new RegExp(`^</${tag}>$`, 'i');
        let closeIdx = -1;
        for (let j = i + 1; j < children.length; j += 1) {
          const candidate = children[j];
          if (candidate.type === 'html' && typeof candidate.value === 'string') {
            if (closePattern.test(candidate.value.trim())) {
              closeIdx = j;
              break;
            }
          }
        }

        if (closeIdx !== -1) {
          const inner = transformInlineChildren(children.slice(i + 1, closeIdx));
          result.push({
            type: 'richInlineTag',
            data: { hName: tag },
            children: inner,
          });
          i = closeIdx + 1;
          continue;
        }
      }

      // Any non-whitelisted or unclosed HTML tag -> render safely as literal text
      result.push({ type: 'text', value: node.value });
      i += 1;
      continue;
    }

    if (Array.isArray(node.children)) {
      node.children = transformInlineChildren(node.children);
    }
    result.push(node);
    i += 1;
  }

  return result;
};

const transformBlockChildren = (children: AstNode[], allowCallouts: boolean): AstNode[] => {
  const result: AstNode[] = [];

  for (const node of children) {
    if (node.type === 'html' && typeof node.value === 'string') {
      // Preserve block-level raw HTML (e.g. a line starting with <div>) as safe literal text
      result.push({
        type: 'paragraph',
        children: [{ type: 'text', value: node.value }],
      });
      continue;
    }

    transformNode(node, allowCallouts);
    result.push(node);
  }

  return result;
};

const transformNode = (node: AstNode, allowCallouts: boolean): void => {
  if (Array.isArray(node.children)) {
    if (BLOCK_CONTAINERS.has(node.type)) {
      node.children = transformBlockChildren(node.children, allowCallouts);
    } else {
      node.children = transformInlineChildren(node.children);
    }
  }

  if (allowCallouts && node.type === 'blockquote') {
    transformCalloutBlockquote(node);
  }
};

/**
 * Safe remark plugin for Quiz questions & options:
 * - Whitelists inline <sub> and <sup> without enabling raw HTML
 * - Converts all other HTML nodes (e.g. `<div>`, `Vector<int>`, `<script>`) into plain text
 * - Optionally supports callout blockquotes ([!NOTE], [!TIP], [!WARNING], [!CONCLUSION]) in block mode
 */
export function remarkQuestionMarkdown(options?: RemarkQuestionMarkdownOptions) {
  const allowCallouts = options?.allowCallouts ?? true;
  return (tree: Parent) => {
    transformNode(tree as AstNode, allowCallouts);
  };
}
