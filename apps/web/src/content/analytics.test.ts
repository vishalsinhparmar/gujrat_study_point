import {describe, expect, it} from 'vitest';
import {analyticsId, analyticsPage, createPageViews} from './analytics';

describe('analytics page paths', () => {
  it('preserves the locale and public section while removing visitor-supplied values', () => {
    expect(analyticsPage('/gu/published/articles/sensitive-name?q=private#private')).toBe('/gu/published/articles/detail');
    expect(analyticsPage('/en/search?q=private')).toBe('/en/search');
    expect(analyticsPage('/gu/published?topic=private')).toBe('/gu/published');
    expect(analyticsPage('/en/')).toBe('/en');
  });

  it('excludes admin and unknown paths', () => {
    expect(analyticsPage('/admin')).toBeNull();
    expect(analyticsPage('/gu/published/private/private')).toBeNull();
    expect(analyticsPage('/en/contact/private')).toBeNull();
  });

  it('enables only valid production measurement IDs', () => {
    expect(analyticsId('production', ' G-YMN0KKGMFW ')).toBe('G-YMN0KKGMFW');
    expect(analyticsId('production', 'UA-123')).toBeUndefined();
    expect(analyticsId('production', undefined)).toBeUndefined();
    expect(analyticsId('development', 'G-YMN0KKGMFW')).toBeUndefined();
  });

  it('deduplicates repeated renders and query changes while tracking navigation and renewed consent', () => {
    const views = createPageViews();
    expect(views.next('/gu/published?topic=private')).toBe('/gu/published');
    expect(views.next('/gu/published/?topic=another')).toBeNull();
    expect(views.next('/gu/published/articles/first')).toBe('/gu/published/articles/detail');
    expect(views.next('/gu/published/articles/second')).toBe('/gu/published/articles/detail');
    expect(views.next('/en/published')).toBe('/en/published');
    expect(views.next('/gu/published')).toBe('/gu/published');
    views.reset();
    expect(views.next('/gu/published')).toBe('/gu/published');
  });
});
