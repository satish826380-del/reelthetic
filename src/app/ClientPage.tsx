'use client';

import dynamic from 'next/dynamic';
import type { Route } from '../lib/router';

// Rendered only in the browser: the stores read localStorage and IndexedDB as soon as they load.
const Root = dynamic(() => import('../Root'), { ssr: false });

export function ClientPage({ route }: { route: Route }) {
  return <Root route={route} />;
}
