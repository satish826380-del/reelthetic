/**
 * Gives a user credits by hand, for testing and support. Server-only: it needs DATABASE_URL.
 *   npm run credits:grant -- someone@example.com 15 topup "Support: failed edit"
 *   npm run credits:grant -- someone@example.com 3 monthly
 * The user must have signed in to Reelthetic at least once.
 */
import { one } from '../server/db/index.ts';
import { creditStatus, grantCredits } from '../server/credits.ts';

const [email, amountText, kind = 'topup', ...noteParts] = process.argv.slice(2);
const amount = Number(amountText);
if (!email || !Number.isInteger(amount) || amount <= 0 || (kind !== 'topup' && kind !== 'monthly')) {
  console.error('Usage: npm run credits:grant -- <email> <amount> [topup|monthly] [note]');
  process.exit(1);
}
const user = await one<{ id: string }>('SELECT id FROM users WHERE email = ?', email.trim().toLowerCase());
if (!user) {
  console.error(`No Reelthetic account for ${email}. They need to sign in once first.`);
  process.exit(1);
}
console.log('Before:', await creditStatus(user.id));
console.log('After: ', await grantCredits(user.id, amount, kind, noteParts.join(' ')));
process.exit(0);
