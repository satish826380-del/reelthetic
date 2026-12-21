import type { Metadata } from 'next';
import { ClientPage } from '../ClientPage';

export const metadata: Metadata = { title: 'Reelthetic editor' };

export default function EditorPage() {
  return <ClientPage route="app" dashboard={process.env.NEW_DASHBOARD === 'true'} />;
}
