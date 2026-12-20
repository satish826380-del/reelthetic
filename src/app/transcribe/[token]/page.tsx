import type { Metadata } from 'next';
import { Upload } from './Upload';

export const metadata: Metadata = { title: 'Send a video’s words to Claude · Reelthetic', robots: { index: false } };

/**
 * The one-time page Claude's start_transcription tool links to, for when Claude's code sandbox can't
 * reach this app: the user picks the same video here, and their browser sends only its sound.
 */
export default async function TranscribePage({ params }: { params: Promise<{ token: string }> }) {
  return <Upload token={(await params).token} />;
}
