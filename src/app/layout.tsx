import '@fontsource-variable/playfair-display/wght.css';
import '@fontsource-variable/geist';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../index.css';

export const metadata: Metadata = {
  title: 'Reelthetic',
  description: 'Edit like the reels you love: show us a reel, and we cut your own clips with the same pace, captions and transitions.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0A0A0A' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
