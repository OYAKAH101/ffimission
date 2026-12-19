import express, { Router } from 'express';
import { Pupil, ResultScan, SchoolClass, User } from '../models/index.js';
import { asyncHandler, parseId, requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';
import { canViewPupil } from '../lib/access.js';
import { ROLES } from '../lib/constants.js';
import { currentTerm, pupilName } from '../lib/pupilOverview.js';
import { cleanTitle, FILE_MIME, FILE_TYPES, fileKind, MAX_FILE_BYTES } from '../lib/files.js';
import { audit } from '../lib/audit.js';

// Result sheets that were scanned or photographed instead of typed. Staff attach them to a pupil
// (found by login name); the pupil sees them on their own dashboard. Parents see a summary only.
const router = Router();
const guard = [requireAuth, requirePasswordChanged];
const staff = [...guard, requireRole(ROLES.ADMIN, ROLES.TEACHER)];
const escapeRegex = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function teacherClassIds(user) {
  if (user.role !== ROLES.TEACHER) return [];
  return (await SchoolClass.distinct('_id', { $or: [{ classTeacherId: user._id }, { 'subjectTeachers.teacherId': user._id }] })).map(String);
}
async function mayOpen(req, pupil) {
  return canViewPupil(
    { id: String(req.user._id), role: req.user.role, pupilId: req.user.pupilId && String(req.user.pupilId) },
    { id: String(pupil._id), classId: String(pupil.classId), guardianIds: (pupil.guardianIds ?? []).map(String) },
    { teacherClassIds: await teacherClassIds(req.user) },
  );
}
const rowOf = (s) => ({ id: String(s._id), title: s.title, session: s.session, term: s.term, kind: s.contentType === 'application/pdf' ? 'pdf' : 'image', uploadedAt: s.createdAt });

// Find a pupil by login name or by name, among the pupils this person may work with.
router.get(
  '/scans/find-pupil',
  ...staff,
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    if (q.length < 2) return res.json({ pupils: [] });
    const rx = new RegExp(escapeRegex(q), 'i');
    const [byLogin, byName] = await Promise.all([
      User.find({ role: ROLES.STUDENT, username: rx }).select('pupilId username').limit(15).lean(),
      Pupil.find({ status: 'active', $or: [{ firstName: rx }, { lastName: rx }] }).select('_id').limit(15).lean(),
    ]);
    const ids = [...new Set([...byLogin.map((u) => String(u.pupilId)), ...byName.map((p) => String(p._id))])];
    const filter = { _id: { $in: ids }, status: 'active' };
    if (req.user.role === ROLES.TEACHER) filter.classId = { $in: await teacherClassIds(req.user) };
    const pupils = await Pupil.find(filter).limit(10).lean();
    const [classes, users] = await Promise.all([
      SchoolClass.find({ _id: { $in: pupils.map((p) => p.classId) } }).select('name').lean(),
      User.find({ role: ROLES.STUDENT, pupilId: { $in: pupils.map((p) => p._id) } }).select('pupilId username').lean(),
    ]);
    const cn = new Map(classes.map((c) => [String(c._id), c.name]));
    const un = new Map(users.map((u) => [String(u.pupilId), u.username]));
    res.set('Cache-Control', 'no-store').json({ pupils: pupils.map((p) => ({ id: String(p._id), name: pupilName(p), className: cn.get(String(p.classId)) ?? 'Not assigned', username: un.get(String(p._id)) ?? null })) });
  }),
);

// Everyone in a class, so a whole class can be done from one list.
router.get(
  '/scans/class-pupils',
  ...staff,
  asyncHandler(async (req, res) => {
    const classId = parseId(req.query.classId);
    const cls = classId && (await SchoolClass.findById(classId).lean());
    if (!cls) return res.status(404).json({ message: 'Class not found.' });
    if (req.user.role === ROLES.TEACHER && !(await teacherClassIds(req.user)).includes(String(cls._id))) return res.status(404).json({ message: 'Class not found.' });
    const term = await currentTerm();
    const pupils = await Pupil.find({ classId: cls._id, status: 'active' }).sort({ firstName: 1 }).lean();
    const [users, counts] = await Promise.all([
      User.find({ role: ROLES.STUDENT, pupilId: { $in: pupils.map((p) => p._id) } }).select('pupilId username').lean(),
      term ? ResultScan.aggregate([{ $match: { pupilId: { $in: pupils.map((p) => p._id) }, session: term.session, term: term.term } }, { $group: { _id: '$pupilId', n: { $sum: 1 } } }]) : [],
    ]);
    const un = new Map(users.map((u) => [String(u.pupilId), u.username]));
    const cn = new Map(counts.map((c) => [String(c._id), c.n]));
    res.set('Cache-Control', 'no-store').json({ pupils: pupils.map((p) => ({ id: String(p._id), name: pupilName(p), username: un.get(String(p._id)) ?? null, sheets: cn.get(String(p._id)) ?? 0 })) });
  }),
);

router.post(
  '/scans',
  ...staff,
  express.raw({ type: FILE_TYPES, limit: MAX_FILE_BYTES }),
  asyncHandler(async (req, res) => {
    const pupilId = parseId(req.query.pupilId);
    const pupil = pupilId && (await Pupil.findOne({ _id: pupilId, status: 'active' }).lean());
    if (!pupil || !(await mayOpen(req, pupil))) return res.status(404).json({ message: 'Pupil not found.' });
    const kind = fileKind(req.body);
    if (!kind) return res.status(400).json({ message: 'Choose a photo (JPG, PNG) or a PDF no bigger than 10 MB.' });
    const term = await currentTerm();
    if (!term) return res.status(409).json({ message: 'The administrator has not set the current term yet.' });
    if ((await ResultScan.countDocuments({ pupilId: pupil._id, session: term.session, term: term.term })) >= 20) {
      return res.status(409).json({ message: 'This pupil already has 20 result sheets for this term. Remove one first.' });
    }
    const scan = await ResultScan.create({ pupilId: pupil._id, session: term.session, term: term.term, title: cleanTitle(req.query.title, 'Term results'), contentType: FILE_MIME[kind], data: req.body, uploadedBy: req.user._id });
    await audit({ action: 'result_scan_uploaded', actorId: req.user._id, message: `A result sheet was uploaded for ${pupilName(pupil)}.`, ip: req.ip });
    res.status(201).json({ scan: rowOf(scan) });
  }),
);

// The sheets for one pupil: staff who may open the pupil, and the pupil. Not parents.
router.get(
  '/pupils/:id/scans',
  ...guard,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const pupil = id && (await Pupil.findById(id).lean());
    if (!pupil || req.user.role === ROLES.PARENT || !(await mayOpen(req, pupil))) return res.status(404).json({ message: 'Pupil not found.' });
    const scans = await ResultScan.find({ pupilId: pupil._id }).sort({ createdAt: -1 }).limit(60).lean();
    res.set('Cache-Control', 'no-store').json({ scans: scans.map(rowOf) });
  }),
);

async function loadScan(req, withData) {
  const id = parseId(req.params.id);
  const q = id && ResultScan.findById(id);
  const scan = q && (await (withData ? q.select('+data') : q));
  const pupil = scan && (await Pupil.findById(scan.pupilId).lean());
  if (!scan || !pupil || req.user.role === ROLES.PARENT || !(await mayOpen(req, pupil))) return {};
  return { scan, pupil };
}

router.get(
  '/scans/:id/file',
  ...guard,
  asyncHandler(async (req, res) => {
    const { scan } = await loadScan(req, true);
    if (!scan) return res.status(404).json({ message: 'File not found.' });
    res.set({ 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' });
    res.type(scan.contentType).send(scan.data);
  }),
);

router.delete(
  '/scans/:id',
  ...staff,
  asyncHandler(async (req, res) => {
    const { scan, pupil } = await loadScan(req, false);
    if (!scan || !(req.user.role === ROLES.ADMIN || String(scan.uploadedBy) === String(req.user._id))) return res.status(404).json({ message: 'File not found.' });
    await scan.deleteOne();
    await audit({ action: 'result_scan_removed', actorId: req.user._id, message: `A result sheet was removed for ${pupilName(pupil)}.`, ip: req.ip });
    res.status(204).end();
  }),
);

export default router;
