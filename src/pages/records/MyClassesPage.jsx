import { Link } from 'react-router-dom';
import { ClipboardCheck, GraduationCap, School } from 'lucide-react';
import { Alert, Avatar, Badge, Card, CardBody, CardHeader } from '../../components/ui';
import PageHeader from '../../components/dashboard/PageHeader';
import DataState from '../../components/dashboard/DataState';
import { useAsync } from '../../hooks/useAsync';
import { getMyClasses, pupilPhotoUrl } from '../../services/dataService';

// ============================================================================
// Teacher: the classes I teach, every pupil in them, and how each pupil is doing this term.
// ============================================================================
export default function MyClassesPage() {
  const data = useAsync(getMyClasses, []);
  return (
    <>
      <PageHeader title="My classes" subtitle="Every pupil in the classes you teach, with attendance and results progress." />
      <DataState state={data} label="Loading your classes…">
        {({ term, classes }) =>
          classes.length === 0 ? (
            <Alert tone="info" title="No classes assigned yet">
              The school office has not given you a class yet. Ask the administrator to assign you on the Staff page. Your classes will appear here straight away.
            </Alert>
          ) : (
            <div className="space-y-6">
              {classes.map((cls) => (
                <Card key={cls.id} aria-labelledby={`mc-${cls.id}`}>
                  <CardHeader
                    id={`mc-${cls.id}`}
                    icon={School}
                    title={cls.name}
                    description={`${cls.pupils.length} pupil${cls.pupils.length === 1 ? '' : 's'} · ${cls.isClassTeacher ? 'You are the class teacher' : `Your subjects: ${cls.subjects.join(', ')}`}${term ? ` · ${term.term}, ${term.session}` : ''}`}
                  />
                  <CardBody>
                    <div className="mb-3 flex flex-wrap gap-2">
                      {cls.isClassTeacher && <Link to="/teacher/attendance" className="inline-flex items-center gap-1 text-sm font-semibold text-marian-700 underline"><ClipboardCheck className="size-4" aria-hidden="true" />Take attendance</Link>}
                      <Link to="/teacher/results" className="inline-flex items-center gap-1 text-sm font-semibold text-marian-700 underline"><GraduationCap className="size-4" aria-hidden="true" />Enter results</Link>
                    </div>
                    {cls.pupils.length === 0 ? (
                      <p className="text-sm text-navy-700">No pupils in this class yet.</p>
                    ) : (
                      <ul className="divide-y divide-navy-100">
                        {cls.pupils.map((p) => (
                          <li key={p.id} className="flex items-center gap-3 py-3">
                            {p.hasPhoto ? (
                              <img src={pupilPhotoUrl(p.id)} alt="" className="size-11 shrink-0 rounded-full object-cover" />
                            ) : (
                              <Avatar name={p.name} />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-navy-900">{p.name}</p>
                              <p className="text-xs text-navy-600">{p.admissionNo}{p.gender ? ` · ${p.gender}` : ''}</p>
                            </div>
                            <div className="flex flex-col items-end gap-1 text-right">
                              <Badge tone={p.attendancePercent === null ? 'neutral' : p.attendancePercent >= 85 ? 'success' : 'warning'}>
                                {p.attendancePercent === null ? 'No register yet' : `Attendance ${p.attendancePercent}%`}
                              </Badge>
                              <span className="text-xs text-navy-600">{p.subjectsScored} subject{p.subjectsScored === 1 ? '' : 's'} scored</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardBody>
                </Card>
              ))}
            </div>
          )
        }
      </DataState>
    </>
  );
}
