import { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { Alert, Card, CardBody, CardHeader } from '../components/ui';
import PageHeader from '../components/dashboard/PageHeader';
import DataState from '../components/dashboard/DataState';
import ChildSwitcher from '../components/dashboard/ChildSwitcher';
import ResultsCard from '../components/dashboard/ResultsCard';
import ResultSheets from '../components/dashboard/ResultSheets';
import AttendanceCard from '../components/dashboard/AttendanceCard';
import FeesCard from '../components/dashboard/FeesCard';
import ReceiptsCard from '../components/dashboard/ReceiptsCard';
import HomeworkCard from '../components/dashboard/HomeworkCard';
import TimetableCard from '../components/dashboard/TimetableCard';
import { useAsync } from '../hooks/useAsync';
import { getMyPupils, getPupilOverview } from '../services/dataService';

const TITLES = {
  results: ['Results', 'This term’s results.'],
  attendance: ['Attendance', 'Days present, absent and late this term.'],
  fees: ['School fees', 'What is owed, what has been paid, and where to send receipts.'],
  homework: ['Homework', 'Homework set by the teachers.'],
  timetable: ['Timetable', 'The weekly lesson timetable.'],
};

// One page per section (results, attendance, fees, homework, timetable) for a parent's child
// (a switcher appears when there are several) or for the pupil's own record.
export default function PupilSectionPage({ section, role }) {
  const mine = useAsync(getMyPupils, []);
  const [title, subtitle] = TITLES[section];
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <DataState state={mine} label="Loading…">
        {(list) =>
          list.length === 0 ? (
            <Alert tone="info" title="No pupil linked yet">Please contact the school office.</Alert>
          ) : (
            <Section list={list} section={section} role={role} />
          )
        }
      </DataState>
    </>
  );
}

function Section({ list, section, role }) {
  const [activeId, setActiveId] = useState(list[0].id);
  const active = list.find((p) => p.id === activeId);
  const overview = useAsync(() => getPupilOverview(activeId), [activeId]);
  return (
    <>
      {list.length > 1 && <ChildSwitcher pupils={list} activeId={activeId} onChange={setActiveId} />}
      <DataState state={overview} label={`Loading ${active.firstName}'s records…`}>
        {(pupil) => (
          <div className="space-y-6">
            {section === 'results' &&
              (role === 'parent' ? (
                <Card aria-labelledby="lim-r">
                  <CardHeader id="lim-r" icon={GraduationCap} title="Results summary" />
                  <CardBody>
                    <p className="text-sm text-navy-800">
                      {pupil.average ? <>Overall average: <strong>{pupil.average.score}</strong>{pupil.position ? <> · Class position: <strong>{pupil.position}</strong></> : null}.</> : 'No results have been entered for this term yet.'}
                    </p>
                    <p className="mt-2 text-sm text-navy-700">To see {active.firstName}’s subject scores and result sheets, sign in with {active.firstName}’s own login. Ask the school office if you need it.</p>
                  </CardBody>
                </Card>
              ) : (
                <>
                  <ResultsCard pupil={pupil} />
                  <Card aria-labelledby="sheets-t">
                    <CardHeader id="sheets-t" icon={GraduationCap} title="Result sheets" description="Scanned sheets uploaded by your teachers." />
                    <CardBody><ResultSheets pupilId={active.id} /></CardBody>
                  </Card>
                </>
              ))}
            {section === 'attendance' && <AttendanceCard attendance={pupil.attendance} />}
            {section === 'fees' && (
              <>
                <FeesCard fees={pupil.fees} />
                {role === 'parent' && <ReceiptsCard pupilId={active.id} childName={active.firstName} />}
              </>
            )}
            {section === 'homework' && <HomeworkCard items={pupil.homework} />}
            {section === 'timetable' && <TimetableCard timetable={pupil.timetable} idPrefix={`${role}-tt`} />}
          </div>
        )}
      </DataState>
    </>
  );
}
