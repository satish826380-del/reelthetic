import type { Metadata } from 'next';
import { SITE_URL } from '../lib/site';
import { ClientPage } from './ClientPage';

export const metadata: Metadata = { alternates: { canonical: '/' } };

/** Tells search engines what the site is. Only facts the page itself shows. */
const ABOUT = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${SITE_URL}/#org`, name: 'Reelthetic', url: SITE_URL, logo: `${SITE_URL}/icon.png` },
    { '@type': 'WebSite', name: 'Reelthetic', url: SITE_URL, publisher: { '@id': `${SITE_URL}/#org` } },
    {
      '@type': 'WebApplication',
      name: 'Reelthetic',
      url: SITE_URL,
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Any',
      description: 'Editing styles that Claude uses to turn a raw talking-head video into a finished vertical reel.',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ABOUT) }} />
      <ClientPage route="home" />
    </>
  );
}
