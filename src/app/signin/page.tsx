import type { Metadata } from 'next';
import { ClientPage } from '../ClientPage';

export const metadata: Metadata = {
  title: 'Sign in to Reelthetic',
  description: 'Sign in to Reelthetic with Google to see your credits, edits and styles.',
  alternates: { canonical: '/signin' },
};

export default function SignInPage() {
  return <ClientPage route="signin" />;
}
