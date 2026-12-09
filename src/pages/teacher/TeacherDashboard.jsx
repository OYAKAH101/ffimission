import { useAuth } from '../../context/useAuth';
import { ClipboardCheck, FileText, GraduationCap, Megaphone, NotebookPen, School } from 'lucide-react';
import { Alert } from '../../components/ui';
import QuickLinks from '../../components/dashboard/QuickLinks';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import AnnouncementsCard from '../../components/dashboard/AnnouncementsCard';
import {
  AssignedClassesCard,
  ResultsManagementCard,
  TeacherAttendanceCard,
  TeacherHomeworkCard,
} from '../../components/dashboard/TeacherPanels';
import { useAsync } from '../../hooks/useAsync';
import { getAnnouncements, getTeacherOverview } from '../../services/dataService';
import { greeting } from '../../utils/format';

const ACTIONS = [
  { to: '/teacher/classes', label: 'My classes', icon: School, ready: true, description: 'See every pupil in your class and how they are doing.' },
  { to: '/teacher/attendance', label: 'Take attendance', icon: ClipboardCheck, ready: true, description: 'Mark today’s register for your class.' },
  { to: '/teacher/results', label: 'Enter results', icon: GraduationCap, ready: true, description: 'Type in scores for your subjects.' },
  { to: '/teacher/scans', label: 'Upload results', icon: FileText, ready: true, description: 'Attach a scanned result sheet to a pupil.' },
  { to: '/teacher/homework', label: 'Set homework', icon: NotebookPen, ready: true, description: 'Give your class homework with a due date.' },
  { to: '/teacher/announcements', label: 'Post a class notice', icon: Megaphone, ready: true, description: 'Write a notice for your class and their parents.' },
];

export default function TeacherDashboard() {
  const { user } = useAuth();
  const overview = useAsync(getTeacherOverview, []);
  const news = useAsync(getAnnouncements, []);

  return (
    <>
      <PageHeader title={`${greeting()}, ${user.name}`} subtitle="Your classes, registers and marking for today." />

      <div className="mb-8">
        <h2 className="mb-3 font-display text-lg font-bold text-navy-900">What would you like to do?</h2>
        <QuickLinks items={ACTIONS} label="Main actions" />
      </div>

      <DataState state={overview} label="Loading your classes…">
        {(data) =>
          data.classes.length === 0 ? (
            <Alert tone="info" title="No classes assigned yet">
              You are not assigned to a class yet. The school office assigns classes and subjects.
            </Alert>
          ) : (
            <div className="space-y-6">
              <AssignedClassesCard classes={data.classes} />

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
                <TeacherAttendanceCard classes={data.classes} followUp={data.followUp} />
                <ResultsManagementCard tasks={data.resultsTasks} />
              </div>

              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
                <TeacherHomeworkCard items={data.homework} />
                <DataState state={news} label="Loading announcements…">
                  {(items) => <AnnouncementsCard items={items} />}
                </DataState>
              </div>
            </div>
          )
        }
      </DataState>
    </>
  );
}
