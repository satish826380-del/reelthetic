import '@fontsource-variable/playfair-display/wght.css';
import '@fontsource-variable/geist';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SITE_URL } from '../lib/site';
import '../index.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Reelthetic: reel editing styles for Claude',
  description: 'Turn a raw talking-head video into a finished reel. Pick a Reelthetic style and Claude cuts your clip with captions, transitions and sound. Start free.',
  applicationName: 'Reelthetic',
  // Titles and descriptions of link previews come from each page's own; the picture is opengraph-image.jpg.
  openGraph: { type: 'website', siteName: 'Reelthetic' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0A0A0A' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
