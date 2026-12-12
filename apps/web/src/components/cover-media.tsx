'use client';

import {useState} from 'react';

/** Reserve media space while it loads, then show the text-only layout if the request fails. */
export function CoverMedia({src, alt, caption, placement, priority = false}: {
  src: string; alt: string; caption?: string; placement: 'feature' | 'thumbnail' | 'article'; priority?: boolean;
}) {
  const [failedSource, setFailedSource] = useState('');
  const failed = failedSource === src;

  return <figure className={`cover-media cover-media-${placement}`} data-failed={failed || undefined}
    aria-hidden={failed || undefined}>
    {/* Arbitrary CMS HTTPS hosts are loaded by the browser, without a server-side proxy. */}
    {/* eslint-disable-next-line @next/next/no-img-element -- no proxy for editor-supplied hosts */}
    <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined}
      decoding="async" referrerPolicy="no-referrer"
      ref={image => { if (image?.complete && !image.naturalWidth) setFailedSource(src); }}
      onError={() => setFailedSource(src)}/>
    {caption && placement !== 'thumbnail' && <figcaption>{caption}</figcaption>}
  </figure>;
}
