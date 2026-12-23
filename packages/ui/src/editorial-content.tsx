import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type {Element, ElementContent, Root} from 'hast';

export function editorialUrl(value: string, externalOnly = false) {
  if (!value || /[\\\s\u0000-\u001f]/u.test(value)) return undefined;
  if (!externalOnly && (/^\/(?!\/)/.test(value) || /^#[\p{L}\p{N}_-]+$/u.test(value))) return value;
  if (!URL.canParse(value)) return undefined;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password ? url.href : undefined;
}

export const inlineImagePath = /^\/media\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function imageUrl(value: string) {
  return inlineImagePath.test(value) ? value : editorialUrl(value, true);
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function editorialPresentation(details: unknown) {
  const value = record(record(details).presentation);
  return {
    markdown: value.bodyFormat === 'Markdown',
    image: typeof value.image === 'string' ? imageUrl(value.image) : undefined,
    imageFit: value.imageFit === 'cover' ? 'cover' as const : 'contain' as const,
    alt: typeof value.alt === 'string' ? value.alt : '',
    caption: typeof value.caption === 'string' ? value.caption : '',
    byline: typeof value.byline === 'string' ? value.byline : '',
    sourceTitles: record(value.sourceTitles)
  };
}

export function readingMinutes(paragraphs: string[]) {
  const words = paragraphs.join(' ').match(/[\p{L}\p{M}\p{N}]+/gu)?.length ?? 0;
  return words >= 120 ? Math.ceil(words / 200) : undefined;
}

const element = (tagName: string, children: ElementContent[], properties: Element['properties'] = {}): Element =>
  ({type: 'element', tagName, properties, children});
const text = (value: string) => ({type: 'text', value} as const);

function editorialStructure(tocLabel?: string, outlineOnly = false) {
  return (tree: Root) => {
    function format(parent: Root | Element) {
      parent.children = parent.children.flatMap((node): typeof parent.children => {
        if (node.type === 'text' && node.value.includes('++')) {
          return node.value.split(/(\+\+[^+\n]+\+\+)/g).filter(Boolean).map((part) =>
            part.startsWith('++') && part.endsWith('++') && part.length > 4
              ? element('u', [text(part.slice(2, -2))]) : text(part));
        }
        if (node.type === 'element' && !['code', 'pre'].includes(node.tagName)) format(node);
        return [node];
      }) as ElementContent[];
    }
    format(tree);
    function plain(node: Root | Element): string {
      return node.children.map((child) => child.type === 'text' ? child.value : child.type === 'element' ? plain(child) : '').join('');
    }
    const headings: Element[] = [];
    let previous = 1;
    for (const node of tree.children) {
      if (node.type !== 'element' || !/^h[1-6]$/.test(node.tagName)) continue;
      const level = Math.max(2, Math.min(Number(node.tagName[1]), 4, previous + 1));
      node.tagName = `h${level}`;
      previous = level;
      if (!plain(node).trim()) continue;
      const id = `article-section-${headings.length + 1}`;
      node.properties.id = id;
      headings.push(element('li', [element('a', [text(plain(node))], {href: `#${id}`})]));
    }
    const showOutline = tocLabel && headings.length >= 3 &&
      (outlineOnly || (plain(tree).match(/[\p{L}\p{M}\p{N}]+/gu)?.length ?? 0) >= 350);
    if (outlineOnly) {
      tree.children = showOutline ? [element('details', [element('summary', [text(tocLabel)]), element('ol', headings)],
        {className: ['editorial-toc', 'article-outline'], open: true})] : [];
    } else if (showOutline) {
      tree.children.unshift(element('nav', [element('strong', [text(tocLabel)]), element('ol', headings)],
        {className: ['editorial-toc'], ariaLabel: tocLabel}));
    }
  };
}

export function EditorialOutline({paragraphs, label}: {paragraphs: string[]; label: string}) {
  return <Markdown skipHtml remarkPlugins={[remarkGfm]}
    rehypePlugins={[[editorialStructure, label, true]]}>{paragraphs.join('\n\n')}</Markdown>;
}

export function EditorialImage({src, alt, caption, priority = false}: {src: string; alt: string; caption?: string; priority?: boolean}) {
  const safe = imageUrl(src);
  if (!safe || !alt.trim()) return null;
  return <figure className="editorial-image">
    {/* CMS images use arbitrary HTTPS origins. Browser loading avoids a server-side image fetch. */}
    {/* eslint-disable-next-line @next/next/no-img-element -- no server-side proxy for CMS-supplied hosts */}
    <img src={safe} alt={alt} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" referrerPolicy="no-referrer"/>
    {caption && <figcaption>{caption}</figcaption>}
  </figure>;
}

export function EditorialBody({paragraphs, markdown, tocLabel, tableLabel = 'Scrollable table'}: {
  paragraphs: string[]; markdown?: boolean; tocLabel?: string; tableLabel?: string;
}) {
  return <div className={markdown ? 'editorial-body editorial-body-markdown' : 'editorial-body'}>
    {markdown ? <Markdown skipHtml remarkPlugins={[remarkGfm]} rehypePlugins={[[editorialStructure, tocLabel]]}
      urlTransform={(url, key) => (key === 'src' ? imageUrl(url) : editorialUrl(url)) ?? ''}
      components={{
        a: ({href, children}) => href ? <a href={href} rel={href.startsWith('https://') ? 'noopener noreferrer' : undefined}>{children}</a> : <>{children}</>,
        p: ({children, node}) => {
          const image = node?.children.length === 1 ? node.children[0] : undefined;
          if (image?.type === 'element' && image.tagName === 'img') {
            const {src, alt, title} = image.properties;
            return <EditorialImage src={String(src ?? '')} alt={String(alt ?? '')} caption={typeof title === 'string' ? title : undefined}/>;
          }
          return <p>{children}</p>;
        },
        img: ({alt}) => <>{alt}</>,
        table: ({children}) =>
          <div className="editorial-table" role="region" aria-label={tableLabel} tabIndex={0}><table>{children}</table></div>,
        blockquote: ({children}) => <blockquote className="editorial-note">{children}</blockquote>
      }}>{paragraphs.join('\n\n')}</Markdown> : paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
  </div>;
}
