'use client';

import dynamic from 'next/dynamic';
import type { Route } from '../lib/router';

// Rendered only in the browser: the stores read localStorage and IndexedDB as soon as they load.
const Root = dynamic(() => import('../Root'), { ssr: false });

/** `dashboard`: the NEW_DASHBOARD flag, read on the server by each page and handed down. */
export function ClientPage({ route, dashboard = false }: { route: Route; dashboard?: boolean }) {
  return <Root route={route} dashboard={dashboard} />;
}
