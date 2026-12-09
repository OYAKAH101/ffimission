// Validation for staff accounts and teacher assignments. Pure functions, tested in
// test/staffInput.test.js.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ID = /^[a-f0-9]{24}$/i;
export const STAFF_ROLES = ['teacher', 'admin'];

export function parseStaff({ name, email, role } = {}) {
  const n = typeof name === 'string' ? name.trim() : '';
  if (n.length < 2 || n.length > 120) return { error: 'Enter the person’s full name.' };
  const e = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!EMAIL.test(e) || e.length > 200) return { error: 'Enter a valid email address.' };
  if (!STAFF_ROLES.includes(role)) return { error: 'Choose Teacher or Administrator.' };
  return { name: n, email: e, role };
}

// body: { classTeacherId: id | null, subjectTeachers: [{ subject, teacherId }] }
// subjects: the class's subject list. Returns clean values or { error }.
export function parseAssignments(body, subjects) {
  const classTeacherId = body?.classTeacherId ?? null;
  if (classTeacherId !== null && !ID.test(String(classTeacherId))) return { error: 'Choose a class teacher from the list.' };
  const list = body?.subjectTeachers ?? [];
  if (!Array.isArray(list) || list.length > 40) return { error: 'The subject list is not valid.' };
  const seen = new Set();
  const out = [];
  for (const row of list) {
    if (!row || typeof row.subject !== 'string' || !subjects.includes(row.subject)) return { error: 'One of the subjects is not in this class.' };
    if (!ID.test(String(row.teacherId))) return { error: 'Choose a teacher from the list.' };
    if (seen.has(row.subject)) return { error: `${row.subject} appears twice.` };
    seen.add(row.subject);
    out.push({ subject: row.subject, teacherId: String(row.teacherId) });
  }
  return { classTeacherId: classTeacherId === null ? null : String(classTeacherId), subjectTeachers: out };
}

// Deactivating: never yourself, and never the last active administrator.
export function deactivationProblem({ target, actorId, activeAdmins }) {
  if (String(target._id) === String(actorId)) return 'You cannot deactivate your own account.';
  if (target.role === 'admin' && target.active && activeAdmins <= 1) return 'There must be at least one active administrator.';
  return null;
}
