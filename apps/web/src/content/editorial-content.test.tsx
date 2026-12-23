import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import {EditorialBody, EditorialOutline, editorialUrl} from '@gsp/ui';

describe('CMS editorial rendering', () => {
  it('preserves the literal text and boundaries of legacy paragraphs', () => {
    const html = renderToStaticMarkup(<EditorialBody paragraphs={['## Existing line', '**Existing text**']}/>);
    expect(html).not.toContain('editorial-body-markdown');
    expect(html).toContain('<p>## Existing line</p><p>**Existing text**</p>');
  });

  it('uses Markdown spacing for loose numbered lists copied from documents', () => {
    const html = renderToStaticMarkup(<EditorialBody markdown paragraphs={[
      '## પાત્રતા\n\n1. પ્રથમ શરત.\n\n2. બીજી શરત.'
    ]}/>);
    expect(html).toContain('editorial-body-markdown');
    expect(html).toMatch(/<ol>\s*<li>\s*<p>પ્રથમ શરત\.<\/p>/);
  });

  it('renders Markdown with heading IDs, contents, tables, notes, and captioned images', () => {
    const html = renderToStaticMarkup(<EditorialBody markdown tocLabel="In this article" paragraphs={[
      '## Introduction', 'A word '.repeat(200), '### Details',
      '**bold** *italic* ++underlined++', '- First\n- Second', '> **Note:** Verify the date.',
      '| Name | Date |\n| --- | --- |\n| Item | Today |', '#### Resources',
      '![A book](https://example.org/image.png "An open book")'
    ]}/>);
    expect(html).toContain('aria-label="In this article"');
    expect(html).toContain('href="#article-section-3"');
    expect(html).toContain('<u>underlined</u>');
    expect(html).toContain('<table>');
    expect(html).toContain('<blockquote');
    expect(html).toContain('<figcaption>An open book</figcaption>');
  });

  it('blocks raw HTML, unsafe URLs, and browser-dependent external links', () => {
    const html = renderToStaticMarkup(<EditorialBody markdown paragraphs={[
      '<script>alert(1)</script>',
      '[Unsafe](javascript:alert%281%29) [Local](/gu) [Official](https://example.org)'
    ]}/>);
    expect(html).not.toMatch(/<script|javascript:/);
    expect(html).toContain('href="/gu"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(editorialUrl('//example.org')).toBeUndefined();
    expect(editorialUrl('https://user:secret@example.org')).toBeUndefined();
  });

  it('keeps the collapsible article outline linked to the same bilingual body anchors', () => {
    const paragraphs = ['## નર્મદા', 'Body', '### તાપી', 'Details', '## References'];
    const outline = renderToStaticMarkup(<EditorialOutline paragraphs={paragraphs} label="આ લેખમાં"/>);
    const article = renderToStaticMarkup(<EditorialBody markdown paragraphs={paragraphs}/>);
    expect(outline).toContain('<summary>આ લેખમાં</summary>');
    expect(outline).not.toContain('<p>Body</p>');
    expect(article).not.toContain('class="editorial-toc"');
    for (const index of [1, 2, 3]) {
      expect(outline).toContain(`href="#article-section-${index}"`);
      expect(article).toContain(`id="article-section-${index}"`);
    }
  });
});
