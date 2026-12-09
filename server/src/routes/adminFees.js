import { Router } from 'express';
import { FeeItem, Payment, Pupil, SchoolClass } from '../models/index.js';
import { asyncHandler, parseId, requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';
import { ROLES } from '../lib/constants.js';
import { currentTerm, pupilName } from '../lib/pupilOverview.js';
import { schoolToday } from '../lib/dates.js';
import { parseFeeItem, parsePayment, summarizeFees } from '../lib/feeInput.js';
import { audit } from '../lib/audit.js';

// School fees: the administrator sets what each class owes this term and records payments as
// they come in. Pupils and parents then see the charges, what has been paid and what is left.
const router = Router();
router.use(requireAuth, requirePasswordChanged, requireRole(ROLES.ADMIN));

const noStore = (res) => res.set('Cache-Control', 'no-store');
const NO_TERM = { message: 'The current term has not been set yet. Set it first on the Results page.' };

router.get(
  '/fees',
  asyncHandler(async (req, res) => {
    const term = await currentTerm();
    if (!term) return res.status(409).json(NO_TERM);
    const classId = parseId(req.query.classId);
    const cls = classId && (await SchoolClass.findById(classId).lean());
    if (!cls) return res.status(404).json({ message: 'Class not found.' });

    const pupils = await Pupil.find({ classId: cls._id, status: 'active' }).select('firstName lastName otherNames').lean();
    const where = { session: term.session, term: term.term };
    const [classItems, ownItems, payments] = await Promise.all([
      FeeItem.find({ ...where, classId: cls._id }).sort({ createdAt: 1 }).lean(),
      FeeItem.find({ ...where, pupilId: { $in: pupils.map((p) => p._id) } }).lean(),
      Payment.find({ ...where, pupilId: { $in: pupils.map((p) => p._id) } }).sort({ paidAt: -1 }).lean(),
    ]);
    noStore(res);
    res.json({
      term: { session: term.session, term: term.term },
      items: classItems.map((i) => ({ id: String(i._id), label: i.label, amount: i.amount })),
      pupils: pupils
        .map((p) => {
          const mine = payments.filter((x) => String(x.pupilId) === String(p._id));
          const items = [...classItems, ...ownItems.filter((i) => String(i.pupilId) === String(p._id))];
          return {
            id: String(p._id), name: pupilName(p), ...summarizeFees(items, mine),
            payments: mine.map((x) => ({ id: String(x._id), amount: x.amount, paidAt: x.paidAt, reference: x.reference ?? null })),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    });
  }),
);

router.post(
  '/fees/items',
  asyncHandler(async (req, res) => {
    const term = await currentTerm();
    if (!term) return res.status(409).json(NO_TERM);
    const classId = parseId(req.body?.classId);
    const cls = classId && (await SchoolClass.findById(classId).lean());
    if (!cls) return res.status(404).json({ message: 'Class not found.' });
    const parsed = parseFeeItem(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const item = await FeeItem.create({ classId: cls._id, session: term.session, term: term.term, label: parsed.label, amount: parsed.amount });
    await audit({ action: 'fee_added', actorId: req.user._id, message: `Fee "${parsed.label}" (${parsed.amount}) added for ${cls.name}.`, ip: req.ip });
    res.status(201).json({ id: String(item._id) });
  }),
);

router.delete(
  '/fees/items/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const removed = id && (await FeeItem.findByIdAndDelete(id).lean());
    if (!removed) return res.status(404).json({ message: 'Fee not found.' });
    await audit({ action: 'fee_removed', actorId: req.user._id, message: `Fee "${removed.label}" was removed.`, ip: req.ip });
    res.status(204).end();
  }),
);

router.post(
  '/fees/payments',
  asyncHandler(async (req, res) => {
    const term = await currentTerm();
    if (!term) return res.status(409).json(NO_TERM);
    const pupilId = parseId(req.body?.pupilId);
    const pupil = pupilId && (await Pupil.findOne({ _id: pupilId, status: 'active' }).lean());
    if (!pupil) return res.status(404).json({ message: 'Pupil not found.' });
    const parsed = parsePayment(req.body, schoolToday());
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    try {
      await Payment.create({ pupilId: pupil._id, session: term.session, term: term.term, amount: parsed.amount, paidAt: parsed.paidAt, reference: parsed.reference, recordedBy: req.user._id });
    } catch (error) {
      if (error?.code === 11000) return res.status(409).json({ message: 'A payment with that reference is already recorded.' });
      throw error;
    }
    await audit({ action: 'payment_recorded', actorId: req.user._id, message: `A payment of ${parsed.amount} was recorded for ${pupilName(pupil)}.`, ip: req.ip });
    res.status(201).json({ ok: true });
  }),
);

// Removing a payment corrects a mistake; it is recorded in the activity log.
router.delete(
  '/fees/payments/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const removed = id && (await Payment.findByIdAndDelete(id).lean());
    if (!removed) return res.status(404).json({ message: 'Payment not found.' });
    await audit({ action: 'payment_removed', actorId: req.user._id, message: `A payment of ${removed.amount} was removed.`, ip: req.ip });
    res.status(204).end();
  }),
);

export default router;
