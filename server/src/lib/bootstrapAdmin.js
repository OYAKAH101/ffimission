import { passwordProblem } from './passwordPolicy.js';

// First-time setup without a command line (for example on a phone, or Render's free plan):
// set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in the host's environment settings. If the
// database has no administrator yet, the server creates one on start-up. The password is stored
// only as a hash, and the administrator must choose a new one at first sign-in. After that the
// three settings are ignored, and should be deleted.
//
// Returns { skip: true } when not configured, { error } when configured wrongly, or the account.
export function bootstrapPlan(env) {
  const name = (env.ADMIN_NAME ?? '').trim();
  const email = (env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = env.ADMIN_PASSWORD ?? '';
  if (!name && !email && !password) return { skip: true };
  if (!name) return { error: 'ADMIN_NAME is missing.' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'ADMIN_EMAIL must be a valid email address.' };
  if (password.length < 12) return { error: 'ADMIN_PASSWORD must be at least 12 characters.' };
  const problem = passwordProblem(password, { login: email });
  if (problem) return { error: `ADMIN_PASSWORD: ${problem}` };
  return { name, email, password };
}
