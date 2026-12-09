import { ClipboardCheck, FileText, Receipt, GraduationCap, Megaphone, School, UserCog, UserPlus, Users, Wallet } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import StatCard from '../../components/dashboard/StatCard';
import QuickLinks from '../../components/dashboard/QuickLinks';
import EnrolmentCard from '../../components/dashboard/EnrolmentCard';
import AnnouncementsCard from '../../components/dashboard/AnnouncementsCard';
import ActivityCard from '../../components/dashboard/ActivityCard';
import { useAsync } from '../../hooks/useAsync';
import { getAdminSummary, getAnnouncements } from '../../services/dataService';
import { greeting } from '../../utils/format';


// Always visible, even while the figures below are loading or have failed.
const ACTIONS = [
  { to: '/admin/pupils', label: 'Add pupils', icon: UserPlus, ready: true, description: 'Add a pupil with photo and give them a login.' },
  { to: '/admin/staff', label: 'Add teachers', icon: UserCog, ready: true, description: 'Create teacher accounts and set their classes.' },
  { to: '/admin/parents', label: 'Add parents', icon: Users, ready: true, description: 'Create parent logins and link their children.' },
  { to: '/admin/announcements', label: 'Post a notice', icon: Megaphone, ready: true, description: 'Write an announcement for everyone, a class or one pupil.' },
  { to: '/admin/fees', label: 'Fees and receipts', icon: Wallet, ready: true, description: 'Set fees, record payments and print receipts.' },
  { to: '/admin/receipts', label: 'Payment receipts', icon: Receipt, ready: true, description: 'Confirm receipts that parents have sent.' },
  { to: '/admin/scans', label: 'Upload results', icon: FileText, ready: true, description: 'Attach a scanned result sheet to a pupil.' },
  { to: '/admin/results', label: 'Enter results', icon: GraduationCap, ready: true, description: 'Type in term scores for any class.' },
  { to: '/admin/attendance', label: 'Take attendance', icon: ClipboardCheck, ready: true, description: 'Mark the daily register for any class.' },
  { to: '/admin/classes', label: 'Classes', icon: School, ready: true, description: 'Class lists, subjects and end-of-session promotion.' },
];

export default function AdminDashboard() {
  const { user } = useAuth();
  const summary = useAsync(getAdminSummary, []);
  const news = useAsync(getAnnouncements, []);

  return (
    <>
      <PageHeader title={`${greeting()}, ${user.name}`} subtitle="Here is how the school looks today." />

      <div className="mb-8">
        <h2 className="mb-3 font-display text-lg font-bold text-navy-900">What would you like to do?</h2>
        <QuickLinks items={ACTIONS} label="Main actions" />
      </div>

      <DataState state={summary} label="Loading school figures…">
        {({ stats, enrolment, activities }) => (
          <>
            <section aria-label="School at a glance" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard icon={Users} label="Total pupils" value={stats.pupils} />
              <StatCard icon={UserCog} label="Total teachers" value={stats.teachers} />
              <StatCard icon={School} label="Classes" value={stats.classes} hint={stats.classRange} />
              <StatCard
                icon={Wallet}
                label="Fees collected"
                value={stats.feesCollectedPercent === null ? '—' : `${stats.feesCollectedPercent}%`}
                hint="of this term's expected fees"
              />
            </section>

            <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-2 xl:grid-cols-3">
              <EnrolmentCard classes={enrolment} />
              <DataState state={news} label="Loading announcements…">
                {(items) => <AnnouncementsCard items={items} />}
              </DataState>
              <div className="lg:col-span-2 xl:col-span-1">
                <ActivityCard items={activities} />
              </div>
            </div>
          </>
        )}
      </DataState>
    </>
  );
}
