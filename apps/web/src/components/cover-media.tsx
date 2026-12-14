'use client';

import {useState} from 'react';
import {ImageOff} from 'lucide-react';
import {inlineImagePath} from '@gsp/ui';

const responsive = {
  feature: {widths: [384, 512, 768, 1024, 1280], width: 768,
    sizes: '(min-width: 1344px) 420px, (min-width: 960px) 32vw, (min-width: 641px) calc(100vw - 32px), calc(100vw - 24px)'},
  thumbnail: {widths: [96, 160, 256, 384], width: 160,
    sizes: '(min-width: 1120px) 112px, (min-width: 680px) 10vw, 68px'},
  article: {widths: [384, 512, 768, 1024, 1280], width: 1024,
    sizes: '(min-width: 800px) 704px, calc(100vw - 32px)'}
};

export function CoverMedia({src, alt, caption, placement, locale, href, compact, priority = false, fit = 'contain'}: {
  src: string; alt: string; caption?: string; placement: 'feature' | 'thumbnail' | 'article';
  locale: 'gu' | 'en'; href?: string; compact?: boolean; priority?: boolean; fit?: 'contain' | 'cover';
}) {
  const [failedSource, setFailedSource] = useState('');
  const failed = failedSource === src;
  const managed = inlineImagePath.test(src);
  const {widths, width, sizes} = responsive[placement];
  const imageUrl = (size: number) => `${src}?w=${size}`;

  const image = (
    // eslint-disable-next-line @next/next/no-img-element -- managed variants use the publication-aware media route
    <img src={managed ? imageUrl(width) : src} srcSet={managed ? widths.map(size => `${imageUrl(size)} ${size}w`).join(', ') : undefined}
      sizes={managed ? (compact ? '60px' : sizes) : undefined}
      alt={alt} aria-hidden={failed || undefined} loading={priority || placement === 'article' ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async" referrerPolicy="no-referrer"
      ref={image => { if (image?.complete && !image.naturalWidth) setFailedSource(src); }}
      onError={() => setFailedSource(src)}/>
  );

  return <figure className={`cover-media cover-media-${placement}`} data-fit={fit} data-failed={failed || undefined}>
    {href ? <a className="cover-media-link" href={href} aria-label={alt}>{image}</a> : image}
    {caption && placement !== 'thumbnail' && <figcaption aria-hidden={failed || undefined}>{caption}</figcaption>}
    {failed && <div className="cover-media-fallback">
      <ImageOff size={placement === 'thumbnail' ? 18 : 24} aria-hidden="true"/>
      <span className={placement === 'thumbnail' ? 'sr-only' : undefined}>
        {locale === 'gu' ? 'ચિત્ર ઉપલબ્ધ નથી' : 'Image unavailable'}
      </span>
    </div>}
  </figure>;
}
