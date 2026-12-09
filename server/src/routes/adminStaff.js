import { Router } from 'express';
import { SchoolClass, User } from '../models/index.js';
import { asyncHandler, parseId, requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';
import { ROLES } from '../lib/constants.js';
import { generateTempPassword, hashPassword } from '../lib/passwords.js';
import { endSessionsFor } from '../lib/sessions.js';
import { audit } from '../lib/audit.js';
import { deactivationProblem, parseAssignments, parseStaff } from '../lib/staffInput.js';

// The administrator creates and looks after staff accounts (teachers and other administrators)
// and decides which classes and subjects each teacher handles. Teachers are then limited, by the
// server, to exactly those classes (see routes/records.js).
const router = Router();
router.use(requireAuth, requirePasswordChanged, requireRole(ROLES.ADMIN));

const noStore = (res) => res.set('Cache-Control', 'no-store');
const STAFF = [ROLES.ADMIN, ROLES.TEACHER];
const stateOf = (u) => (!u.active ? 'inactive' : u.lockedUntil && u.lockedUntil > new Date() ? 'locked' : u.lastLoginAt ? 'active' : 'never');

router.get(
  '/staff',
  asyncHandler(async (req, res) => {
    const [users, classes] = await Promise.all([
      User.find({ role: { $in: STAFF } }).select('name email role active lastLoginAt lockedUntil').sort({ role: 1, name: 1 }).lean(),
      SchoolClass.find().lean(),
    ]);
    const duties = new Map();
    const add = (id, text) => id && duties.set(String(id), [...(duties.get(String(id)) ?? []), text]);
    for (const cls of classes) {
      add(cls.classTeacherId, `${cls.name} (class teacher)`);
      for (const s of cls.subjectTeachers ?? []) add(s.teacherId, `${cls.name}: ${s.subject}`);
    }
    noStore(res);
    res.json({
      staff: users.map((u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role, state: stateOf(u), duties: duties.get(String(u._id)) ?? [], isYou: String(u._id) === String(req.user._id) })),
    });
  }),
);

router.post(
  '/staff',
  asyncHandler(async (req, res) => {
    const parsed = parseStaff(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    if (await User.exists({ email: parsed.email })) return res.status(409).json({ message: 'An account with that email already exists.' });
    const password = generateTempPassword(12);
    const user = await User.create({ name: parsed.name, email: parsed.email, role: parsed.role, passwordHash: await hashPassword(password), mustChangePassword: true });
    await audit({ action: 'staff_created', actorId: req.user._id, message: `${parsed.role} account created for ${parsed.name}.`, ip: req.ip });
    noStore(res);
    // Shown once. Staff choose their own password at first sign-in, so it is not kept readable.
    res.status(201).json({ id: String(user._id), credentials: { name: user.name, email: user.email, role: user.role, password } });
  }),
);

router.post(
  '/staff/:id/reset-password',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const user = id && (await User.findOne({ _id: id, role: { $in: STAFF } }));
    if (!user) return res.status(404).json({ message: 'Account not found.' });
    const password = generateTempPassword(12);
    user.passwordHash = await hashPassword(password);
    user.mustChangePassword = true;
    user.failedLogins = 0;
    user.lockedUntil = undefined;
    await user.save();
    await endSessionsFor(user._id);
    await audit({ action: 'password_reset', actorId: req.user._id, message: `A new temporary password was issued to ${user.name}.`, ip: req.ip });
    noStore(res);
    res.json({ credentials: { name: user.name, email: user.email, role: user.role, password } });
  }),
);

router.patch(
  '/staff/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (typeof req.body?.active !== 'boolean') return res.status(400).json({ message: 'Say whether the account is active.' });
    const user = id && (await User.findOne({ _id: id, role: { $in: STAFF } }));
    if (!user) return res.status(404).json({ message: 'Account not found.' });
    if (!req.body.active) {
      const problem = deactivationProblem({ target: user, actorId: req.user._id, activeAdmins: await User.countDocuments({ role: ROLES.ADMIN, active: true }) });
      if (problem) return res.status(400).json({ message: problem });
    }
    user.active = req.body.active;
    await user.save();
    if (!user.active) await endSessionsFor(user._id);
    await audit({ action: user.active ? 'staff_activated' : 'staff_deactivated', actorId: req.user._id, message: `${user.name}'s account was ${user.active ? 'reactivated' : 'deactivated'}.`, ip: req.ip });
    res.json({ state: stateOf(user) });
  }),
);

// ------------------------------------------------------ who teaches what

router.get(
  '/assignments',
  asyncHandler(async (req, res) => {
    const [classes, teachers] = await Promise.all([
      SchoolClass.find().sort({ order: 1, name: 1 }).lean(),
      User.find({ role: ROLES.TEACHER, active: true }).select('name').sort({ name: 1 }).lean(),
    ]);
    noStore(res);
    res.json({
      teachers: teachers.map((t) => ({ id: String(t._id), name: t.name })),
      classes: classes.map((c) => ({
        id: String(c._id), name: c.name, subjects: c.subjects ?? [],
        classTeacherId: c.classTeacherId ? String(c.classTeacherId) : null,
        subjectTeachers: (c.subjectTeachers ?? []).map((s) => ({ subject: s.subject, teacherId: String(s.teacherId) })),
      })),
    });
  }),
);

router.put(
  '/classes/:id/teachers',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const cls = id && (await SchoolClass.findById(id));
    if (!cls) return res.status(404).json({ message: 'Class not found.' });
    const parsed = parseAssignments(req.body, cls.subjects ?? []);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    // Only active teacher accounts can be assigned.
    const wanted = [...new Set([parsed.classTeacherId, ...parsed.subjectTeachers.map((s) => s.teacherId)].filter(Boolean))];
    const found = await User.countDocuments({ _id: { $in: wanted }, role: ROLES.TEACHER, active: true });
    if (found !== wanted.length) return res.status(400).json({ message: 'Choose active teachers from the list.' });

    cls.classTeacherId = parsed.classTeacherId ?? undefined;
    cls.subjectTeachers = parsed.subjectTeachers;
    await cls.save();
    await audit({ action: 'teachers_assigned', actorId: req.user._id, message: `Teachers were assigned for ${cls.name}.`, ip: req.ip });
    res.json({ ok: true });
  }),
);

export default router;
