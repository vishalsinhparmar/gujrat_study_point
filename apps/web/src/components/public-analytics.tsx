'use client';

import Script from 'next/script';
import {usePathname} from 'next/navigation';
import {useEffect, useState, useSyncExternalStore} from 'react';
import {analyticsPage} from '@/content/analytics';

type Choice = 'allow' | 'decline' | null;
declare global {
  interface Window {
    dataLayer?: unknown[];
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

const key = 'gsp-analytics-consent-v1';
const adsDenied = {ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'};
let temporaryChoice: Choice = null;
let initialized = false;
let lastPath: string | null = null;

function readChoice(): Choice {
  try {
    const value = localStorage.getItem(key);
    return value === 'allow' || value === 'decline' ? value : temporaryChoice;
  } catch {
    return temporaryChoice;
  }
}

function subscribe(change: () => void) {
  window.addEventListener(key, change);
  window.addEventListener('storage', change);
  return () => {
    window.removeEventListener(key, change);
    window.removeEventListener('storage', change);
  };
}

function tag(...args: unknown[]) {
  window.dataLayer ??= [];
  // Google's gtag queue uses an Arguments object for commands.
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(Reflect.apply(function () { return arguments; }, null, args));
}

export function PublicAnalytics({id, locale}: {id: string; locale: 'gu' | 'en'}) {
  const pathname = usePathname();
  const choice = useSyncExternalStore(subscribe, readChoice, () => null);
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState(false);
  const gu = locale === 'gu';
  const disabledKey = `ga-disable-${id}` as const;

  useEffect(() => {
    window[disabledKey] = choice !== 'allow';
    if (choice !== 'allow') {
      if (initialized) tag('consent', 'update', {...adsDenied, analytics_storage: 'denied'});
      lastPath = null;
      return;
    }
    if (!ready || !pathname) return;
    const page = analyticsPage(pathname);
    if (!page) {
      lastPath = null;
      return;
    }
    const context = {page_location: window.location.origin + page, page_title: page, page_referrer: ''};
    const firstView = !initialized;
    if (firstView) {
      tag('consent', 'default', {...adsDenied, analytics_storage: 'denied'});
      tag('js', new Date());
      tag('consent', 'update', {...adsDenied, analytics_storage: 'granted'});
      tag('config', id, {...context, ignore_referrer: true, send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false});
      initialized = true;
    }
    if (lastPath === pathname) return;
    if (!firstView && lastPath === null) tag('consent', 'update', {...adsDenied, analytics_storage: 'granted'});
    tag('set', context);
    tag('event', 'page_view', {...context, send_to: id});
    lastPath = pathname;
  }, [choice, disabledKey, id, pathname, ready]);

  function choose(value: Exclude<Choice, null>) {
    if (value === 'decline') window[disabledKey] = true;
    try {
      localStorage.setItem(key, value);
      temporaryChoice = null;
    } catch {
      temporaryChoice = value;
    }
    window.dispatchEvent(new Event(key));
    setSettings(false);
  }

  return <>
    {choice === 'allow' && <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} referrerPolicy="no-referrer" onReady={() => setReady(true)}/>}
    {choice === null || settings ? (
      <section className="analytics-consent" aria-labelledby="analytics-consent-heading">
        <h2 id="analytics-consent-heading">{gu ? 'મુલાકાત માપન' : 'Analytics preferences'}</h2>
        <p>{gu ? 'તમારી પરવાનગીથી, વેબસાઇટનો ઉપયોગ સમજવા માટે અમે Google Analytics વાપરીએ છીએ.' : 'With your permission, we use Google Analytics to understand how the website is used.'}{' '}
          <a href={`/${locale}/privacy`}>{gu ? 'ગોપનીયતા નીતિ' : 'Privacy policy'}</a>
        </p>
        <div>
          <button type="button" onClick={() => choose('allow')}>{gu ? 'પરવાનગી આપો' : 'Allow analytics'}</button>
          <button type="button" onClick={() => choose('decline')}>{gu ? 'પરવાનગી ન આપો' : 'Decline analytics'}</button>
        </div>
      </section>
    ) : <div className="analytics-settings"><button type="button" onClick={() => setSettings(true)}>{gu ? 'મુલાકાત માપન સેટિંગ્સ' : 'Analytics settings'}</button></div>}
  </>;
}
