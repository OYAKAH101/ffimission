import { Router } from 'express';
import { Pupil, SchoolClass, User } from '../models/index.js';
import { asyncHandler, parseId, requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';
import { ROLES } from '../lib/constants.js';
import { generateTempPassword, hashPassword } from '../lib/passwords.js';
import { endSessionsFor } from '../lib/sessions.js';
import { pupilName } from '../lib/pupilOverview.js';
import { audit } from '../lib/audit.js';
import { parseChildIds, parseParent } from '../lib/parentInput.js';

// Parent accounts. A parent is linked to one or more pupils (Pupil.guardianIds) and the server
// then lets that account see exactly those pupils and no others (see lib/access.js).
const router = Router();
router.use(requireAuth, requirePasswordChanged, requireRole(ROLES.ADMIN));

const noStore = (res) => res.set('Cache-Control', 'no-store');
const stateOf = (u) => (!u.active ? 'inactive' : u.lockedUntil && u.lockedUntil > new Date() ? 'locked' : u.lastLoginAt ? 'active' : 'never');

async function activePupilsExist(ids) {
  return (await Pupil.countDocuments({ _id: { $in: ids }, status: 'active' })) === ids.length;
}

router.get(
  '/parents',
  asyncHandler(async (req, res) => {
    const [parents, pupils, classes] = await Promise.all([
      User.find({ role: ROLES.PARENT }).select('name email active lastLoginAt lockedUntil').sort({ name: 1 }).lean(),
      Pupil.find({ status: 'active', 'guardianIds.0': { $exists: true } }).select('firstName lastName otherNames classId guardianIds').lean(),
      SchoolClass.find().select('name').lean(),
    ]);
    const className = new Map(classes.map((c) => [String(c._id), c.name]));
    const kids = new Map();
    for (const p of pupils) {
      for (const g of p.guardianIds) {
        kids.set(String(g), [...(kids.get(String(g)) ?? []), { id: String(p._id), name: pupilName(p), className: className.get(String(p.classId)) ?? 'Not assigned' }]);
      }
    }
    noStore(res);
    res.json({ parents: parents.map((u) => ({ id: String(u._id), name: u.name, email: u.email, state: stateOf(u), children: kids.get(String(u._id)) ?? [] })) });
  }),
);

router.post(
  '/parents',
  asyncHandler(async (req, res) => {
    const parsed = parseParent(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    if (!(await activePupilsExist(parsed.pupilIds))) return res.status(400).json({ message: 'One of the children was not found. Reload the page and try again.' });
    if (await User.exists({ email: parsed.email })) {
      return res.status(409).json({ message: 'An account with that email already exists. To add another child to that parent, use Edit children on their row.' });
    }
    const password = generateTempPassword(12);
    const user = await User.create({ name: parsed.name, email: parsed.email, role: ROLES.PARENT, passwordHash: await hashPassword(password), mustChangePassword: true });
    await Pupil.updateMany({ _id: { $in: parsed.pupilIds } }, { $addToSet: { guardianIds: user._id } });
    await audit({ action: 'parent_created', actorId: req.user._id, message: `A parent account was created for ${parsed.name} (${parsed.pupilIds.length} child(ren)).`, ip: req.ip });
    noStore(res);
    res.status(201).json({ id: String(user._id), credentials: { name: user.name, email: user.email, role: user.role, password } });
  }),
);

// Sets exactly which pupils belong to this parent.
router.put(
  '/parents/:id/children',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const parent = id && (await User.findOne({ _id: id, role: ROLES.PARENT }).lean());
    if (!parent) return res.status(404).json({ message: 'Parent not found.' });
    const parsed = parseChildIds(req.body?.pupilIds);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    if (!(await activePupilsExist(parsed.pupilIds))) return res.status(400).json({ message: 'One of the children was not found. Reload the page and try again.' });
    await Pupil.updateMany({ guardianIds: parent._id, _id: { $nin: parsed.pupilIds } }, { $pull: { guardianIds: parent._id } });
    await Pupil.updateMany({ _id: { $in: parsed.pupilIds } }, { $addToSet: { guardianIds: parent._id } });
    await audit({ action: 'parent_children_set', actorId: req.user._id, message: `The children linked to ${parent.name} were updated.`, ip: req.ip });
    res.json({ ok: true });
  }),
);

router.post(
  '/parents/:id/reset-password',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const user = id && (await User.findOne({ _id: id, role: ROLES.PARENT }));
    if (!user) return res.status(404).json({ message: 'Parent not found.' });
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
  '/parents/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    if (typeof req.body?.active !== 'boolean') return res.status(400).json({ message: 'Say whether the account is active.' });
    const user = id && (await User.findOne({ _id: id, role: ROLES.PARENT }));
    if (!user) return res.status(404).json({ message: 'Parent not found.' });
    user.active = req.body.active;
    await user.save();
    if (!user.active) await endSessionsFor(user._id);
    await audit({ action: user.active ? 'parent_activated' : 'parent_deactivated', actorId: req.user._id, message: `${user.name}'s account was ${user.active ? 'reactivated' : 'deactivated'}.`, ip: req.ip });
    res.json({ state: stateOf(user) });
  }),
);

export default router;
