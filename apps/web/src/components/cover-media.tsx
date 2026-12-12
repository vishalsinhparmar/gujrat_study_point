'use client';

import {useState} from 'react';
import {ImageOff} from 'lucide-react';

export function CoverMedia({src, alt, caption, placement, locale, priority = false, fit = 'contain'}: {
  src: string; alt: string; caption?: string; placement: 'feature' | 'thumbnail' | 'article';
  locale: 'gu' | 'en'; priority?: boolean; fit?: 'contain' | 'cover';
}) {
  const [failedSource, setFailedSource] = useState('');
  const failed = failedSource === src;

  return <figure className={`cover-media cover-media-${placement}`} data-fit={fit} data-failed={failed || undefined}>
    {/* Arbitrary CMS HTTPS hosts are loaded by the browser, without a server-side proxy. */}
    {/* eslint-disable-next-line @next/next/no-img-element -- no proxy for editor-supplied hosts */}
    <img src={src} alt={alt} aria-hidden={failed || undefined} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined}
      decoding="async" referrerPolicy="no-referrer"
      ref={image => { if (image?.complete && !image.naturalWidth) setFailedSource(src); }}
      onError={() => setFailedSource(src)}/>
    {caption && placement !== 'thumbnail' && <figcaption aria-hidden={failed || undefined}>{caption}</figcaption>}
    {failed && <div className="cover-media-fallback">
      <ImageOff size={placement === 'thumbnail' ? 18 : 24} aria-hidden="true"/>
      <span className={placement === 'thumbnail' ? 'sr-only' : undefined}>
        {locale === 'gu' ? 'ચિત્ર ઉપલબ્ધ નથી' : 'Image unavailable'}
      </span>
    </div>}
  </figure>;
}
