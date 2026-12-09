// End-of-session promotion. Pure so it can be tested without a database.
// `classes` must already be in school order (lowest class first). Each class moves up to the
// next one; pupils in the last class graduate. Pupils in `stayIds` repeat their class.
export function planPromotion(classes, pupils, stayIds = []) {
  const stay = new Set(stayIds.map(String));
  const moves = [];
  const graduates = [];
  const steps = [];
  classes.forEach((cls, index) => {
    const next = classes[index + 1] ?? null;
    const members = pupils.filter((p) => String(p.classId) === String(cls.id));
    if (members.length === 0) return;
    let staying = 0;
    for (const p of members) {
      if (stay.has(String(p.id))) staying += 1;
      else if (next) moves.push({ pupilId: String(p.id), toClassId: String(next.id) });
      else graduates.push(String(p.id));
    }
    steps.push({ fromId: String(cls.id), fromName: cls.name, toId: next ? String(next.id) : null, toName: next ? next.name : null, count: members.length - staying, staying });
  });
  return { moves, graduates, steps };
}

export function parseClassRename(name) {
  const n = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (n.length < 2 || n.length > 40) return { error: 'Enter a class name of 2 to 40 characters.' };
  return { name: n };
}

export function parseStayIds(value) {
  if (value === undefined) return { ids: [] };
  if (!Array.isArray(value) || value.length > 500 || value.some((x) => typeof x !== 'string' || !/^[a-f0-9]{24}$/i.test(x))) return { error: 'The list of pupils who stay is not valid. Reload the page and try again.' };
  return { ids: [...new Set(value)] };
}
