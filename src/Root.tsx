'use client';

import { MotionConfig } from 'framer-motion';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { forgetNext, waitingNext } from './lib/next';
import { rememberReferral } from './lib/referral';
import { go, useRouterBridge, type Route } from './lib/router';
import { startSession, useSession } from './store/session';

// Each page brings only its own code.
const Home = dynamic(() => import('./screens/Home').then((m) => m.Home));
const Auth = dynamic(() => import('./screens/Auth').then((m) => m.Auth));
const Dashboard = dynamic(() => import('./screens/Dashboard'), { ssr: false });

/** Every page of the site. Drawn on the server first, so there is something to see before the code arrives. /app is the signed-in dashboard; Claude does the editing. */
export default function Root({ route }: { route: Route }) {
  useRouterBridge();
  const user = useSession((s) => s.user);
  const ready = useSession((s) => s.ready);
  const confirmed = useSession((s) => s.confirmed);
  const signedIn = user !== null;

  useEffect(() => startSession(), []);

  // A friend's referral link (/signup?ref=CODE): keep the code until the dashboard claims the bonus with it.
  useEffect(() => rememberReferral(), []);

  // While someone signs in, fetch the dashboard's code, so it opens straight away afterwards.
  useEffect(() => {
    if (route === 'signin' || route === 'signup') void import('./screens/Dashboard').catch(() => {});
  }, [route]);

  // The dashboard needs an account; the account pages don't need to be seen twice.
  useEffect(() => {
    if (!ready) return;
    if (route === 'app' && !signedIn) go('signin', true);
    if ((route === 'signin' || route === 'signup') && signedIn) {
      const next = waitingNext();
      if (!next) return go('app', true);
      // Back to connecting Claude. The server decides there, so wait until the session is certain.
      if (!confirmed) return;
      forgetNext();
      window.location.replace(next);
    }
  }, [route, ready, signedIn, confirmed]);

  if (route === 'app') return signedIn ? <Dashboard /> : null;

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}>
      {route === 'home' ? <Home /> : <Auth mode={route} />}
    </MotionConfig>
  );
}
