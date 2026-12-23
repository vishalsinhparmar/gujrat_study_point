'use client';

import Script from 'next/script';
import {usePathname} from 'next/navigation';
import {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {useTranslations} from 'next-intl';
import {analyticsPage, createPageViews, publicAnalyticsId} from '@/content/analytics';

type Choice = 'allow' | 'decline' | null;
declare global {
  interface Window {
    dataLayer?: unknown[];
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

const key = 'gsp-analytics-consent-v1';
const preferencesEvent = 'gsp-open-analytics-preferences';
const adsDenied = {ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'};
let temporaryChoice: Choice | undefined;
let initialized = false;
let granted = false;
const views = createPageViews();

export function readChoice(): Choice {
  if (temporaryChoice !== undefined) return temporaryChoice;
  try {
    const value = localStorage.getItem(key);
    return value === 'allow' || value === 'decline' ? value : null;
  } catch {
    return null;
  }
}

export function subscribe(change: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key !== key && event.key !== null) return;
    temporaryChoice = undefined;
    if (publicAnalyticsId && readChoice() !== 'allow') window[`ga-disable-${publicAnalyticsId}`] = true;
    change();
  };
  window.addEventListener(key, change);
  window.addEventListener('storage', sync);
  return () => {
    window.removeEventListener(key, change);
    window.removeEventListener('storage', sync);
  };
}

function tag(...args: unknown[]) {
  window.dataLayer ??= [];
  // Google's gtag queue uses an Arguments object for commands.
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(Reflect.apply(function () { return arguments; }, null, args));
}

export function AnalyticsPreferences() {
  const t = useTranslations('analytics');
  return <button type="button" className="footer-analytics" onClick={() => window.dispatchEvent(new Event(preferencesEvent))}>{t('title')}</button>;
}

export function PublicAnalytics({id, locale}: {id: string; locale: 'gu' | 'en'}) {
  const t = useTranslations('analytics');
  const pathname = usePathname();
  const choice = useSyncExternalStore<Choice | undefined>(subscribe, readChoice, () => undefined);
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const disabledKey = `ga-disable-${id}` as const;

  useEffect(() => {
    function open() {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setSettings(true);
      heading.current?.focus();
    }
    window.addEventListener(preferencesEvent, open);
    return () => window.removeEventListener(preferencesEvent, open);
  }, []);

  useEffect(() => {
    if (settings) heading.current?.focus();
  }, [settings]);

  useEffect(() => {
    // Read persisted consent again in case another tab changed it before this effect ran.
    const allowed = choice === 'allow' && readChoice() === 'allow';
    window[disabledKey] = !allowed;
    if (!allowed) {
      if (granted) tag('consent', 'update', {...adsDenied, analytics_storage: 'denied'});
      granted = false;
      views.reset();
      return;
    }
    if (!ready || !pathname) return;
    const page = views.next(pathname);
    if (!page) return;
    const context = {page_location: window.location.origin + page, page_title: page, page_referrer: ''};
    if (!initialized) {
      tag('consent', 'default', {...adsDenied, analytics_storage: 'denied'});
      tag('js', new Date());
    }
    if (!granted) {
      tag('consent', 'update', {...adsDenied, analytics_storage: 'granted'});
      granted = true;
    }
    if (!initialized) {
      tag('config', id, {...context, ignore_referrer: true, send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false});
      initialized = true;
    }
    tag('set', context);
    tag('event', 'page_view', {...context, send_to: id});
  }, [choice, disabledKey, id, pathname, ready]);

  function choose(value: Exclude<Choice, null>) {
    if (value === 'decline') window[disabledKey] = true;
    try {
      localStorage.setItem(key, value);
      temporaryChoice = undefined;
    } catch {
      temporaryChoice = value;
    }
    window.dispatchEvent(new Event(key));
    closeSettings();
  }

  function closeSettings() {
    setSettings(false);
    opener.current?.focus();
    opener.current = null;
  }

  return <>
    {choice === 'allow' && pathname && analyticsPage(pathname) && <Script id="gsp-ga4-tag" strategy="afterInteractive"
      src={`https://www.googletagmanager.com/gtag/js?id=${id}`} referrerPolicy="no-referrer" onReady={() => setReady(true)}/>}
    {(choice === null || settings) && (
      <section className="analytics-consent" aria-labelledby="analytics-consent-heading">
        <h2 id="analytics-consent-heading" tabIndex={-1} ref={heading}>{t('title')}</h2>
        <p>{t('description')}{' '}<a href={`/${locale}/privacy`}>{t('privacy')}</a>
        </p>
        {settings && choice && <p className="analytics-current">{t(choice === 'allow' ? 'allowed' : 'declined')}</p>}
        <div className="analytics-actions">
          <button type="button" onClick={() => choose('allow')}>{t('accept')}</button>
          <button type="button" onClick={() => choose('decline')}>{t('decline')}</button>
        </div>
        {settings && choice && <button className="analytics-close" type="button" onClick={closeSettings}>{t('close')}</button>}
      </section>
    )}
  </>;
}
