import { apiRequest } from './apiClient';
import { API_BASE_URL } from '../utils/config';

// Every screen gets its data through these functions. The server decides what the signed-in
// person may see: the browser never says "give me pupil X's data" without the server
// checking that X really belongs to this account.

const DATE_FIELDS = new Set(['due', 'dueDate', 'postedAt', 'at']);

// JSON has no dates, so turn the known date fields back into Date objects.
function reviveDates(value) {
  if (Array.isArray(value)) return value.map(reviveDates);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        DATE_FIELDS.has(key) && typeof item === 'string' ? new Date(item) : reviveDates(item),
      ]),
    );
  }
  return value;
}

const get = async (path) => reviveDates(await apiRequest(path));

export const getMyPupils = async () => (await get('/me/pupils')).pupils;
export const getPupilOverview = async (pupilId) =>
  (await get(`/pupils/${encodeURIComponent(pupilId)}/overview`)).pupil;
export const getAnnouncements = async () => (await get('/announcements')).announcements;
export const getAdminSummary = () => get('/admin/summary');
export const getTeacherOverview = () => get('/teacher/overview');
export const getCurrentTerm = async () => (await get('/term')).term;

// The photograph is served by the API only to people allowed to see that pupil.
export const pupilPhotoUrl = (pupilId, version) =>
  `${API_BASE_URL}/pupils/${encodeURIComponent(pupilId)}/photo${version ? `?v=${version}` : ''}`;

// ---- administrator: pupils, classes and logins
export const getAdminPupils = async () => (await get('/admin/pupils')).pupils;
export const getAdminClasses = async () => (await get('/admin/classes')).classes;
export const createClass = (name) => apiRequest('/admin/classes', { method: 'POST', body: { name } });
export const addStandardClasses = () => apiRequest('/admin/classes/standard', { method: 'POST' });
// Returns { pupil, credentials: { username, password } }.
export const createPupil = (details) => apiRequest('/admin/pupils', { method: 'POST', body: details });
export const updatePupil = async (id, changes) =>
  (await apiRequest(`/admin/pupils/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes })).pupil;
export const resetPupilPassword = async (id) =>
  (await apiRequest(`/admin/pupils/${encodeURIComponent(id)}/reset-password`, { method: 'POST' })).credentials;
export const uploadPupilPhoto = (id, file) =>
  apiRequest(`/admin/pupils/${encodeURIComponent(id)}/photo`, { method: 'POST', file });
export const getAdminCredentials = async () => (await get('/admin/credentials')).credentials;

// ---- administrator: send notices (to everyone, a group, one class or one pupil)
// `target` is { audience } or { classId } or { pupilId }.
export const sendAnnouncement = (title, body, target) =>
  apiRequest('/admin/announcements', { method: 'POST', body: { title, body, ...target } });
export const deleteAnnouncement = (id) => apiRequest(`/admin/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });

// ---- administrators and teachers: enter results, take the register, notices to a class
export const getRecordClasses = () => get('/records/classes'); // { term, classes: [{ id, name, subjects, canRegister, canManage }] }
export const getMyClasses = () => get('/records/my-classes'); // { term, classes: [{ id, name, subjects, isClassTeacher, pupils: [...] }] }
export const getHomework = (classId) => get(`/records/classes/${encodeURIComponent(classId)}/homework`); // { subjects, homework }
export const addHomework = (classId, body) => apiRequest(`/records/classes/${encodeURIComponent(classId)}/homework`, { method: 'POST', body });
export const deleteHomework = (classId, id) => apiRequest(`/records/classes/${encodeURIComponent(classId)}/homework/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const getTimetable = (classId) => get(`/records/classes/${encodeURIComponent(classId)}/timetable`); // { canEdit, subjects, entries }
export const saveTimetable = (classId, entries) => apiRequest(`/records/classes/${encodeURIComponent(classId)}/timetable`, { method: 'PUT', body: { entries } });
export const getScanClassPupils = async (classId) => (await get(`/scans/class-pupils?classId=${encodeURIComponent(classId)}`)).pupils;
export const setCurrentTerm = (session, term) => apiRequest('/records/term', { method: 'PUT', body: { session, term } });
export const addClassSubjects = async (classId, body) =>
  (await apiRequest(`/records/classes/${encodeURIComponent(classId)}/subjects`, { method: 'POST', body })).subjects;
export const getResultSheet = (classId, subject) =>
  get(`/records/results?classId=${encodeURIComponent(classId)}&subject=${encodeURIComponent(subject)}`);
export const saveResultSheet = (classId, subject, scores) =>
  apiRequest('/records/results', { method: 'PUT', body: { classId, subject, scores } });
export const getRegister = (classId, date) =>
  get(`/records/attendance?classId=${encodeURIComponent(classId)}&date=${encodeURIComponent(date)}`);
export const saveRegister = (classId, date, marks) =>
  apiRequest('/records/attendance', { method: 'PUT', body: { classId, date, marks } });
export const sendClassNotice = (classId, title, body) =>
  apiRequest('/records/notices', { method: 'POST', body: { classId, title, body } });

// ---- administrator: staff accounts and who teaches what
export const getStaff = async () => (await get('/admin/staff')).staff;
// Returns { credentials: { name, email, role, password } }; the password is shown once.
export const createStaff = (name, email, role) => apiRequest('/admin/staff', { method: 'POST', body: { name, email, role } });
export const resetStaffPassword = async (id) => (await apiRequest(`/admin/staff/${encodeURIComponent(id)}/reset-password`, { method: 'POST' })).credentials;
export const setStaffActive = (id, active) => apiRequest(`/admin/staff/${encodeURIComponent(id)}`, { method: 'PATCH', body: { active } });
export const getAssignments = () => get('/admin/assignments'); // { teachers, classes }
export const saveAssignments = (classId, classTeacherId, subjectTeachers) =>
  apiRequest(`/admin/classes/${encodeURIComponent(classId)}/teachers`, { method: 'PUT', body: { classTeacherId, subjectTeachers } });

// ---- administrator: parent accounts
export const getParents = async () => (await get('/admin/parents')).parents;
export const createParent = (name, email, pupilIds) => apiRequest('/admin/parents', { method: 'POST', body: { name, email, pupilIds } });
export const setParentChildren = (id, pupilIds) => apiRequest(`/admin/parents/${encodeURIComponent(id)}/children`, { method: 'PUT', body: { pupilIds } });
export const resetParentPassword = async (id) => (await apiRequest(`/admin/parents/${encodeURIComponent(id)}/reset-password`, { method: 'POST' })).credentials;
export const setParentActive = (id, active) => apiRequest(`/admin/parents/${encodeURIComponent(id)}`, { method: 'PATCH', body: { active } });

// ---- administrator: classes and end-of-session promotion
export const getClassOverview = async () => (await get('/admin/classes/overview')).classes;
export const renameClass = (id, name) => apiRequest(`/admin/classes/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name } });
export const removeClassSubject = (id, subject) => apiRequest(`/admin/classes/${encodeURIComponent(id)}/subjects`, { method: 'DELETE', body: { subject } });
export const previewPromotion = (stayPupilIds) => apiRequest('/admin/promotion/preview', { method: 'POST', body: { stayPupilIds } });
export const runPromotion = (stayPupilIds) => apiRequest('/admin/promotion', { method: 'POST', body: { stayPupilIds, confirm: true } });

// ---- result sheets (scans or photos) attached to a pupil
export const findPupilsForScan = async (q) => (await get(`/scans/find-pupil?q=${encodeURIComponent(q)}`)).pupils;
export const uploadScan = async (pupilId, title, file) =>
  (await apiRequest(`/scans?pupilId=${encodeURIComponent(pupilId)}&title=${encodeURIComponent(title)}`, { method: 'POST', file })).scan;
export const getPupilScans = async (pupilId) => (await get(`/pupils/${encodeURIComponent(pupilId)}/scans`)).scans.map((s) => ({ ...s, uploadedAt: new Date(s.uploadedAt) }));
export const deleteScan = (id) => apiRequest(`/scans/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const scanFileUrl = (id) => `${API_BASE_URL}/scans/${encodeURIComponent(id)}/file`;

// ---- payment receipts sent by parents, confirmed by the office
export const sendReceipt = async (pupilId, { amount, paidAt, reference }, file) =>
  (await apiRequest(`/receipts?pupilId=${encodeURIComponent(pupilId)}&amount=${encodeURIComponent(amount)}&paidAt=${encodeURIComponent(paidAt)}&reference=${encodeURIComponent(reference ?? '')}`, { method: 'POST', file })).receipt;
export const getMyReceipts = async (pupilId) => (await get(`/receipts/mine?pupilId=${encodeURIComponent(pupilId)}`)).receipts.map((r) => ({ ...r, sentAt: new Date(r.sentAt), paidAt: new Date(r.paidAt) }));
export const getAdminReceipts = async (status) => (await get(`/admin/receipts?status=${encodeURIComponent(status)}`)).receipts.map((r) => ({ ...r, sentAt: new Date(r.sentAt), paidAt: new Date(r.paidAt) }));
export const confirmReceipt = (id) => apiRequest(`/admin/receipts/${encodeURIComponent(id)}/confirm`, { method: 'POST' });
export const rejectReceipt = (id, note) => apiRequest(`/admin/receipts/${encodeURIComponent(id)}/reject`, { method: 'POST', body: { note } });
export const receiptFileUrl = (id) => `${API_BASE_URL}/receipts/${encodeURIComponent(id)}/file`;

// ---- administrator: school fees and payments
export const getFeeSheet = (classId) => get(`/admin/fees?classId=${encodeURIComponent(classId)}`);
export const addFeeItem = (classId, label, amount) => apiRequest('/admin/fees/items', { method: 'POST', body: { classId, label, amount } });
export const deleteFeeItem = (id) => apiRequest(`/admin/fees/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const recordPayment = (pupilId, amount, paidAt, reference) =>
  apiRequest('/admin/fees/payments', { method: 'POST', body: { pupilId, amount, paidAt, reference } });
export const deletePayment = (id) => apiRequest(`/admin/fees/payments/${encodeURIComponent(id)}`, { method: 'DELETE' });
