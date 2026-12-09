import { useState } from 'react';
import { useAuth } from '../../context/useAuth';
import { Alert, Avatar, Badge, Card, CardBody, CardHeader } from '../../components/ui';
import { GraduationCap } from 'lucide-react';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import PupilProfileCard from '../../components/dashboard/PupilProfileCard';
import AttendanceCard from '../../components/dashboard/AttendanceCard';
import FeesCard from '../../components/dashboard/FeesCard';
import ReceiptsCard from '../../components/dashboard/ReceiptsCard';
import HomeworkCard from '../../components/dashboard/HomeworkCard';
import TimetableCard from '../../components/dashboard/TimetableCard';
import AnnouncementsCard from '../../components/dashboard/AnnouncementsCard';
import { useAsync } from '../../hooks/useAsync';
import { getAnnouncements, getMyPupils, getPupilOverview, pupilPhotoUrl } from '../../services/dataService';
import { greeting, formatNaira } from '../../utils/format';
import { attendanceSummary, feeSummary } from '../../utils/pupilStats';

// One parent account, several children. The server returns only the pupils linked to this account.
// A parent sees a deliberately smaller view than the child's own dashboard: the child's own login
// shows the subject-by-subject results and the result sheets.
export default function ParentDashboard() {
  const { user } = useAuth();
  const children = useAsync(getMyPupils, []);

  return (
    <>
      <PageHeader title={`${greeting()}, ${user.name}`} subtitle="Welcome to the school portal. Here is how your children are getting on this term." />
      <DataState state={children} label="Loading your children…">
        {(list) =>
          list.length === 0 ? (
            <Alert tone="info" title="No pupils linked yet">No pupil is linked to your account. Please contact the school office.</Alert>
          ) : (
            <Children list={list} />
          )
        }
      </DataState>
    </>
  );
}

function Children({ list }) {
  const [activeId, setActiveId] = useState(list[0].id);
  const news = useAsync(getAnnouncements, []);
  const active = list.find((child) => child.id === activeId);

  return (
    <div className="space-y-6">
      <section aria-labelledby="kids-title">
        <h2 id="kids-title" className="mb-3 font-display text-lg font-bold text-navy-900">Your children ({list.length})</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((child) => <ChildCard key={child.id} child={child} active={child.id === activeId} onOpen={() => setActiveId(child.id)} />)}
        </ul>
      </section>

      <p className="sr-only" role="status">Showing {active.name}, {active.className}</p>
      <ChildDetail key={activeId} child={active} />

      <DataState state={news} label="Loading announcements…">
        {(items) => <AnnouncementsCard items={items} layout="grid" />}
      </DataState>
    </div>
  );
}

function ChildCard({ child, active, onOpen }) {
  const overview = useAsync(() => getPupilOverview(child.id), [child.id]);
  const pupil = overview.data;
  const attendance = pupil ? attendanceSummary(pupil.attendance) : null;
  const fees = pupil ? feeSummary(pupil.fees) : null;
  return (
    <li>
      <button type="button" onClick={onOpen} aria-pressed={active}
        className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marian-600 ${active ? 'border-navy-800 bg-navy-50 shadow-sm' : 'border-navy-200 bg-white hover:border-navy-400'}`}>
        {child.hasPhoto ? <img src={pupilPhotoUrl(child.id)} alt="" className="size-14 shrink-0 rounded-full object-cover" /> : <Avatar name={child.name} size="lg" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold text-navy-900">{child.name}</span>
          <span className="block text-sm text-navy-700">{child.className}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            {attendance && <Badge tone={attendance.percent === null ? 'neutral' : attendance.percent >= 85 ? 'success' : 'warning'}>{attendance.percent === null ? 'No register yet' : `Attendance ${attendance.percent}%`}</Badge>}
            {fees && fees.total > 0 && <Badge tone={fees.balance === 0 ? 'success' : 'warning'}>{fees.balance === 0 ? 'Fees paid' : `Owes ${formatNaira(fees.balance)}`}</Badge>}
          </span>
        </span>
      </button>
    </li>
  );
}

function ChildDetail({ child }) {
  const overview = useAsync(() => getPupilOverview(child.id), [child.id]);
  return (
    <DataState state={overview} label={`Loading ${child.firstName}'s records…`}>
      {(pupil) => {
        const fees = feeSummary(pupil.fees);
        const attendance = attendanceSummary(pupil.attendance);
        const stats = [
          { label: 'Average score', value: pupil.average ? pupil.average.score : '—' },
          { label: 'Attendance', value: attendance.percent === null ? '—' : `${attendance.percent}%` },
          { label: 'Fees balance', value: fees.total === 0 ? '—' : fees.balance === 0 ? 'Nil' : formatNaira(fees.balance) },
        ];
        return (
          <div className="space-y-6">
            <PupilProfileCard pupil={pupil} stats={stats} />

            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
              <div className="min-w-0 space-y-6 xl:col-span-2">
                <Card aria-labelledby="lim-results">
                  <CardHeader id="lim-results" icon={GraduationCap} title="Results summary" />
                  <CardBody>
                    <p className="text-sm text-navy-800">
                      {pupil.average ? <>Overall average: <strong>{pupil.average.score}</strong>{pupil.position ? <> · Class position: <strong>{pupil.position}</strong></> : null}.</> : 'No results have been entered for this term yet.'}
                    </p>
                    <p className="mt-2 text-sm text-navy-700">To see {child.firstName}’s subject scores and result sheets, sign in with {child.firstName}’s own login. Ask the school office if you need the login.</p>
                  </CardBody>
                </Card>
                <ReceiptsCard pupilId={child.id} childName={child.firstName} />
              </div>
              <div className="min-w-0 space-y-6">
                <FeesCard fees={pupil.fees} />
                <AttendanceCard attendance={pupil.attendance} />
                <HomeworkCard items={pupil.homework} />
              </div>
            </div>

            <TimetableCard timetable={pupil.timetable} idPrefix="parent-tt" />
          </div>
        );
      }}
    </DataState>
  );
}
