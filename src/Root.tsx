'use client';

import { MotionConfig } from 'framer-motion';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { rememberReferral } from './lib/referral';
import { go, useRouterBridge, type Route } from './lib/router';
import { Auth } from './screens/Auth';
import { Home } from './screens/Home';
import { useSession } from './store/session';

const Dashboard = dynamic(() => import('./screens/Dashboard'), { ssr: false });

/** Every page of the site, in the browser. /app is the signed-in dashboard; Claude does the editing. */
export default function Root({ route }: { route: Route }) {
  useRouterBridge();
  const user = useSession((s) => s.user);
  const signedIn = user !== null;

  // A friend's referral link (/signup?ref=CODE): keep the code until the dashboard claims the bonus with it.
  useEffect(() => rememberReferral(), []);

  // The dashboard needs an account; the account pages don't need to be seen twice.
  useEffect(() => {
    if (route === 'app' && !signedIn) go('signin', true);
    if ((route === 'signin' || route === 'signup') && signedIn) go('app', true);
  }, [route, signedIn]);

  if (route === 'app') return signedIn ? <Dashboard /> : null;

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}>
      {route === 'home' ? <Home /> : <Auth mode={route} />}
    </MotionConfig>
  );
}
