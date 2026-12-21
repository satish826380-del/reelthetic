'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** The app's pages, each a Next.js route under src/app. */
export type Route = 'home' | 'signin' | 'signup' | 'app' | 'editor';

const ROUTES: Route[] = ['home', 'signin', 'signup', 'app', 'editor'];

export const href = (route: Route) => (route === 'home' ? '/' : `/${route}`);

let router: ReturnType<typeof useRouter> | null = null;

/** Goes to a page from anywhere, including outside React (menus, store actions). */
export function go(route: Route, replace = false) {
  const to = href(route);
  if (router) return replace ? router.replace(to) : router.push(to);
  if (replace) window.location.replace(to);
  else window.location.assign(to);
}

/** Lends `go` the Next.js router, and sends old hash links (/#/app) to their real pages. */
export function useRouterBridge() {
  const next = useRouter();
  router = next;
  useEffect(() => {
    const old = window.location.hash.match(/^#\/(\w*)$/)?.[1] as Route | '' | undefined;
    if (old !== undefined) next.replace(href(old && ROUTES.includes(old) ? old : 'home'));
  }, [next]);
}
