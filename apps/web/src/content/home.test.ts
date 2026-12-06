import {describe, expect, it} from 'vitest';
import {homeContent} from './home';

describe('homepage fixtures', () => {
  it('keeps Gujarati and English section structures aligned', () => {
    expect(homeContent.gu.jobs).toHaveLength(homeContent.en.jobs.length);
    expect(homeContent.gu.resources).toHaveLength(homeContent.en.resources.length);
    expect(homeContent.gu.employee).toHaveLength(homeContent.en.employee.length);
    expect(homeContent.gu.schemes).toHaveLength(homeContent.en.schemes.length);
  });

  it('does not contain invented vacancy totals', () => {
    expect([...homeContent.gu.jobs, ...homeContent.en.jobs].every((job) => job.vacancies === '—')).toBe(true);
  });
});
