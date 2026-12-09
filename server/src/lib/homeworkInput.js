import { parseDay } from './dates.js';

// One piece of homework: a subject, what to do, and the day it is due.
export function parseHomework({ subject, title, due } = {}, allowedSubjects = null) {
  const s = typeof subject === 'string' ? subject.trim() : '';
  if (!s || s.length > 60) return { error: 'Choose the subject.' };
  if (allowedSubjects && !allowedSubjects.includes(s)) return { error: 'You can only set homework for subjects you teach in this class.' };
  const t = typeof title === 'string' ? title.trim().replace(/\s+/g, ' ') : '';
  if (t.length < 3) return { error: 'Write what the pupils must do, for example "Read pages 12 to 14 and answer questions 1 to 5".' };
  if (t.length > 300) return { error: 'Please keep the homework to 300 characters or less.' };
  const day = parseDay(due);
  if (!day) return { error: 'Choose the day it is due.' };
  return { subject: s, title: t, due: day };
}
