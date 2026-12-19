import '@fontsource-variable/playfair-display/wght.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/inter/wght-italic.css';
import '@fontsource/poppins/900.css';
import '@fontsource-variable/nunito/wght.css';
// Faces for the trending caption looks.
import '@fontsource/poppins/700.css';
import '@fontsource/poppins/800.css';
import '@fontsource/poppins/800-italic.css';
import '@fontsource/poppins/900-italic.css';
import '@fontsource-variable/montserrat/wght.css';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource/anton';
import '@fontsource/bebas-neue';
import '@fontsource/archivo-black';
import '@fontsource/dm-serif-display';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/yellowtail';
import '@fontsource/mukta/600.css';
import '@fontsource/mukta/800.css';
import '@fontsource/tiro-devanagari-hindi';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../index.css';

export const metadata: Metadata = {
  title: 'Reelthetic',
  description: 'Edit like the reels you love: show us a reel, and we cut your own clips with the same pace, captions and transitions.',
  icons: {
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23111112'/%3E%3Crect x='10' y='6' width='12' height='20' rx='3' fill='%230A9DFF'/%3E%3C/svg%3E",
  },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0A0A0A' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
