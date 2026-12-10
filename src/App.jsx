import { Route, Routes } from 'react-router-dom';
import { ROLES } from './utils/roles';
import { HomeRedirect, RequireAuth, RequireRole } from './routes/guards';
import ScrollToTop from './routes/ScrollToTop';
import DashboardLayout from './layouts/DashboardLayout';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import NotFoundPage from './pages/NotFoundPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import ComingSoonPage from './pages/ComingSoonPage';
import AdminPupilsPage from './pages/admin/AdminPupilsPage';
import AdminNoticesPage from './pages/admin/AdminNoticesPage';
import AdminStaffPage from './pages/admin/AdminStaffPage';
import MyClassesPage from './pages/records/MyClassesPage';
import HomeworkPage from './pages/records/HomeworkPage';
import ResultScansPage from './pages/records/ResultScansPage';
import AdminReceiptsPage from './pages/admin/AdminReceiptsPage';
import PupilSectionPage from './pages/PupilSectionPage';
import TimetablePage from './pages/records/TimetablePage';
import AdminClassesPage from './pages/admin/AdminClassesPage';
import AdminParentsPage from './pages/admin/AdminParentsPage';
import AdminFeesPage from './pages/admin/AdminFeesPage';
import ResultsEntryPage from './pages/records/ResultsEntryPage';
import AttendancePage from './pages/records/AttendancePage';
import ClassNoticesPage from './pages/records/ClassNoticesPage';
import AdminDashboard from './pages/admin/AdminDashboard';
import TeacherDashboard from './pages/teacher/TeacherDashboard';
import ParentDashboard from './pages/parent/ParentDashboard';
import StudentDashboard from './pages/student/StudentDashboard';

const DASHBOARDS = [
  { role: ROLES.ADMIN, path: '/admin', element: <AdminDashboard />, extra: [
    { path: 'pupils', element: <AdminPupilsPage /> },
    { path: 'announcements', element: <AdminNoticesPage /> },
    { path: 'staff', element: <AdminStaffPage /> },
    { path: 'classes', element: <AdminClassesPage /> },
    { path: 'parents', element: <AdminParentsPage /> },
    { path: 'scans', element: <ResultScansPage /> },
    { path: 'receipts', element: <AdminReceiptsPage /> },
    { path: 'homework', element: <HomeworkPage /> },
    { path: 'timetable', element: <TimetablePage /> },
    { path: 'fees', element: <AdminFeesPage /> },
    { path: 'results', element: <ResultsEntryPage isAdmin /> },
    { path: 'attendance', element: <AttendancePage /> },
  ] },
  { role: ROLES.TEACHER, path: '/teacher', element: <TeacherDashboard />, extra: [
    { path: 'classes', element: <MyClassesPage /> },
    { path: 'scans', element: <ResultScansPage /> },
    { path: 'homework', element: <HomeworkPage /> },
    { path: 'timetable', element: <TimetablePage /> },
    { path: 'results', element: <ResultsEntryPage /> },
    { path: 'attendance', element: <AttendancePage /> },
    { path: 'announcements', element: <ClassNoticesPage /> },
  ] },
  { role: ROLES.PARENT, path: '/parent', element: <ParentDashboard />, extra: [
    { path: 'results', element: <PupilSectionPage section="results" role="parent" /> },
    { path: 'attendance', element: <PupilSectionPage section="attendance" role="parent" /> },
    { path: 'fees', element: <PupilSectionPage section="fees" role="parent" /> },
    { path: 'homework', element: <PupilSectionPage section="homework" role="parent" /> },
    { path: 'timetable', element: <PupilSectionPage section="timetable" role="parent" /> },
  ] },
  { role: ROLES.STUDENT, path: '/student', element: <StudentDashboard />, extra: [
    { path: 'results', element: <PupilSectionPage section="results" role="student" /> },
    { path: 'attendance', element: <PupilSectionPage section="attendance" role="student" /> },
    { path: 'homework', element: <PupilSectionPage section="homework" role="student" /> },
    { path: 'timetable', element: <PupilSectionPage section="timetable" role="student" /> },
  ] },
];

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/change-password" element={<ChangePasswordPage />} />
          {DASHBOARDS.map(({ role, path, element, extra = [] }) => (
            <Route key={role} element={<RequireRole role={role} />}>
              <Route path={path} element={<DashboardLayout />}>
                <Route index element={element} />
                {extra.map((item) => (
                  <Route key={item.path} path={item.path} element={item.element} />
                ))}
                <Route path="*" element={<ComingSoonPage />} />
              </Route>
            </Route>
          ))}
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
