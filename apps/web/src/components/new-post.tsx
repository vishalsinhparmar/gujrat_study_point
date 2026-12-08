import type {Locale} from '@/content/public';

export function NewPost({publishedAt, locale}: {publishedAt: string; locale: Locale}) {
  const age = Date.now() - Date.parse(publishedAt);
  if (!(age >= 0 && age < 7 * 24 * 60 * 60 * 1000)) return null;
  return <span className="new-post">{locale === 'gu' ? 'નવું' : 'New'}</span>;
}
