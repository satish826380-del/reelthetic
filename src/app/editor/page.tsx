import type { Metadata } from 'next';
import { ClientPage } from '../ClientPage';

export const metadata: Metadata = { title: 'Reelthetic editor', robots: { index: false } };

/** The old in-browser editor. With NEW_DASHBOARD on, nothing links here, and Export and render are hidden. */
export default function OldEditorPage() {
  return <ClientPage route="editor" dashboard={process.env.NEW_DASHBOARD === 'true'} />;
}
