import {describe, expect, it} from 'vitest';
import {catalog, entryPath, homeLinks, matchEntries} from './public';

describe('public catalog', () => {
  it('provides the same unique detail URLs in both languages', () => {
    const guRoutes = catalog('gu').map(entryPath);
    expect(new Set(guRoutes).size).toBe(guRoutes.length);
    expect(catalog('en').map(entryPath)).toEqual(guRoutes);
  });

  it('resolves each homepage detail link', () => {
    const entries = new Set(catalog('gu').map(entryPath));
    const links = [
      homeLinks.feature, ...homeLinks.latest, ...homeLinks.updates,
      ...homeLinks.resources.filter((path) => path !== null),
      ...homeLinks.jobs.map((slug) => `/jobs/${slug}`),
      ...homeLinks.employees.map((slug) => `/employees/${slug}`),
      ...homeLinks.schemes.map((slug) => `/schemes/${slug}`)
    ];
    expect(links.filter((link) => !entries.has(link))).toEqual([]);
  });

  it('matches Unicode Gujarati and mixed-case English search', () => {
    expect(matchEntries(catalog('gu'), '  લાયકાત ભરતી  ', 'gu').map(entryPath)).toContain(homeLinks.feature);
    expect(matchEntries(catalog('en'), 'GOVERNMENT Genuine', 'en').map(entryPath)).toContain(homeLinks.feature);
    expect(matchEntries(catalog('gu'), 'xyzzy', 'gu')).toEqual([]);
  });
});
