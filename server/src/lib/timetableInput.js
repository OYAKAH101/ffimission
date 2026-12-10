import { DAYS } from './constants.js';

const MAX_ENTRIES = 80;

// A whole week for one class: [{ day, time, subject }]. Order within a day is the order given.
export function parseTimetable(entries) {
  if (!Array.isArray(entries)) return { error: 'The timetable is not valid. Reload the page and try again.' };
  if (entries.length > MAX_ENTRIES) return { error: `A timetable can have at most ${MAX_ENTRIES} lessons.` };
  const rows = [];
  for (const [i, e] of entries.entries()) {
    const day = e?.day;
    const time = typeof e?.time === 'string' ? e.time.trim() : '';
    const subject = typeof e?.subject === 'string' ? e.subject.trim() : '';
    if (!DAYS.includes(day)) return { error: `Lesson ${i + 1}: choose a day from Monday to Friday.` };
    if (!time || time.length > 20) return { error: `${day}: enter the time of each lesson, for example 8:00 – 8:40.` };
    if (!subject || subject.length > 60) return { error: `${day} ${time}: enter the subject.` };
    rows.push({ day, time, subject });
  }
  return { rows };
}
