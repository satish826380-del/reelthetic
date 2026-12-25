/** /terms: the rules for using the site. Credit numbers come from the same place the server uses. */
import type { Metadata } from 'next';
import { Contact, LegalPage, Part } from '../../components/LegalPage';
import { MAX_SECONDS, PRICING, REFUND_DAYS, SECONDS_PER_CREDIT } from '../../../server/credits.ts';

export const metadata: Metadata = {
  title: 'Terms of Service · Reelthetic',
  description: 'The rules for using Reelthetic: your account, your videos, credits, plans and refunds.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="23 December 2026">
      <Part title="What Reelthetic does">
        <p>Reelthetic gives Claude editing styles, so it can edit the videos you send it in a chat. You need your own Claude account, and Claude’s own terms apply to it.</p>
      </Part>
      <Part title="Your account">
        <p>Use your own Google account and keep it safe. You are responsible for what happens through your account, including edits started from apps you connect to it.</p>
      </Part>
      <Part title="Your videos">
        <p>Your videos stay yours. Only edit videos you have the right to use, and don’t use Reelthetic for anything illegal or to mislead people about someone.</p>
      </Part>
      <Part title="Credits and plans">
        <ul>
          <li>One credit covers up to {SECONDS_PER_CREDIT} seconds of video, rounded up. One edit can be up to {MAX_SECONDS / 60} minutes.</li>
          <li>Monthly credits end with each billing month. Top-up credits last {PRICING.topup.valid_months} months.</li>
          <li>Creator and Pro include every style while you are on the plan. A style you unlocked separately stays yours.</li>
          <li>Changes to the same video are free for 48 hours after the edit starts.</li>
        </ul>
      </Part>
      <Part title="When an edit fails">
        <p>You can ask for the credits back from your dashboard within {REFUND_DAYS} days. We look at each request and return the credits when the edit couldn’t be finished.</p>
      </Part>
      <Part title="Our styles">
        <p>The styles are Reelthetic’s own work. You may use them to edit your videos and publish the results anywhere. You may not copy, extract or resell the styles themselves.</p>
      </Part>
      <Part title="Changes and limits">
        <p>We may change or stop parts of the service, and close accounts that break these terms. Edits are made by AI, so check each video before you publish it. The service is provided as it is, as far as the law allows.</p>
      </Part>
      <Part title="Contact">
        <p>Questions? Write to <Contact />.</p>
      </Part>
    </LegalPage>
  );
}
