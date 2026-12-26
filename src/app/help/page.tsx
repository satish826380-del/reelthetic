/** /help: how to connect Claude, what to type, and what to do when something goes wrong. */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Contact, LegalPage, Part } from '../../components/LegalPage';
import { SITE_URL, SOUND_PACK } from '../../lib/site';
import { MAX_SECONDS, REFUND_DAYS, SECONDS_PER_CREDIT } from '../../../server/credits.ts';

export const metadata: Metadata = {
  title: 'Help: connect Claude and make a reel · Reelthetic',
  description: 'How to connect Reelthetic to Claude, what to type to get a finished reel, and how to fix common problems.',
  alternates: { canonical: '/help' },
};

const Code = ({ children }: { children: ReactNode }) => <code className="break-all rounded-[6px] bg-white/10 px-1.5 py-0.5 text-[14px] text-primary">{children}</code>;
const Say = ({ children }: { children: ReactNode }) => <p className="rounded-[14px] bg-white/[.06] px-4 py-3 text-primary">{children}</p>;

export default function HelpPage() {
  return (
    <LegalPage title="Help">
      <Part title="What Reelthetic does">
        <p>Reelthetic gives Claude editing styles. You send Claude a raw talking-head video in a chat and name a style, and Claude sends back a finished vertical reel. Some styles start from a script instead, so you don’t have to film anything.</p>
      </Part>
      <Part title="Connect it to Claude">
        <ol className="list-decimal pl-5">
          <li>Make a free Reelthetic account with Google.</li>
          <li>In Claude, in a web browser, open <b>Customize</b>, then <b>Connectors</b>. Press <b>+ Add</b>, then <b>Add custom connector</b>.</li>
          <li>Paste <Code>{`${SITE_URL}/api/mcp`}</Code>, press <b>Continue</b>, then <b>Add</b>.</li>
          <li>Press <b>Connect</b> next to Reelthetic, sign in, then press <b>Allow</b>.</li>
          <li>In Claude’s <b>Settings</b>, open <b>Capabilities</b>. Turn on <b>Create and edit files</b> and <b>Use the internet while making files</b>. Next to <b>Allowed websites</b>, press <b>Manage</b> and add <Code>{new URL(SITE_URL).host}</Code>. Claude’s Free plan has no <b>Allowed websites</b>: skip that part, and see “On Claude’s Free plan” below.</li>
        </ol>
        <p>Your dashboard has a video of these steps.</p>
      </Part>
      <Part title="What to type">
        <p>Edit a video. Attach a clip of up to {MAX_SECONDS / 60} minutes and send:</p>
        <Say>Edit this in Reelthetic style r2-agency-raw-vs-final.</Say>
        <p>Make a film from a topic, with nothing to attach:</p>
        <Say>Make a 45-second film about the Suez Canal in Reelthetic style r11-map-story.</Say>
        <p>See the styles and your credits first:</p>
        <Say>Show me the Reelthetic styles I can use, and how many credits I have.</Say>
        <p>One credit covers up to {SECONDS_PER_CREDIT} seconds, rounded up. Claude tells you the cost and waits for your yes. Changes to the same video are free for 48 hours: ask in the same chat.</p>
      </Part>
      <Part title="On Claude’s Free plan">
        <p>Claude can’t open Reelthetic by itself there, so you pass it two things. The edit works the same.</p>
        <ol className="list-decimal pl-5">
          <li>Open the upload link Claude gives you and pick the same video. Only its sound is sent.</li>
          <li><a href={`/${SOUND_PACK}`} download className="text-accent-hover underline underline-offset-2">Download the sound effects</a> and attach the zip in the chat. Without it, the reel has no sound effects.</li>
        </ol>
        <p>Then tell Claude you’re done. Attached files can be up to 30 MB each, so make a bigger clip smaller first. Styles that start from a script need a paid Claude plan.</p>
      </Part>
      <Part title="If something goes wrong">
        <ul>
          <li><b>Claude can’t reach Reelthetic, or the reel has no sound effects:</b> add {new URL(SITE_URL).host} to Allowed websites, as in step 5, then start a new chat. On Claude’s Free plan, follow the steps above instead.</li>
          <li><b>Claude gives you a link to upload the sound:</b> open it and pick the same video. Only its sound is sent, and Claude carries on with the transcript.</li>
          <li><b>The words are wrong:</b> tell Claude the right spelling, and names or brands it should expect.</li>
          <li><b>A style is locked:</b> it is a Premium style. The Creator and Pro plans include every style.</li>
          <li><b>Reelthetic asks you to sign in again:</b> press <b>Connect</b> next to it in Claude’s connectors.</li>
          <li><b>The edit couldn’t be finished:</b> ask Claude to report it, or ask for the credits back from your dashboard within {REFUND_DAYS} days.</li>
        </ul>
      </Part>
      <Part title="Contact">
        <p>For help, a refund, a security problem or a question about your data, write to <Contact />.</p>
      </Part>
    </LegalPage>
  );
}
