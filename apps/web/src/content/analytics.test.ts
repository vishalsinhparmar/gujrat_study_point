import {describe, expect, it} from 'vitest';
import {analyticsPage} from './analytics';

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
});
