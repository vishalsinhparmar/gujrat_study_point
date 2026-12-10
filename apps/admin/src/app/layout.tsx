import type {Metadata} from 'next';
import {connection} from 'next/server';
import './styles.css';
import '@gsp/ui/editorial.css';

export const metadata: Metadata = {
  title: 'Editorial desk | Gujarati Study Point',
  robots: {index: false, follow: false}
};

export default async function Layout({children}: Readonly<{children: React.ReactNode}>) {
  // Admin pages, including error pages, need the CSP nonce from the request.
  await connection();
  return <html lang="en"><body>{children}</body></html>;
}
