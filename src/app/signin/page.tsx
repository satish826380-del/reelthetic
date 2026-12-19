import type { Metadata } from 'next';
import { ClientPage } from '../ClientPage';

export const metadata: Metadata = { title: 'Sign in to Reelthetic' };

export default function SignInPage() {
  return <ClientPage route="signin" />;
}
