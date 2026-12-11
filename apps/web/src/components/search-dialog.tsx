'use client';

import {useRef} from 'react';
import {Search, X} from 'lucide-react';
import {useTranslations} from 'next-intl';

export function SearchDialog({action}: {action: string}) {
  const t = useTranslations();
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" className="icon-button search-trigger" aria-label={t('actions.search')}
        aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <Search size={19} aria-hidden="true"/><span>{t('actions.search')}</span>
      </button>
      <dialog ref={dialog} className="search-dialog" aria-labelledby="search-title">
        <div className="search-header">
          <h2 id="search-title">{t('search.title')}</h2>
          <button type="button" className="close-button" onClick={() => dialog.current?.close()}
            aria-label={t('actions.close')}><X aria-hidden="true"/></button>
        </div>
        <form action={action} className="public-filters">
          <label>{t('actions.search')}
            <input autoFocus type="search" name="q" maxLength={120} placeholder={t('search.placeholder')}/>
          </label>
          <button type="submit" className="public-button">{t('actions.search')}</button>
        </form>
      </dialog>
    </>
  );
}
