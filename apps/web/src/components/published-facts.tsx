import {editorialUrl} from '@gsp/ui';
import type {Locale} from '@/content/public';

const fields: Record<string, [gu: string, en: string]> = {
  department: ['વિભાગ', 'Department'], position: ['પદ', 'Position'], qualification: ['લાયકાત', 'Qualifications'],
  selection: ['પસંદગી પ્રક્રિયા', 'Selection process'], fees: ['અરજી ફી', 'Application fees'],
  salary: ['પગાર', 'Pay or salary'], age: ['વય મર્યાદા', 'Age requirements'],
  board: ['પરીક્ષા બોર્ડ', 'Exam board'], instructions: ['સૂચનાઓ', 'Instructions'],
  stage: ['અપડેટનો પ્રકાર', 'Update type'], session: ['પરીક્ષા સત્ર', 'Exam session'],
  'result-type': ['પરિણામનો પ્રકાર', 'Result type'], 'result-url': ['સત્તાવાર પરિણામ', 'Official result'],
  eligibility: ['પાત્રતા', 'Eligibility'], benefits: ['લાભ', 'Benefits'],
  'application-steps': ['અરજી કરવાની રીત', 'How to apply'], 'scheme-url': ['યોજનાની સત્તાવાર લિંક', 'Official scheme link'],
  coverage: ['લાગુ પડતા કર્મચારીઓ', 'Employees covered'], 'reference-number': ['પરિપત્ર નંબર', 'Circular number'],
  'effective-date': ['અમલની તારીખ', 'Effective date'], takeaway: ['મુખ્ય મુદ્દો', 'Key takeaway'],
  subject: ['વિષય', 'Subject'], audience: ['લક્ષિત પરીક્ષા અથવા ધોરણ', 'Target exam or grade'],
  format: ['સામગ્રીનો પ્રકાર', 'Resource format'], 'resource-url': ['સામગ્રીની લિંક', 'Study resource'],
  topic: ['વિષય', 'Topic'], answers: ['જવાબની નોંધ', 'Answer notes'],
  difficulty: ['કઠિનતાનું સ્તર', 'Difficulty'], significance: ['મહત્ત્વ', 'Why it matters'],
  'event-date': ['ઘટનાની તારીખ', 'Event date']
};

export function publishedEditorial(details: unknown) {
  if (!details || typeof details !== 'object' || !('editorial' in details) ||
    !details.editorial || typeof details.editorial !== 'object') return {};
  const data = details.editorial as {shared?: Record<string, unknown>; localized?: Record<string, unknown>};
  return {...data.shared, ...data.localized};
}

export function PublishedFacts({details, locale}: {details: unknown; locale: Locale}) {
  const data = publishedEditorial(details);
  const rows = Object.entries(fields).flatMap(([key, label]) => {
    const value = data[key];
    if (typeof value !== 'string' || !value.trim()) return [];
    const href = key.endsWith('-url') ? editorialUrl(value, true) : undefined;
    if (key.endsWith('-url') && !href) return [];
    const name = label[locale === 'gu' ? 0 : 1];
    return [<div key={key}><dt>{name}</dt><dd>{href ? <a rel="noopener noreferrer" className="public-link" href={href}>{name}</a> : value}</dd></div>];
  });
  return rows.length ? <dl className="detail-facts">{rows}</dl> : null;
}
