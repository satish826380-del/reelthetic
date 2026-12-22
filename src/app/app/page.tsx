import type { Metadata } from 'next';
import { ClientPage } from '../ClientPage';

export const metadata: Metadata = { title: 'Reelthetic dashboard', robots: { index: false } };

/** The signed-in dashboard: credits, edits, styles and how to edit with Claude. */
export default function DashboardPage() {
  return <ClientPage route="app" />;
}
