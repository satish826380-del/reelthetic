import type { Metadata } from 'next';
import { ClientPage } from '../ClientPage';

export const metadata: Metadata = {
  title: 'Create your Reelthetic account',
  description: 'Create a free Reelthetic account with Google and make your first reel with Claude.',
  alternates: { canonical: '/signup' },
};

export default function SignUpPage() {
  return <ClientPage route="signup" />;
}
