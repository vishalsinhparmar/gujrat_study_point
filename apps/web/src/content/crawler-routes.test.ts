import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {GET as robots} from '../app/robots.txt/route';
import sitemap from '../app/sitemap';
import {getSitemapEntries} from './published-api';

vi.mock('./published-api', async (importOriginal) => ({
  ...await importOriginal<typeof import('./published-api')>(),
  getSitemapEntries: vi.fn()
}));

const origin = 'https://study.example.test';
const catalog = vi.mocked(getSitemapEntries);
const date = '2026-12-11T08:00:00.000Z';
const article = {
  kind: 'ARTICLE' as const,
  slug: 'study-guide',
  updatedAt: date,
  translations: [{locale: 'gu' as const, slug: 'study-guide'}]
};
const articleUrl = `${origin}/gu/published/articles/study-guide`;

beforeEach(() => {
  catalog.mockReset();
  vi.stubEnv('SITE_INDEXING', 'true');
  vi.stubEnv('SITE_ORIGIN', origin);
  vi.stubEnv('CONTENT_API_ORIGIN', 'http://127.0.0.1:4000');
});

afterEach(() => vi.unstubAllEnvs());

describe('crawler endpoint reliability', () => {
  it('includes current CMS content and its canonical translation and modification date', async () => {
    catalog.mockImplementation(async (locale) => locale === 'gu' ? [article] : []);
    expect(await sitemap()).toContainEqual({
      url: articleUrl,
      lastModified: date,
      alternates: {languages: {gu: articleUrl}}
    });
  });

  it.each(['TimeoutError', 'ServiceUnavailable'])('returns fixed public routes during a %s without stale CMS links', async (name) => {
    // Establish a successful response, then simulate one failing locale.
    catalog.mockImplementation(async (locale) => locale === 'gu' ? [article] : []);
    expect((await sitemap()).some(({url}) => url === articleUrl)).toBe(true);
    catalog.mockImplementation(async (locale) => {
      if (locale === 'en') throw new DOMException('Catalog unavailable', name);
      return [article];
    });
    const fallback = await sitemap();
    expect(fallback).toEqual(expect.arrayContaining([
      expect.objectContaining({url: `${origin}/gu`}),
      expect.objectContaining({url: `${origin}/en`})
    ]));
    expect(fallback.every(({url}) => !url.includes('/published/'))).toBe(true);
    catalog.mockResolvedValue([]);
    expect(await sitemap()).toEqual(fallback);
  });

  it('serves robots from settings without consulting the catalog and prevents caching', async () => {
    const response = robots();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toContain(`Sitemap: ${origin}/sitemap.xml`);
    expect(catalog).not.toHaveBeenCalled();
  });

  it('keeps robots and sitemap closed with indexing disabled', async () => {
    vi.stubEnv('SITE_INDEXING', 'false');
    expect(await sitemap()).toEqual([]);
    expect(await robots().text()).toBe('User-Agent: *\nDisallow: /\n');
    expect(catalog).not.toHaveBeenCalled();
  });
});
