import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AdminPanel } from './AdminPanel';

export const metadata: Metadata = { title: 'Admin · Reelthetic', robots: { index: false, follow: false } };

/**
 * /admin: your own page for credits, unlocks and refund requests. It exists only while CREDITS_ENABLED is on.
 * The page itself holds nothing secret: every button calls /api/admin/credits, which needs your ADMIN_SECRET
 * (typed into the page, kept only in this browser tab) and answers "not found" without it.
 */
export default function AdminPage() {
  if (process.env.CREDITS_ENABLED !== 'true') notFound();
  return <AdminPanel />;
}
