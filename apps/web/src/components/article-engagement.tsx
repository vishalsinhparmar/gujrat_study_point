'use client';

import {Download, Eye, Heart} from 'lucide-react';
import {useEffect, useState, useSyncExternalStore} from 'react';
import {readChoice, subscribe} from './public-analytics';

type Counts = {views: number; likes: number; downloads: number; liked: boolean};

export function ArticleEngagement({locale, endpoint, download, enabled}: {
  locale: 'gu' | 'en'; endpoint: string; download: boolean; enabled: boolean;
}) {
  const gu = locale === 'gu';
  const consent = useSyncExternalStore(subscribe, readChoice, () => null) === 'allow';
  const [counts, setCounts] = useState<Counts | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const number = new Intl.NumberFormat(gu ? 'gu-IN-u-nu-gujr' : 'en-IN');
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetch(`${endpoint}/engagement`, {cache: 'no-store', signal: controller.signal})
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data && !controller.signal.aborted) setCounts(data); }).catch(() => undefined);
    return () => controller.abort();
  }, [enabled, endpoint]);

  useEffect(() => {
    if (!enabled || !consent) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      timer = setTimeout(() => {
        if (readChoice() !== 'allow' || document.visibilityState !== 'visible') return;
        document.removeEventListener('visibilitychange', schedule);
        fetch(`${endpoint}/engagement/view`, {method: 'POST', signal: controller.signal})
          .then(response => response.ok ? response.json() : null)
          .then(data => { if (data && !controller.signal.aborted) setCounts(data); }).catch(() => undefined);
      }, 8000);
    };
    document.addEventListener('visibilitychange', schedule);
    schedule();
    return () => {
      clearTimeout(timer);
      controller.abort();
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [enabled, consent, endpoint]);

  async function like() {
    if (busy || !counts) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = await fetch(`${endpoint}/engagement/${counts.liked ? 'unlike' : 'like'}`, {method: 'POST'});
      if (!result.ok) throw new Error();
      setCounts(await result.json());
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return <div className="article-action-row no-article-print">
    {counts && <>
      <span className="article-count"><Eye size={17} aria-hidden/> {number.format(counts.views)} {gu ? 'વાંચન' : 'views'}</span>
      <button className="public-button secondary" type="button" disabled={busy} aria-pressed={counts.liked} onClick={() => void like()}>
        <Heart size={17} aria-hidden/> {number.format(counts.likes)} {gu ? 'પસંદ' : 'likes'}
      </button>
      <span className="article-count"><Download size={17} aria-hidden/> {number.format(counts.downloads)} {gu ? 'PDF ડાઉનલોડ' : 'PDF downloads'}</span>
    </>}
    {download && (consent && enabled
      ? <form action={`${endpoint}/pdf`} method="post"><button className="public-button" type="submit"><Download size={17} aria-hidden/> {gu ? 'PDF ડાઉનલોડ કરો' : 'Download PDF'}</button></form>
      : <a className="public-button" href={`${endpoint}/pdf`}><Download size={17} aria-hidden/> {gu ? 'PDF ડાઉનલોડ કરો' : 'Download PDF'}</a>)}
    {failed && <span role="status">{gu ? 'બદલાવ સાચવી શકાયો નથી.' : 'Could not save the change.'}</span>}
  </div>;
}
