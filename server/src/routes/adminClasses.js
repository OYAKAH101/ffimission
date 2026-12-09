import { Router } from 'express';
import { Pupil, SchoolClass, User } from '../models/index.js';
import { asyncHandler, parseId, requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';
import { ROLES } from '../lib/constants.js';
import { endSessionsFor } from '../lib/sessions.js';
import { pupilName } from '../lib/pupilOverview.js';
import { audit } from '../lib/audit.js';
import { parseClassRename, parseStayIds, planPromotion } from '../lib/promotion.js';

const router = Router();
router.use(requireAuth, requirePasswordChanged, requireRole(ROLES.ADMIN));

const ordered = () => SchoolClass.find().sort({ order: 1, name: 1 }).lean();

// Every class with its teacher, subjects and pupils.
router.get(
  '/classes/overview',
  asyncHandler(async (req, res) => {
    const [classes, pupils] = await Promise.all([
      ordered(),
      Pupil.find({ status: 'active' }).select('firstName lastName otherNames classId').sort({ firstName: 1 }).lean(),
    ]);
    const teachers = await User.find({ _id: { $in: classes.map((c) => c.classTeacherId).filter(Boolean) } }).select('name').lean();
    const teacherName = new Map(teachers.map((t) => [String(t._id), t.name]));
    res.set('Cache-Control', 'no-store').json({
      classes: classes.map((c) => ({
        id: String(c._id),
        name: c.name,
        subjects: c.subjects ?? [],
        classTeacher: c.classTeacherId ? teacherName.get(String(c.classTeacherId)) ?? null : null,
        pupils: pupils.filter((p) => String(p.classId) === String(c._id)).map((p) => ({ id: String(p._id), name: pupilName(p) })),
      })),
    });
  }),
);

router.patch(
  '/classes/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const parsed = parseClassRename(req.body?.name);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const cls = id && (await SchoolClass.findById(id));
    if (!cls) return res.status(404).json({ message: 'Class not found.' });
    if (await SchoolClass.exists({ name: parsed.name, _id: { $ne: cls._id } })) return res.status(409).json({ message: 'A class with that name already exists.' });
    const before = cls.name;
    cls.name = parsed.name;
    await cls.save();
    await audit({ action: 'class_renamed', actorId: req.user._id, message: `Class "${before}" was renamed "${cls.name}".`, ip: req.ip });
    res.json({ ok: true });
  }),
);

// Remove a subject from a class (its teacher assignment goes with it; saved scores are kept).
router.delete(
  '/classes/:id/subjects',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const subject = typeof req.body?.subject === 'string' ? req.body.subject : '';
    const cls = id && (await SchoolClass.findById(id));
    if (!cls || !subject) return res.status(404).json({ message: 'Class or subject not found.' });
    cls.subjects = (cls.subjects ?? []).filter((s) => s !== subject);
    cls.subjectTeachers = (cls.subjectTeachers ?? []).filter((s) => s.subject !== subject);
    await cls.save();
    await audit({ action: 'class_subject_removed', actorId: req.user._id, message: `"${subject}" was removed from ${cls.name}.`, ip: req.ip });
    res.json({ ok: true });
  }),
);

async function buildPlan(stayIds) {
  const [classes, pupils] = await Promise.all([ordered(), Pupil.find({ status: 'active' }).select('classId').lean()]);
  return planPromotion(classes.map((c) => ({ id: String(c._id), name: c.name })), pupils.map((p) => ({ id: String(p._id), classId: String(p.classId) })), stayIds);
}

// Shows what promotion would do. Changes nothing.
router.post(
  '/promotion/preview',
  asyncHandler(async (req, res) => {
    const stay = parseStayIds(req.body?.stayPupilIds);
    if (stay.error) return res.status(400).json({ message: stay.error });
    const plan = await buildPlan(stay.ids);
    res.json({ steps: plan.steps, moving: plan.moves.length, graduating: plan.graduates.length });
  }),
);

// Moves every class up one. Pupils in the last class graduate: they are marked as left and their
// logins are switched off. Results, attendance and payments stay on record under each session.
router.post(
  '/promotion',
  asyncHandler(async (req, res) => {
    const stay = parseStayIds(req.body?.stayPupilIds);
    if (stay.error) return res.status(400).json({ message: stay.error });
    if (req.body?.confirm !== true) return res.status(400).json({ message: 'Please confirm the promotion.' });
    const plan = await buildPlan(stay.ids);
    const byTarget = new Map();
    for (const m of plan.moves) byTarget.set(m.toClassId, [...(byTarget.get(m.toClassId) ?? []), m.pupilId]);
    for (const [toClassId, ids] of byTarget) await Pupil.updateMany({ _id: { $in: ids } }, { $set: { classId: toClassId } });
    if (plan.graduates.length) {
      await Pupil.updateMany({ _id: { $in: plan.graduates } }, { $set: { status: 'left' } });
      const accounts = await User.find({ pupilId: { $in: plan.graduates } }).select('_id').lean();
      await User.updateMany({ _id: { $in: accounts.map((a) => a._id) } }, { $set: { active: false } });
      for (const a of accounts) await endSessionsFor(a._id);
    }
    await audit({ action: 'promotion', actorId: req.user._id, message: `Promotion run: ${plan.moves.length} moved up, ${plan.graduates.length} graduated, ${stay.ids.length} repeating.`, ip: req.ip });
    res.json({ moved: plan.moves.length, graduated: plan.graduates.length });
  }),
);

export default router;
