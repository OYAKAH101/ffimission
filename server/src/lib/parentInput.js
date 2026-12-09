// Validation for parent accounts and the children linked to them. Pure and tested.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ID = /^[a-f0-9]{24}$/i;
const MAX_CHILDREN = 12;

// A list of pupil ids with at least one, no duplicates, nothing that is not an id.
export function parseChildIds(value) {
  if (!Array.isArray(value) || value.length === 0) return { error: 'Choose at least one child for this parent.' };
  if (value.length > MAX_CHILDREN) return { error: `A parent can have at most ${MAX_CHILDREN} children linked.` };
  if (value.some((id) => typeof id !== 'string' || !ID.test(id))) return { error: 'One of the children is not valid. Reload the page and try again.' };
  return { pupilIds: [...new Set(value)] };
}

export function parseParent({ name, email, pupilIds } = {}) {
  const n = typeof name === 'string' ? name.trim() : '';
  if (n.length < 2 || n.length > 120) return { error: 'Enter the parent’s full name.' };
  const e = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!EMAIL.test(e) || e.length > 200) return { error: 'Enter a valid email address.' };
  const kids = parseChildIds(pupilIds);
  if (kids.error) return { error: kids.error };
  return { name: n, email: e, pupilIds: kids.pupilIds };
}
