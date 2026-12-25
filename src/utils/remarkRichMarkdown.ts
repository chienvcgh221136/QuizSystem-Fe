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

const CALLOUT_REGEX =
  /^\[!(NOTE|INFO|WARNING|CAUTION|LUU-Y|LUU_Y|LƯU-Ý|LƯU_Ý|TIP|HINT|IMPORTANT|SUMMARY|CONCLUSION)\](?:[ \t]+([^\r\n]*))?(?:\r?\n|$)/i;

const OPEN_DETAILS_REGEX =
  /^<details(\s+open)?\s*>(?:\s*<summary>([\s\S]*?)<\/summary>)?\s*$/i;
const SUMMARY_ONLY_REGEX = /^<summary>([\s\S]*?)<\/summary>\s*$/i;
const CLOSE_DETAILS_REGEX = /^<\/details>\s*$/i;

const INLINE_OPEN_TAG_REGEX = /^<(sub|sup)>$/i;
const INLINE_SELF_PAIR_REGEX = /^<(sub|sup)>([^<>]+)<\/\1>$/i;

const mapCalloutMeta = (rawKind: string): { variant: CalloutVariant; defaultTitle: string } => {
  const upper = rawKind.toUpperCase();
  if (upper === 'LUU-Y' || upper === 'LUU_Y' || upper === 'LƯU-Ý' || upper === 'LƯU_Ý') {
    return { variant: 'warning', defaultTitle: 'Lưu ý' };
  }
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

const stripTagsPlain = (raw: string): string => raw.replace(/<[^>]+>/g, '').trim();

const transformInlineSubSup = (children: AstNode[]): AstNode[] => {
  const result: AstNode[] = [];
  let i = 0;

  while (i < children.length) {
    const node = children[i];

    if (node.type === 'html' && typeof node.value === 'string') {
      const pairMatch = node.value.trim().match(INLINE_SELF_PAIR_REGEX);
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

      const openMatch = node.value.trim().match(INLINE_OPEN_TAG_REGEX);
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
          const inner = transformInlineSubSup(children.slice(i + 1, closeIdx));
          result.push({
            type: 'richInlineTag',
            data: { hName: tag },
            children: inner,
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    if (Array.isArray(node.children)) {
      node.children = transformNodeChildren(node);
    }
    result.push(node);
    i += 1;
  }

  return result;
};

const transformDetailsBlocks = (children: AstNode[]): AstNode[] => {
  const result: AstNode[] = [];
  let i = 0;

  while (i < children.length) {
    const node = children[i];

    if (node.type === 'html' && typeof node.value === 'string') {
      const openMatch = node.value.trim().match(OPEN_DETAILS_REGEX);
      if (openMatch) {
        const hasOpenAttr = Boolean(openMatch[1]);
        let summaryText = openMatch[2] ? stripTagsPlain(openMatch[2]) : '';
        let scan = i + 1;

        if (!summaryText && scan < children.length) {
          const nextNode = children[scan];
          if (nextNode.type === 'html' && typeof nextNode.value === 'string') {
            const sumMatch = nextNode.value.trim().match(SUMMARY_ONLY_REGEX);
            if (sumMatch) {
              summaryText = stripTagsPlain(sumMatch[1]);
              scan += 1;
            }
          }
        }

        const bodyNodes: AstNode[] = [];
        let depth = 1;
        let closed = false;

        while (scan < children.length) {
          const cur = children[scan];
          if (cur.type === 'html' && typeof cur.value === 'string') {
            const trimmed = cur.value.trim();
            if (OPEN_DETAILS_REGEX.test(trimmed)) {
              depth += 1;
            } else if (CLOSE_DETAILS_REGEX.test(trimmed)) {
              depth -= 1;
              if (depth === 0) {
                closed = true;
                scan += 1;
                break;
              }
            }
          }
          bodyNodes.push(cur);
          scan += 1;
        }

        const transformedBody = transformDetailsBlocks(bodyNodes).map((child) => {
          transformNode(child);
          return child;
        });

        const shouldOpen = hasOpenAttr || !closed;
        const detailsNode: AstNode = {
          type: 'richDetails',
          data: {
            hName: 'details',
            hProperties: {
              className: ['qc-md-details'],
              ...(shouldOpen ? { open: true } : {}),
            },
          },
          children: [
            {
              type: 'richSummary',
              data: {
                hName: 'summary',
                hProperties: { className: ['qc-md-summary'] },
              },
              children: [{ type: 'text', value: summaryText || 'Xem chi tiết' }],
            },
            {
              type: 'richDetailsBody',
              data: {
                hName: 'div',
                hProperties: { className: ['qc-md-details-body'] },
              },
              children: transformedBody,
            },
          ],
        };

        result.push(detailsNode);
        i = scan;
        continue;
      }
    }

    transformNode(node);
    result.push(node);
    i += 1;
  }

  return result;
};

const transformCalloutBlockquote = (node: AstNode): void => {
  if (node.type !== 'blockquote' || !Array.isArray(node.children) || node.children.length === 0) {
    return;
  }

  const firstChild = node.children[0];
  if (firstChild.type !== 'paragraph' || !Array.isArray(firstChild.children) || firstChild.children.length === 0) {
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

const BLOCK_CONTAINERS = new Set(['root', 'blockquote', 'listItem', 'richDetailsBody']);

const transformNodeChildren = (node: AstNode): AstNode[] => {
  if (!Array.isArray(node.children)) return [];
  if (BLOCK_CONTAINERS.has(node.type)) {
    return transformDetailsBlocks(node.children);
  }
  return transformInlineSubSup(node.children);
};

const transformNode = (node: AstNode): void => {
  if (Array.isArray(node.children)) {
    node.children = transformNodeChildren(node);
  }
  if (node.type === 'blockquote') {
    transformCalloutBlockquote(node);
  }
};

/**
 * Safe remark plugin adding support for:
 * - Inline <sub> and <sup> tags without enabling raw HTML
 * - Collapsible <details><summary>...</summary>...</details> blocks with full Markdown/Math inside
 * - GitHub-style callout blockquotes ([!NOTE], [!INFO], [!WARNING], [!CAUTION], [!TIP], [!HINT], [!IMPORTANT], [!SUMMARY], [!CONCLUSION])
 */
export function remarkRichMarkdown() {
  return (tree: Parent) => {
    transformNode(tree as AstNode);
  };
}
