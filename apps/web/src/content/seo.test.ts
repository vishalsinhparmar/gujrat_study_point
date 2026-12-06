import {describe, expect, it} from 'vitest';
import {canIndex, serializeJsonLd, siteOrigin} from './seo';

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
});
