import sanitizeHtml from 'sanitize-html';
import { slugifyVi } from '@yduoc/shared';

const RICH_TEXT_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'hr',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'sub',
    'sup',
    'mark',
    'code',
    'ul',
    'ol',
    'li',
    'h2',
    'h3',
    'h4',
    'blockquote',
    'a',
    'img',
    'figure',
    'figcaption',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'caption',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height'],
    th: ['colspan', 'rowspan', 'scope'],
    td: ['colspan', 'rowspan'],
    h2: ['id'],
    h3: ['id'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['https'] },
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    a: (tagName, attribs) => {
      const href = attribs.href ?? '';
      const external = /^https?:\/\//i.test(href);
      return {
        tagName,
        attribs: {
          ...attribs,
          ...(external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {}),
        },
      };
    },
  },
  exclusiveFilter: (frame) => frame.tag === 'img' && !isAllowedImageSrc(frame.attribs.src),
};

/** Ảnh trong rich text: chỉ ảnh từ media của hệ thống (đường dẫn tương đối) hoặc https. */
function isAllowedImageSrc(src: string | undefined): boolean {
  if (!src) return false;
  return src.startsWith('/api/v1/media/') || src.startsWith('https://');
}

/** Sanitize rich text trước khi lưu (SYSTEM_ARCHITECTURE §9 – chống XSS). */
export function sanitizeRichText(html: string): string {
  return sanitizeHtml(html, RICH_TEXT_OPTIONS).trim();
}

/** Chuyển HTML sang text thuần (tìm kiếm, diff, meta). */
export function htmlToText(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

/** Gắn id cho h2/h3 (đã sanitize) và trả về mục lục. */
export function buildToc(sanitizedHtml: string): { html: string; toc: TocItem[] } {
  const toc: TocItem[] = [];
  const used = new Map<string, number>();
  const html = sanitizedHtml.replace(
    /<h([23])(?:\s[^>]*)?>([\s\S]*?)<\/h\1>/g,
    (_m, lvl: string, inner: string) => {
      const text = htmlToText(inner);
      if (!text) return `<h${lvl}>${inner}</h${lvl}>`;
      const base = slugifyVi(text, 60) || 'muc';
      const count = used.get(base) ?? 0;
      used.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count + 1}`;
      toc.push({ id, text, level: lvl === '2' ? 2 : 3 });
      return `<h${lvl} id="${id}">${inner}</h${lvl}>`;
    },
  );
  return { html, toc };
}
