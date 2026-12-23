'use client';

import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {ArrowUp, Bookmark, Link2, MessageCircle, Printer, Share2} from 'lucide-react';

export function ArticleActions({locale, title, path, canonical, autoPrint}: {
  locale: 'gu' | 'en'; title: string; path: string; canonical?: string; autoPrint: boolean;
}) {
  const gu = locale === 'gu';
  const [feedback, setFeedback] = useState('');
  const [readyToPrint, setReadyToPrint] = useState(false);
  const [copyFallback, setCopyFallback] = useState('');
  const attempted = useRef(false);
  const key = `gsp:bookmark:${path}`;

  const subscribe = useCallback((notify: () => void) => {
    window.addEventListener('storage', notify);
    window.addEventListener('gsp:bookmark', notify);
    return () => {
      window.removeEventListener('storage', notify);
      window.removeEventListener('gsp:bookmark', notify);
    };
  }, []);
  const saved = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key) === '1'; } catch { return false; }
  }, () => false);

  const print = useCallback(async (allowMissing = false) => {
    const images = Array.from(document.querySelectorAll<HTMLImageElement>('.print-article img'));
    images.forEach(image => { image.loading = 'eager'; });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const complete = Promise.all([document.fonts.ready, ...images.map(image => image.decode())]).then(() => true, () => false);
      const ready = await Promise.race([complete, new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), 3500); })]);
      if (!ready && !allowMissing) {
        setReadyToPrint(true);
        setFeedback(gu ? 'કેટલીક છબીઓ કે ફોન્ટ લોડ થયા નથી. ફરી પ્રયાસ કરો અથવા ઉપલબ્ધ સામગ્રી પ્રિન્ટ કરો.' :
          'Some images or fonts are unavailable. Try again or print the available content.');
        return;
      }
      setReadyToPrint(false);
      setFeedback('');
      window.print();
    } finally {
      clearTimeout(timer);
    }
  }, [gu]);

  useEffect(() => {
    if (autoPrint && !attempted.current) {
      attempted.current = true;
      void print();
    }
  }, [autoPrint, print]);

  const url = () => canonical ?? new URL(path, window.location.origin).href;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      setCopyFallback('');
      setFeedback(gu ? 'લિંક કૉપી થઈ.' : 'Link copied.');
    } catch {
      setCopyFallback(url());
      setFeedback(gu ? 'નીચેની લિંક કૉપી કરો.' : 'Copy the link below.');
    }
  }

  async function share() {
    if (!navigator.share) return copy();
    try { await navigator.share({title, url: url()}); }
    catch (error) { if (!(error instanceof Error && error.name === 'AbortError')) await copy(); }
  }

  function bookmark() {
    try {
      if (saved) localStorage.removeItem(key);
      else localStorage.setItem(key, '1');
      window.dispatchEvent(new Event('gsp:bookmark'));
    } catch {
      setFeedback(gu ? 'આ બ્રાઉઝરમાં લેખ સાચવી શકાતો નથી.' : 'This browser could not save the bookmark.');
    }
  }

  return <div className="article-actions no-article-print">
    <div className="article-action-row">
      <button id="article-print" type="button" className="public-button" onClick={() => void print()}>
        <Printer size={17} aria-hidden/> {gu ? 'પ્રિન્ટ / PDF સાચવો' : 'Print / Save as PDF'}
      </button>
      <button type="button" className="public-button secondary" aria-pressed={saved} onClick={bookmark}>
        <Bookmark size={17} aria-hidden/> {gu ? 'સાચવો' : 'Bookmark'}
      </button>
      <button type="button" className="public-button secondary" onClick={() => void share()}><Share2 size={17} aria-hidden/> {gu ? 'શેર કરો' : 'Share'}</button>
      <button type="button" className="public-button secondary" onClick={() => void copy()}><Link2 size={17} aria-hidden/> {gu ? 'લિંક કૉપી કરો' : 'Copy link'}</button>
      <button type="button" className="public-button secondary" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${title} ${url()}`)}`, '_blank', 'noopener,noreferrer')}>
        <MessageCircle size={17} aria-hidden/> WhatsApp
      </button>
    </div>
    {readyToPrint && <button type="button" className="public-button secondary" onClick={() => void print(true)}>
      {gu ? 'ઉપલબ્ધ સામગ્રી પ્રિન્ટ કરો' : 'Print available content'}
    </button>}
    {copyFallback && <input className="article-copy-link" aria-label={gu ? 'લેખની લિંક' : 'Article link'} value={copyFallback} readOnly onFocus={event => event.currentTarget.select()}/>}
    <p role="status">{feedback}</p>
  </div>;
}

export function ArticleProgress({locale}: {locale: 'gu' | 'en'}) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const article = document.querySelector('.print-article');
    if (!article) return;
    let frame = 0;
    const measure = () => {
      const {top, height} = article.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, (window.innerHeight - top) / height));
      bar.current?.style.setProperty('--reading-progress', String(progress));
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(update);
    resize.observe(article);
    window.addEventListener('scroll', update, {passive: true});
    window.addEventListener('resize', update);
    update();
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  return <div className="no-article-print">
    <div ref={bar} className="article-reading-progress" aria-hidden="true"><span/></div>
    <a className="article-back-top" href="#main"><ArrowUp size={17} aria-hidden/> {locale === 'gu' ? 'ઉપર જાઓ' : 'Back to top'}</a>
  </div>;
}
