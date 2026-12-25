/** /privacy: what the site keeps and who it is shared with. Change it together with the code it describes. */
import type { Metadata } from 'next';
import { Contact, LegalPage, Part } from '../../components/LegalPage';

export const metadata: Metadata = {
  title: 'Privacy Policy · Reelthetic',
  description: 'What Reelthetic keeps about you, what it doesn’t, and who helps run it. Your videos are not uploaded to Reelthetic.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="25 December 2026">
      <Part title="What we keep">
        <ul>
          <li><b>Your account:</b> your name and email address. You sign in with Google, which gives us your name, email address and profile picture. We never see your Google password, and we don’t ask for access to your Gmail, Drive or anything else.</li>
          <li><b>Your plan and credits:</b> your plan, your credit history, the styles you unlocked and any refund requests.</li>
          <li><b>Your edits:</b> the style, file name and length of each video you start an edit for.</li>
          <li><b>Transcripts:</b> the words spoken in videos you ask to have transcribed.</li>
          <li><b>Connector activity:</b> which Reelthetic tools Claude used for you, when, and whether they worked.</li>
        </ul>
      </Part>
      <Part title="What we don’t keep">
        <p>Your videos are not uploaded to Reelthetic. Claude edits them in your chat. For a transcript, only the sound is sent to us. It is turned into text and then dropped.</p>
      </Part>
      <Part title="How long we keep it">
        <ul>
          <li><b>The sound of your video:</b> only while it is being turned into text.</li>
          <li><b>Claude’s sign-in to Reelthetic:</b> it runs out after 30 days without use, and is then removed.</li>
          <li><b>Everything else listed above,</b> including transcripts: until you ask us to delete it or your account. We don’t delete it automatically.</li>
        </ul>
      </Part>
      <Part title="What we use it for">
        <p>To sign you in, count your credits, edit in the style you picked, answer refund requests, and protect the site from misuse. We don’t sell your data or use it for advertising. Information from Google is used only to sign you in and show your name.</p>
      </Part>
      <Part title="Who helps us run it">
        <ul>
          <li><b>Supabase</b> stores accounts and the database.</li>
          <li><b>Vercel</b> hosts the website.</li>
          <li><b>Groq</b> turns the sound of your videos into text.</li>
          <li><b>Google</b> signs you in, if you choose it.</li>
          <li><b>Anthropic</b> makes Claude. What you send in your Claude chats is covered by your agreement with them.</li>
        </ul>
      </Part>
      <Part title="Cookies">
        <p>We only use the cookies and browser storage needed to keep you signed in and to remember a friend’s invite code. There are no advertising or tracking cookies.</p>
      </Part>
      <Part title="Your choices">
        <p>You can disconnect Reelthetic from Claude in Claude’s settings, and remove its access in your Google account’s settings. To get a copy of your data, correct it or have your account deleted, write to <Contact />.</p>
      </Part>
    </LegalPage>
  );
}
