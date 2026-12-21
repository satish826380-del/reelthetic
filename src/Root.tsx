'use client';

import { MotionConfig } from 'framer-motion';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { restore, startAutosave } from './lib/autosave';
import { go, useRouterBridge, type Route } from './lib/router';
import { features } from './lib/features';
import { Auth } from './screens/Auth';
import { Home } from './screens/Home';
import { useSession } from './store/session';

const Editor = dynamic(() => import('./Editor'), { ssr: false });
const Dashboard = dynamic(() => import('./screens/Dashboard'), { ssr: false });

let booted: Promise<void> | null = null;
/** Puts the last project back before the first draw, so the sample reel doesn't flash first. Once per page load. */
const boot = () =>
  (booted ??= restore()
    .catch((e) => console.warn('Could not restore the project:', e))
    .then(() => startAutosave()));

/** Every page of the site, in the browser: the stores read localStorage and IndexedDB as they load. */
export default function Root({ route, dashboard = false }: { route: Route; dashboard?: boolean }) {
  features.dashboard = dashboard;
  useRouterBridge();
  const [ready, setReady] = useState(false);
  const user = useSession((s) => s.user);
  const signedIn = user !== null;

  useEffect(() => void boot().then(() => setReady(true)), []);

  // The editor needs an account; the account pages don't need to be seen twice.
  useEffect(() => {
    if ((route === 'app' || route === 'editor') && !signedIn) go('signin', true);
    if ((route === 'signin' || route === 'signup') && signedIn) go('app', true);
  }, [route, signedIn]);

  if (!ready) return null;
  // With the new dashboard, /app is the dashboard and the old editor lives, unlinked, at /editor.
  if (route === 'app') return signedIn ? (dashboard ? <Dashboard /> : <Editor />) : null;
  if (route === 'editor') return signedIn ? <Editor /> : null;

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}>
      {route === 'home' ? <Home /> : <Auth mode={route} />}
    </MotionConfig>
  );
}
