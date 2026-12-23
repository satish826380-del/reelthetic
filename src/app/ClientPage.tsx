'use client';

import Root from '../Root';
import type { Route } from '../lib/router';

export function ClientPage({ route }: { route: Route }) {
  return <Root route={route} />;
}
