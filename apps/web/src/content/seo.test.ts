import {describe, expect, it, vi} from 'vitest';
import {canIndex, serializeJsonLd, shareMetadata, siteOrigin} from './seo';

describe('public indexing', () => {
  const env = {SITE_ORIGIN: 'https://study.example.test', CONTENT_API_ORIGIN: 'http://127.0.0.1:4000'};

  it('requires an explicit opt-in, a valid HTTPS canonical origin and an API origin', () => {
    expect(canIndex(env)).toBe(false);
    expect(canIndex({...env, SITE_INDEXING: 'true'})).toBe(true);
    expect(canIndex({...env, SITE_INDEXING: 'true', SITE_ORIGIN: 'http://study.example.test'})).toBe(false);
    expect(canIndex({...env, SITE_INDEXING: 'true', CONTENT_API_ORIGIN: 'invalid'})).toBe(false);
    expect(canIndex({...env, SITE_INDEXING: 'true', CONTENT_API_ORIGIN: ''})).toBe(false);
  });

  it('rejects origins with credentials, paths or query parameters', () => {
    for (const value of ['https://u:p@study.example.test', 'https://study.example.test/path', 'https://study.example.test/?q=x']) {
      expect(siteOrigin(value)).toBeUndefined();
    }
  });

  it('serializes editorial text safely inside a JSON-LD script', () => {
    const data = {headline: '</script><article>ગુજરાતી</article>'};
    const serialized = serializeJsonLd(data);
    expect(serialized).not.toContain('<');
    expect(JSON.parse(serialized)).toEqual(data);
  });

  it('uses the canonical origin and a real cover or the brand social image', () => {
    vi.stubEnv('SITE_ORIGIN', 'https://study.example.test');
    try {
      const cover = {url: 'https://images.example.test/article.png', alt: 'Article cover'};
      const article = shareMetadata('/gu/published/articles/article', 'Title', 'Description', 'gu', cover);
      expect(article.openGraph?.url?.toString()).toBe('https://study.example.test/gu/published/articles/article');
      expect(article.openGraph?.images).toEqual([cover]);
      const uploaded = shareMetadata('/gu/published/articles/article', 'Title', 'Description', 'gu',
        {url: '/media/12345678-1234-1234-1234-123456789abc', alt: 'Uploaded cover'});
      expect(uploaded.openGraph?.images).toEqual([{
        url: 'https://study.example.test/media/12345678-1234-1234-1234-123456789abc', alt: 'Uploaded cover'
      }]);
      const homepage = shareMetadata('/en', 'Title', 'Description', 'en');
      expect(homepage.openGraph?.images).toEqual([expect.objectContaining({url: new URL('https://study.example.test/social-image.png')})]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
