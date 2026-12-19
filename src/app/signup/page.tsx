import type { Metadata } from 'next';
import { ClientPage } from '../ClientPage';

export const metadata: Metadata = { title: 'Create your Reelthetic account' };

export default function SignUpPage() {
  return <ClientPage route="signup" />;
}
