import {defineRouting} from 'next-intl/routing';
import {createNavigation} from 'next-intl/navigation';

export const routing = defineRouting({
  locales: ['gu', 'en'], defaultLocale: 'gu', localePrefix: 'always', alternateLinks: false
});
export const {Link, redirect, usePathname, useRouter, getPathname} = createNavigation(routing);
