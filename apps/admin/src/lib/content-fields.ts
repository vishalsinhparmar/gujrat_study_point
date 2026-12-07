import type {ContentKind} from '@gsp/database';

type Field = {
  id: string;
  label: string;
  required?: boolean;
  type?: 'text' | 'textarea' | 'date' | 'url';
  options?: readonly string[];
};

export const contentTypes: Record<ContentKind, {label: string; localized: readonly Field[]; shared: readonly Field[]}> = {
  JOB: {
    label: 'Recruitment', localized: [
      {id: 'department', label: 'Recruiting department', required: true},
      {id: 'position', label: 'Position or post name', required: true},
      {id: 'qualification', label: 'Eligibility and qualification', type: 'textarea', required: true},
      {id: 'selection', label: 'Selection process', type: 'textarea'},
      {id: 'fees', label: 'Application fees'},
      {id: 'salary', label: 'Pay or salary'},
      {id: 'age', label: 'Age requirements'}
    ], shared: []
  },
  EXAM: {
    label: 'Exam update',
    localized: [{id: 'board', label: 'Exam board', required: true}, {id: 'instructions', label: 'Exam or admit-card instructions', type: 'textarea'}],
    shared: [{id: 'stage', label: 'Update type', options: ['Notification', 'Application update', 'Admit card', 'Schedule', 'Other'], required: true}]
  },
  RESULT: {
    label: 'Result or answer key',
    localized: [{id: 'board', label: 'Issuing board', required: true}, {id: 'session', label: 'Exam session, year or paper code'}],
    shared: [{id: 'result-type', label: 'Result type', options: ['Result', 'Provisional answer key', 'Final answer key', 'Merit list'], required: true},
      {id: 'result-url', label: 'Official result or answer-key URL', type: 'url', required: true}]
  },
  SCHEME: {
    label: 'Government scheme', localized: [
      {id: 'department', label: 'Responsible department', required: true},
      {id: 'eligibility', label: 'Eligibility', type: 'textarea', required: true},
      {id: 'benefits', label: 'Benefits', type: 'textarea', required: true},
      {id: 'application-steps', label: 'How to apply', type: 'textarea', required: true}
    ], shared: [{id: 'scheme-url', label: 'Official service or scheme URL', type: 'url'}]
  },
  EMPLOYEE: {
    label: 'Employee update', localized: [
      {id: 'department', label: 'Issuing department', required: true},
      {id: 'coverage', label: 'Employees covered', type: 'textarea', required: true}
    ], shared: [{id: 'reference-number', label: 'Circular or resolution number'}, {id: 'effective-date', label: 'Effective date', type: 'date'}]
  },
  ARTICLE: {
    label: 'Article',
    localized: [{id: 'byline', label: 'Byline'}, {id: 'takeaway', label: 'Key takeaway', type: 'textarea'}],
    shared: []
  },
  STUDY: {
    label: 'Study material',
    localized: [{id: 'subject', label: 'Subject', required: true}, {id: 'audience', label: 'Target exam or grade'}],
    shared: [{id: 'format', label: 'Resource format', options: ['Notes', 'Practice set', 'Previous paper', 'PDF', 'Other'], required: true},
      {id: 'resource-url', label: 'Resource URL', type: 'url'}]
  },
  GK: {
    label: 'General knowledge',
    localized: [{id: 'topic', label: 'Topic', required: true}, {id: 'answers', label: 'Answer notes', type: 'textarea'}],
    shared: [{id: 'difficulty', label: 'Difficulty', options: ['Beginner', 'Intermediate', 'Advanced']}]
  },
  CURRENT_AFFAIRS: {
    label: 'Current affairs',
    localized: [{id: 'topic', label: 'Topic', required: true}, {id: 'significance', label: 'Why it matters', type: 'textarea'}],
    shared: [{id: 'event-date', label: 'Event date', type: 'date', required: true}]
  }
};

export const kindOptions = Object.keys(contentTypes) as ContentKind[];
export const languageLabels = {gu: 'Gujarati', en: 'English'} as const;
export const textFields = [
  {id: 'title', label: 'Title', size: 250, rows: 0},
  {id: 'slug', label: 'URL slug', size: 160, rows: 0},
  {id: 'summary', label: 'Summary', size: 1500, rows: 3},
  {id: 'body', label: 'Body', size: 30_000, rows: 9},
  {id: 'seo-title', label: 'SEO title', size: 250, rows: 0},
  {id: 'seo-description', label: 'SEO description', size: 500, rows: 2}
] as const;

export type EditorValues = Record<string, string>;
export type EditorState = {
  attempt: number;
  values?: EditorValues;
  errors: Record<string, string>;
};
export type TaxonomyOption = {slug: string; label: string};

export function storedDetails(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {shared: {}, localized: {}};
  const data = value as {editorial?: {shared?: Record<string, string>; localized?: Record<string, string>}};
  return {shared: data.editorial?.shared ?? {}, localized: data.editorial?.localized ?? {}};
}
