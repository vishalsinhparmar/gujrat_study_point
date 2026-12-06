'use client';

import {useLocale} from 'next-intl';
import en from '@/messages/en-public.json';
import gu from '@/messages/gu-public.json';

export default function PageError({retry, reset}: {retry?: () => void; reset: () => void}) {
  const {labels} = useLocale() === 'en' ? en : gu;
  return (
    <main className="main">
      <div className="container public-container">
        <h1 className="public-title">{labels.error}</h1>
        <button type="button" className="public-button" onClick={retry ?? reset}>{labels.retry}</button>
      </div>
    </main>
  );
}
