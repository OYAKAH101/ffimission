// What a parent sees of a child is deliberately smaller than the child's own dashboard: the overall
// average and class position, attendance, fees, homework and notices, but not the subject-by-subject
// scores or the scanned result sheets. Those are on the child's own login.
export function limitForParent(overview) {
  return { ...overview, results: [], limited: true };
}
