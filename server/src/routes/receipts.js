import express, { Router } from 'express';
import { Payment, PaymentReceipt, Pupil, SchoolClass, User } from '../models/index.js';
import { asyncHandler, parseId, requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth.js';
import { ROLES } from '../lib/constants.js';
import { currentTerm, pupilName } from '../lib/pupilOverview.js';
import { schoolToday } from '../lib/dates.js';
import { parsePayment } from '../lib/feeInput.js';
import { FILE_MIME, FILE_TYPES, fileKind, MAX_FILE_BYTES } from '../lib/files.js';
import { audit } from '../lib/audit.js';

// Parents send a photo or PDF of the bank slip or transfer. The office checks it against the
// bank and confirms it, which records the payment; or rejects it with a reason.
const router = Router();
const guard = [requireAuth, requirePasswordChanged];
const parentOnly = [...guard, requireRole(ROLES.PARENT)];
const adminOnly = [...guard, requireRole(ROLES.ADMIN)];

const rowOf = (r, extra = {}) => ({ id: String(r._id), amount: r.amount, paidAt: r.paidAt, reference: r.reference ?? null, status: r.status, note: r.note ?? null, sentAt: r.createdAt, ...extra });

router.post(
  '/receipts',
  ...parentOnly,
  express.raw({ type: FILE_TYPES, limit: MAX_FILE_BYTES }),
  asyncHandler(async (req, res) => {
    const pupilId = parseId(req.query.pupilId);
    const pupil = pupilId && (await Pupil.findOne({ _id: pupilId, status: 'active', guardianIds: req.user._id }).lean());
    if (!pupil) return res.status(404).json({ message: 'Child not found.' });
    const parsed = parsePayment({ amount: req.query.amount, paidAt: req.query.paidAt, reference: req.query.reference }, schoolToday());
    if (parsed.error) return res.status(400).json({ message: parsed.error });
    const kind = fileKind(req.body);
    if (!kind) return res.status(400).json({ message: 'Attach a photo (JPG, PNG) or a PDF of the receipt, no bigger than 10 MB.' });
    if ((await PaymentReceipt.countDocuments({ pupilId: pupil._id, parentId: req.user._id, status: 'pending' })) >= 5) {
      return res.status(409).json({ message: 'You already have 5 receipts waiting for the office to confirm. Please wait for them to be checked.' });
    }
    const receipt = await PaymentReceipt.create({ pupilId: pupil._id, parentId: req.user._id, amount: parsed.amount, paidAt: parsed.paidAt, reference: parsed.reference, contentType: FILE_MIME[kind], data: req.body });
    await audit({ action: 'receipt_sent', actorId: req.user._id, message: `A payment receipt was sent for ${pupilName(pupil)}.`, ip: req.ip });
    res.status(201).json({ receipt: rowOf(receipt) });
  }),
);

// A parent's own receipts for one child, newest first.
router.get(
  '/receipts/mine',
  ...parentOnly,
  asyncHandler(async (req, res) => {
    const pupilId = parseId(req.query.pupilId);
    const pupil = pupilId && (await Pupil.findOne({ _id: pupilId, guardianIds: req.user._id }).select('_id').lean());
    if (!pupil) return res.status(404).json({ message: 'Child not found.' });
    const rows = await PaymentReceipt.find({ pupilId: pupil._id, parentId: req.user._id }).sort({ createdAt: -1 }).limit(30).lean();
    res.set('Cache-Control', 'no-store').json({ receipts: rows.map((r) => rowOf(r)) });
  }),
);

router.get(
  '/admin/receipts',
  ...adminOnly,
  asyncHandler(async (req, res) => {
    const status = ['pending', 'confirmed', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
    const rows = await PaymentReceipt.find({ status }).sort({ createdAt: status === 'pending' ? 1 : -1 }).limit(100).lean();
    const [pupils, parents] = await Promise.all([
      Pupil.find({ _id: { $in: rows.map((r) => r.pupilId) } }).lean(),
      User.find({ _id: { $in: rows.map((r) => r.parentId) } }).select('name').lean(),
    ]);
    const classes = await SchoolClass.find({ _id: { $in: pupils.map((p) => p.classId) } }).select('name').lean();
    const pu = new Map(pupils.map((p) => [String(p._id), p]));
    const cn = new Map(classes.map((c) => [String(c._id), c.name]));
    const pa = new Map(parents.map((p) => [String(p._id), p.name]));
    res.set('Cache-Control', 'no-store').json({
      receipts: rows.map((r) => {
        const p = pu.get(String(r.pupilId));
        return rowOf(r, { pupilName: p ? pupilName(p) : 'Unknown', className: p ? cn.get(String(p.classId)) ?? 'Not assigned' : '', parentName: pa.get(String(r.parentId)) ?? 'Unknown' });
      }),
    });
  }),
);

router.get(
  '/receipts/:id/file',
  ...guard,
  requireRole(ROLES.ADMIN, ROLES.PARENT),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const r = id && (await PaymentReceipt.findById(id).select('+data'));
    if (!r || (req.user.role === ROLES.PARENT && String(r.parentId) !== String(req.user._id))) return res.status(404).json({ message: 'File not found.' });
    res.set({ 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline' });
    res.type(r.contentType).send(r.data);
  }),
);

// Confirming records the payment against the current term. Only a pending receipt can be confirmed,
// and the status is claimed first so two taps cannot record the money twice.
router.post(
  '/admin/receipts/:id/confirm',
  ...adminOnly,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const term = await currentTerm();
    if (!term) return res.status(409).json({ message: 'Set the current term first (Results page), then confirm the receipt.' });
    const r = id && (await PaymentReceipt.findOneAndUpdate({ _id: id, status: 'pending' }, { status: 'confirmed' }, { new: true }).lean());
    if (!r) return res.status(404).json({ message: 'This receipt was already dealt with or does not exist.' });
    try {
      const payment = await Payment.create({ pupilId: r.pupilId, session: term.session, term: term.term, amount: r.amount, paidAt: r.paidAt, reference: r.reference || undefined, recordedBy: req.user._id });
      await PaymentReceipt.updateOne({ _id: r._id }, { paymentId: payment._id });
    } catch (error) {
      await PaymentReceipt.updateOne({ _id: r._id }, { status: 'pending' });
      if (error?.code === 11000) return res.status(409).json({ message: 'A payment with that reference is already recorded. Reject this receipt or fix the reference.' });
      throw error;
    }
    await audit({ action: 'receipt_confirmed', actorId: req.user._id, message: `A receipt of ${r.amount} was confirmed.`, ip: req.ip });
    res.json({ ok: true });
  }),
);

router.post(
  '/admin/receipts/:id/reject',
  ...adminOnly,
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    if (note.length < 3) return res.status(400).json({ message: 'Tell the parent why, for example "Amount does not match the bank".' });
    const r = id && (await PaymentReceipt.findOneAndUpdate({ _id: id, status: 'pending' }, { status: 'rejected', note }, { new: true }).lean());
    if (!r) return res.status(404).json({ message: 'This receipt was already dealt with or does not exist.' });
    await audit({ action: 'receipt_rejected', actorId: req.user._id, message: `A receipt of ${r.amount} was rejected.`, ip: req.ip });
    res.json({ ok: true });
  }),
);

export default router;
