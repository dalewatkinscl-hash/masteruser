import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { canViewAllEmployeeProfiles } from '../utils/employeeProfile';
import { canAccessHrCases } from '../utils/peopleCasesAccess';
import {
  APPRAISAL_CYCLE_MONTHS,
  APPRAISAL_RATINGS,
  DUE_SOON_DAYS,
  addAppraisalMonths,
  appraisalDueLabel,
  appraisalRatingLabel,
  appraisalStatusLabel,
  deleteAppraisal,
  fetchAppraisals,
  fetchEmployeeAppraisals,
  formatAppraisalDate,
  saveAppraisal,
} from '../utils/appraisals';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'due_soon', label: 'Due soon' },
  { id: 'current', label: 'Up to date' },
  { id: 'missing', label: 'No dates' },
];

const SORTS = [
  { id: 'name', label: 'Employee A–Z' },
  { id: 'due', label: 'Next due' },
];

const DEPARTMENT_GROUP_ORDER = [
  'Accounts',
  'Cloud Nine',
  'Compliance',
  'Driving',
  'Part Time Driver',
  'Casual Driver',
  'Operations',
  'Sales',
  'Training, Development & Performance',
  'Workshop',
];

function compareText(left, right) {
  return String(left || '').localeCompare(String(right || ''), undefined, { sensitivity: 'base' });
}

function departmentGroupLabel(employee) {
  const department = String(employee?.department || '').trim();
  if (department.toLowerCase() === 'casual drivers') return 'Casual Driver';
  return department || 'No department';
}

function groupAppraisalRows(rows) {
  const buckets = new Map();
  rows.forEach((employee) => {
    const label = departmentGroupLabel(employee);
    if (!buckets.has(label)) buckets.set(label, []);
    buckets.get(label).push(employee);
  });
  const rank = new Map(DEPARTMENT_GROUP_ORDER.map((name, index) => [name.toLowerCase(), index]));
  return [...buckets.entries()]
    .sort(([left], [right]) => {
      const leftRank = rank.has(left.toLowerCase()) ? rank.get(left.toLowerCase()) : 1000;
      const rightRank = rank.has(right.toLowerCase()) ? rank.get(right.toLowerCase()) : 1000;
      if (leftRank !== rightRank) return leftRank - rightRank;
      if (left === 'No department') return 1;
      if (right === 'No department') return -1;
      return compareText(left, right);
    })
    .map(([label, groupRows]) => ({ id: label.toLowerCase(), label, rows: groupRows }));
}

function compareAppraisalRows(left, right, sort) {
  const byName = () => compareText(left.fullName || left.email, right.fullName || right.email);
  if (sort === 'due') {
    const leftDue = left.nextDueDate || '9999-99-99';
    const rightDue = right.nextDueDate || '9999-99-99';
    if (leftDue !== rightDue) return leftDue < rightDue ? -1 : 1;
    return byName();
  }
  return byName();
}

const STATUS_STYLES = {
  overdue: 'bg-red-500/15 text-red-200 border-red-500/30',
  due_soon: 'bg-amber-500/15 text-amber-100 border-amber-500/30',
  current: 'bg-emerald-500/15 text-emerald-100 border-emerald-500/30',
  missing: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
};

function todayIso() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const read = (type) => parts.find((part) => part.type === type)?.value || '';
  return `${read('year')}-${read('month')}-${read('day')}`;
}

const NOTE_FIELDS = [
  { key: 'lateness', label: 'Late & Sick' },
  { key: 'performance', label: 'Performance' },
  { key: 'careerGoals', label: 'Career goals' },
  { key: 'issuesSuggestions', label: 'Issues & suggestions' },
];

const OUTCOME_LABELS = {
  informal_action: 'Informal action',
  file_note_for_improvement: 'File note for improvement',
  verbal_warning: 'Verbal warning',
  written_warning: 'Written warning',
  final_written_warning: 'Final written warning',
  pip: 'Performance improvement plan',
  training_required: 'Training required',
  dismissal: 'Dismissal',
};

function combineLateSick(appraisal) {
  const lateness = String(appraisal?.lateness || '').trim();
  const sick = String(appraisal?.sick || '').trim();
  if (lateness && sick) return `${lateness}\n\nSick:\n${sick}`;
  if (sick) return `Sick:\n${sick}`;
  return lateness;
}

function blankNotes() {
  return {
    lateness: '',
    sick: '',
    disciplinaries: '',
    performance: '',
    careerGoals: '',
    issuesSuggestions: '',
    samsaraEvents: '',
    weekendAvailability: '',
  };
}

function emptyForm(reviewerName) {
  const appraisalDate = todayIso();
  return {
    id: '',
    appraisalDate,
    reviewerName: reviewerName || '',
    rating: 'good',
    summary: '',
    objectives: '',
    nextDueDate: addAppraisalMonths(appraisalDate),
    ...blankNotes(),
  };
}

function notesFromAppraisal(appraisal) {
  const notes = blankNotes();
  Object.keys(notes).forEach((key) => {
    notes[key] = appraisal?.[key] || '';
  });
  notes.lateness = combineLateSick(appraisal);
  notes.sick = '';
  return notes;
}

function isDrivingStaff(employee) {
  const value = employee?.drivingStaff;
  if (value === true) return true;
  const text = String(value || '').trim().toLowerCase();
  return text === 'yes' || text === 'y' || text === 'true' || text === '1';
}

function isDriverEmployee(employee) {
  if (!employee) return false;
  if (isDrivingStaff(employee)) return true;
  const department = String(employee.department || '').trim().toLowerCase();
  return department === 'driving' || department === 'part time driver';
}

function disciplinaryCaseLabel(item) {
  const outcome = OUTCOME_LABELS[item.outcomePreset]
    || String(item.stage || 'in progress').split('_').filter(Boolean).join(' ');
  const expires = item.warningExpiresAt ? ` · until ${formatAppraisalDate(item.warningExpiresAt)}` : '';
  return `${item.title || 'Disciplinary case'} · ${outcome}${expires}`;
}

function StatusBadge({ row }) {
  const status = row?.status || 'missing';
  return (
    <span className={`inline-flex max-w-full items-center rounded-full border px-2.5 py-1 text-xs font-medium whitespace-normal ${STATUS_STYLES[status] || STATUS_STYLES.missing}`}>
      {appraisalStatusLabel(row)}
    </span>
  );
}

function LastTime({ when, children }) {
  if (!when) return null;
  return (
    <div className="rounded-lg border border-[#1a2540] bg-[#0b1220] px-3 py-2">
      <p className="text-[11px] font-medium uppercase tracking-widest text-slate-500">
        Last appraisal · {when}
      </p>
      <div className="mt-1 text-sm text-slate-300 whitespace-pre-wrap">{children}</div>
    </div>
  );
}

function NoteField({ label, value, onChange, previous, previousWhen, hint = '' }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-400">{label}</p>
      <LastTime when={previousWhen}>{previous || 'Nothing recorded'}</LastTime>
      <textarea
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={3}
        className="w-full bg-[#060e1a] border border-[#1a2540] text-slate-100 text-sm rounded-lg px-3 py-2"
      />
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function DisciplinaryLinks({ cases, canOpen }) {
  if (!cases?.length) {
    return <p className="text-xs text-slate-500">No live disciplinaries in People Cases.</p>;
  }
  return (
    <ul className="space-y-2">
      {cases.map((item) => {
        const label = disciplinaryCaseLabel(item);
        const className = 'block rounded-lg border border-[#1a2540] bg-[#060e1a] px-3 py-2 text-sm text-slate-200';
        if (!canOpen) {
          return <li key={item.id} className={className}>{label}</li>;
        }
        return (
          <li key={item.id}>
            <Link to={`/dashboard/hr/cases/${item.id}`} className={`${className} text-indigo-200 hover:text-indigo-100`}>
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function isSeniorManagerRow(employee) {
  return String(employee?.jobRole || '').trim().toLowerCase() === 'senior manager';
}

function AppraisalTable({ rows, onOpen }) {
  const groups = groupAppraisalRows(rows);
  return (
    <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-xl border border-[#1a2540]">
      <table className="w-full min-w-[920px] table-fixed text-sm">
        <colgroup>
          <col className="w-[34%]" />
          <col className="w-[18%]" />
          <col className="w-[28%]" />
          <col className="w-[20%]" />
        </colgroup>
        <thead className="bg-[#0b1220] text-left text-xs font-semibold uppercase tracking-widest text-slate-400">
          <tr>
            <th className="px-4 py-3">Employee</th>
            <th className="px-4 py-3">Last appraisal</th>
            <th className="px-4 py-3">Next due</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <DepartmentBlock key={group.id} group={group} onOpen={onOpen} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DepartmentBlock({ group, onOpen }) {
  return (
    <>
      <tr className="border-t border-[#1a2540] bg-[#0b1220]">
        <td colSpan={4} className="px-4 py-2 text-xs font-semibold uppercase tracking-widest text-slate-300">
          {group.label}
          <span className="ml-2 font-medium text-slate-500">{group.rows.length}</span>
        </td>
      </tr>
      {group.rows.map((employee) => (
        <tr
          key={employee.uid}
          className="border-t border-[#1a2540] hover:bg-[#0b1220]/80 cursor-pointer"
          onClick={() => onOpen(employee)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onOpen(employee);
            }
          }}
          tabIndex={0}
        >
          <td className="px-4 py-3 align-top">
            <p className="font-medium text-white">
              {employee.fullName || employee.email || 'Unnamed employee'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {[employee.jobRole, employee.managerName ? `Manager ${employee.managerName}` : '']
                .filter(Boolean)
                .join(' · ') || employee.email || '—'}
              {!employee.isActive ? ' · Inactive' : ''}
            </p>
          </td>
          <td className="px-4 py-3 align-top text-slate-300 whitespace-nowrap">
            {employee.lastAppraisalDate ? formatAppraisalDate(employee.lastAppraisalDate) : '—'}
            {employee.latestRating ? (
              <span className="block text-xs text-slate-500 mt-0.5 whitespace-normal">
                {appraisalRatingLabel(employee.latestRating)}
              </span>
            ) : null}
          </td>
          <td className="px-4 py-3 align-top text-slate-300 whitespace-nowrap">{appraisalDueLabel(employee)}</td>
          <td className="px-4 py-3 align-top">
            <StatusBadge row={employee} />
          </td>
        </tr>
      ))}
    </>
  );
}

function CloseIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export default function Appraisals() {
  const { user } = useAuth();
  const reviewerDefault = user?.fullName || user?.email || '';
  const [employees, setEmployees] = useState([]);
  const [seniorManagers, setSeniorManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('name');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [selectedUid, setSelectedUid] = useState('');
  const [history, setHistory] = useState([]);
  const [validDisciplinaries, setValidDisciplinaries] = useState([]);
  const [detailEmployee, setDetailEmployee] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [panelError, setPanelError] = useState('');
  const [form, setForm] = useState(() => emptyForm(''));
  const [nextDueTouched, setNextDueTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [attendance, setAttendance] = useState(null);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [lateSickTouched, setLateSickTouched] = useState(false);
  const [autoFilledLateSick, setAutoFilledLateSick] = useState('');

  const load = async () => {
    const payload = await fetchAppraisals();
    setEmployees(payload.employees || []);
    setSeniorManagers(payload.seniorManagers || []);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError('');
        await load();
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to load appraisals.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const population = useMemo(
    () => employees.filter((employee) => {
      const department = String(employee.department || '').trim().toLowerCase();
      const name = String(employee.fullName || '').trim().toLowerCase();
      const email = String(employee.email || '').trim().toLowerCase();
      if (department === 'director' || department === 'directors') return false;
      if (department === 'casual driver' || department === 'casual drivers') return false;
      if (isSeniorManagerRow(employee)) return false;
      if (name === 'driver' || name === 'test driver' || name === 'test office') return false;
      if (
        email === 'driver@countrylion.co.uk'
        || email === 'testdriver@countrylion.co.uk'
        || email === 'testoffice@countrylion.co.uk'
      ) return false;
      return includeInactive || employee.isActive;
    }),
    [employees, includeInactive],
  );

  const seniorPopulation = useMemo(
    () => seniorManagers.filter((employee) => includeInactive || employee.isActive),
    [seniorManagers, includeInactive],
  );

  const counts = useMemo(() => {
    const next = { all: 0, overdue: 0, due_soon: 0, current: 0, missing: 0 };
    [...population, ...seniorPopulation].forEach((employee) => {
      next.all += 1;
      if (employee.status && employee.status !== 'all' && next[employee.status] !== undefined) {
        next[employee.status] += 1;
      }
    });
    return next;
  }, [population, seniorPopulation]);

  const applyView = (rows) => {
    const query = search.trim().toLowerCase();
    return rows.filter((employee) => {
      if (filter !== 'all' && employee.status !== filter) return false;
      if (!query) return true;
      const haystack = [
        employee.fullName,
        employee.email,
        employee.department,
        employee.jobRole,
        employee.managerName,
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    }).sort((left, right) => compareAppraisalRows(left, right, sort));
  };

  const roster = useMemo(
    () => [...population, ...seniorPopulation],
    [population, seniorPopulation],
  );
  const visible = useMemo(
    () => applyView(roster),
    [roster, filter, search, sort],
  );

  const selected = [...employees, ...seniorManagers].find((employee) => employee.uid === selectedUid) || null;
  const canOpenEmployee = canViewAllEmployeeProfiles(user);

  const openEmployee = (employee) => {
    setSelectedUid(employee.uid);
    setPanelError('');
    setHistory([]);
    setValidDisciplinaries([]);
    setDetailEmployee(null);
    setNextDueTouched(false);
    setLateSickTouched(false);
    setAutoFilledLateSick('');
    setAttendance(null);
    setForm(emptyForm(reviewerDefault));
  };

  const closePanel = () => {
    setSelectedUid('');
    setPanelError('');
    setHistory([]);
    setValidDisciplinaries([]);
    setDetailEmployee(null);
  };

  useEffect(() => {
    if (!selectedUid) return undefined;
    let cancelled = false;
    (async () => {
      try {
        setHistoryLoading(true);
        setPanelError('');
        const payload = await fetchEmployeeAppraisals(selectedUid);
        if (!cancelled) {
          setHistory(payload.appraisals || []);
          setValidDisciplinaries(payload.validDisciplinaries || []);
          setDetailEmployee(payload.employee || null);
        }
      } catch (err) {
        if (!cancelled) setPanelError(err.message || 'Failed to load appraisal history.');
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedUid]);

  useEffect(() => {
    if (!selectedUid || !form.appraisalDate) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setAttendanceLoading(true);
        const payload = await fetchEmployeeAppraisals(selectedUid, {
          appraisalDate: form.appraisalDate,
          excludeId: form.id,
        });
        if (cancelled) return;
        const nextAttendance = payload.attendance || null;
        setAttendance(nextAttendance);
        if (!form.id && !lateSickTouched && nextAttendance?.available) {
          const text = nextAttendance.text || '';
          setAutoFilledLateSick(text);
          setForm((current) => (
            current.id || current.appraisalDate !== form.appraisalDate
              ? current
              : { ...current, lateness: text }
          ));
        }
      } catch (err) {
        if (!cancelled) {
          setAttendance({ available: false, error: err.message || 'Could not read the Attendance portal.' });
        }
      } finally {
        if (!cancelled) setAttendanceLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedUid, form.appraisalDate, form.id, lateSickTouched]);

  useEffect(() => {
    if (!selectedUid) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') closePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedUid]);

  const updateForm = (key, value) => {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === 'appraisalDate' && !nextDueTouched) {
        next.nextDueDate = addAppraisalMonths(value);
      }
      return next;
    });
    if (key === 'nextDueDate') setNextDueTouched(true);
    if (key === 'lateness') setLateSickTouched(true);
  };

  const startEdit = (appraisal) => {
    setNextDueTouched(true);
    setLateSickTouched(true);
    setForm({
      id: appraisal.id,
      appraisalDate: appraisal.appraisalDate || '',
      reviewerName: appraisal.reviewerName || reviewerDefault,
      rating: appraisal.rating || 'good',
      summary: appraisal.summary || '',
      objectives: appraisal.objectives || '',
      nextDueDate: appraisal.nextDueDate || addAppraisalMonths(appraisal.appraisalDate),
      ...notesFromAppraisal(appraisal),
    });
    setPanelError('');
  };

  const resetForm = () => {
    setNextDueTouched(false);
    setLateSickTouched(false);
    const next = emptyForm(reviewerDefault);
    if (attendance?.available && attendance.text && next.appraisalDate === form.appraisalDate) {
      next.lateness = attendance.text;
      setAutoFilledLateSick(attendance.text);
    } else {
      setAutoFilledLateSick('');
    }
    setForm(next);
    setPanelError('');
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    setPanelError('');
    try {
      await saveAppraisal({
        id: form.id || undefined,
        employeeUid: selected.uid,
        appraisalDate: form.appraisalDate,
        reviewerName: form.reviewerName,
        rating: form.rating,
        summary: form.summary,
        objectives: form.objectives,
        lateness: form.lateness,
        sick: '',
        disciplinaries: form.disciplinaries,
        performance: form.performance,
        careerGoals: form.careerGoals,
        issuesSuggestions: form.issuesSuggestions,
        samsaraEvents: form.samsaraEvents,
        weekendAvailability: form.weekendAvailability,
        nextDueDate: form.nextDueDate,
      });
      await load();
      const payload = await fetchEmployeeAppraisals(selected.uid);
      setHistory(payload.appraisals || []);
      setValidDisciplinaries(payload.validDisciplinaries || []);
      setNextDueTouched(false);
      setLateSickTouched(false);
      setAutoFilledLateSick('');
      setForm(emptyForm(reviewerDefault));
      setPanelError('');
    } catch (err) {
      setPanelError(err.message || 'Failed to save appraisal.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (appraisal) => {
    const when = formatAppraisalDate(appraisal.appraisalDate);
    if (!window.confirm(`Delete the appraisal from ${when}?`)) return;
    setDeletingId(appraisal.id);
    setPanelError('');
    try {
      await deleteAppraisal(appraisal.id);
      if (form.id === appraisal.id) resetForm();
      await load();
      const payload = await fetchEmployeeAppraisals(selected.uid);
      setHistory(payload.appraisals || []);
      setValidDisciplinaries(payload.validDisciplinaries || []);
    } catch (err) {
      setPanelError(err.message || 'Failed to delete appraisal.');
    } finally {
      setDeletingId('');
    }
  };

  const appraisalEmployee = detailEmployee?.uid === selected?.uid
    ? { ...selected, ...detailEmployee }
    : selected;
  const canOpenCases = canAccessHrCases(user);
  const previousAppraisal = (() => {
    const others = history.filter((item) => item.id !== form.id);
    if (!form.id) return others[0] || null;
    const older = others.filter((item) => (item.appraisalDate || '') < (form.appraisalDate || ''));
    return older[0] || null;
  })();
  const showSamsara = isDrivingStaff(appraisalEmployee)
    || Boolean(form.samsaraEvents || previousAppraisal?.samsaraEvents);
  const showWeekend = isDriverEmployee(appraisalEmployee);
  const previousWhen = previousAppraisal ? formatAppraisalDate(previousAppraisal.appraisalDate) : '';
  const lateSickHint = (() => {
    if (form.id) return 'Saved Late & Sick notes stay as recorded. Attendance portal entries are filled in on a new appraisal.';
    if (attendanceLoading) return 'Checking the Attendance portal for lateness and sickness…';
    if (attendance && attendance.available === false) {
      return attendance.error || 'Could not read lateness and sickness from the Attendance portal.';
    }
    if (attendance?.available) {
      const edited = lateSickTouched && form.lateness !== autoFilledLateSick;
      return edited
        ? 'Filled from the Attendance portal, then edited.'
        : 'Filled automatically from lateness and sickness recorded in the Attendance portal.';
    }
    return '';
  })();
  const linkedDisciplinaries = form.id
    ? (history.find((item) => item.id === form.id)?.disciplinaryCases || [])
    : validDisciplinaries;

  return (
    <div className="flex flex-col min-w-0 w-full">
      <div className="px-4 sm:px-8 py-6 border-b border-[#1a2540]">
        <h1 className="text-2xl font-bold text-white">Appraisals</h1>
        <p className="text-sm text-slate-400 mt-1 max-w-3xl">
          Reviews are due every {APPRAISAL_CYCLE_MONTHS} months after the last appraisal.
          People with no appraisal on file are due {APPRAISAL_CYCLE_MONTHS} months after their start date.
          Due soon means the next {DUE_SOON_DAYS} days.
        </p>
      </div>

      <div className="min-w-0">
        <div className="px-4 sm:px-8 py-6 space-y-5 min-w-0">
          {error && (
            <div className="bg-red-500/10 border border-red-500/25 rounded-lg p-4">
              <p className="text-red-300 text-sm">{error}</p>
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {FILTERS.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                    active
                      ? 'border-indigo-500/50 bg-indigo-500/10'
                      : 'border-[#1a2540] bg-[#0b1220] hover:border-indigo-500/30'
                  }`}
                >
                  <p className="text-2xl font-semibold text-white">{counts[item.id] || 0}</p>
                  <p className="text-xs text-slate-400 mt-1">{item.label}</p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, department, role, manager…"
              className="w-full sm:w-80 min-h-11 bg-[#060e1a] border border-[#1a2540] text-slate-100 text-sm rounded-lg px-4 py-2.5 focus:outline-none focus:border-indigo-500/60"
            />
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <span className="text-slate-500">Order by</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className="min-h-11 bg-[#060e1a] border border-[#1a2540] text-slate-100 text-sm rounded-lg px-3 py-2.5 focus:outline-none focus:border-indigo-500/60"
              >
                {SORTS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(event) => setIncludeInactive(event.target.checked)}
                className="rounded border-[#1a2540]"
              />
              Include inactive
            </label>
            <p className="text-sm text-slate-500 ml-auto">
              {loading ? 'Loading…' : `${visible.length} shown`}
            </p>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Loading appraisals…</p>
          ) : (
            visible.length === 0 ? (
              <div className="rounded-xl border border-[#1a2540] bg-[#0b1220] px-6 py-10 text-center">
                <p className="text-slate-300 text-sm">No employees match this view.</p>
              </div>
            ) : (
              <AppraisalTable rows={visible} onOpen={openEmployee} />
            )
          )}
        </div>
      </div>

      {selected && createPortal(
        <div className="fixed inset-0 z-[200] flex justify-end">
          <button
            type="button"
            className="absolute inset-0 bg-black/60"
            aria-label="Close appraisals"
            onClick={closePanel}
          />
          <aside className="relative h-full w-full max-w-[min(72rem,calc(100vw-2.5rem))] bg-[#0b1220] border-l border-[#1a2540] shadow-2xl flex flex-col">
            <div className="shrink-0 px-5 py-4 border-b border-[#1a2540] flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  {selected.fullName || selected.email || 'Employee'}
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {[selected.jobRole, selected.department].filter(Boolean).join(' · ') || 'No role recorded'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <StatusBadge row={selected} />
                  {canOpenEmployee ? (
                    <Link
                      to={`/dashboard/hr/employees/${selected.uid}`}
                      className="text-xs text-indigo-300 hover:text-indigo-200"
                    >
                      Open employee
                    </Link>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={closePanel}
                className="shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-white bg-[#1a2540] hover:bg-[#243352]"
              >
                Close
                <CloseIcon />
              </button>
            </div>

            <div className="flex-1 overflow-auto px-5 py-4 space-y-6">
              {panelError && (
                <div className="bg-red-500/10 border border-red-500/25 rounded-lg p-3">
                  <p className="text-red-300 text-sm">{panelError}</p>
                </div>
              )}

              <form onSubmit={handleSave} className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-white">
                    {form.id ? 'Edit appraisal' : 'Record appraisal'}
                  </h3>
                  {form.id ? (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs text-slate-400 hover:text-slate-200"
                    >
                      Cancel edit
                    </button>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs text-slate-400">
                    Appraisal date
                    <input
                      type="date"
                      required
                      value={form.appraisalDate}
                      onChange={(event) => updateForm('appraisalDate', event.target.value)}
                      className="mt-1 w-full bg-[#060e1a] border border-[#1a2540] text-slate-100 text-sm rounded-lg px-3 py-2"
                    />
                  </label>
                  <label className="block text-xs text-slate-400">
                    Next due
                    <input
                      type="date"
                      required
                      value={form.nextDueDate}
                      onChange={(event) => updateForm('nextDueDate', event.target.value)}
                      className="mt-1 w-full bg-[#060e1a] border border-[#1a2540] text-slate-100 text-sm rounded-lg px-3 py-2"
                    />
                  </label>
                </div>
                <label className="block text-xs text-slate-400">
                  Reviewer
                  <input
                    type="text"
                    required
                    value={form.reviewerName}
                    onChange={(event) => updateForm('reviewerName', event.target.value)}
                    className="mt-1 w-full bg-[#060e1a] border border-[#1a2540] text-slate-100 text-sm rounded-lg px-3 py-2"
                  />
                </label>
                <div className="space-y-2">
                  <p className="text-xs text-slate-400">Rating</p>
                  <LastTime when={previousWhen}>
                    {previousAppraisal?.rating ? appraisalRatingLabel(previousAppraisal.rating) : 'Nothing recorded'}
                  </LastTime>
                  <select
                    aria-label="Rating"
                    value={form.rating}
                    onChange={(event) => updateForm('rating', event.target.value)}
                    className="w-full bg-[#060e1a] border border-[#1a2540] text-slate-100 text-sm rounded-lg px-3 py-2"
                  >
                    {APPRAISAL_RATINGS.map((rating) => (
                      <option key={rating.id} value={rating.id}>{rating.label}</option>
                    ))}
                  </select>
                </div>
                {[...NOTE_FIELDS.slice(0, 1), { key: 'disciplinaries', label: 'Disciplinaries' }].map((field) => (
                  <div key={field.key} className="space-y-2">
                    {field.key === 'disciplinaries' ? (
                      <>
                        <p className="text-xs text-slate-400">Disciplinaries</p>
                        <LastTime when={previousWhen}>
                          {previousAppraisal?.disciplinaries || 'Nothing recorded'}
                          {previousAppraisal?.disciplinaryCases?.length ? (
                            <div className="mt-2">
                              <DisciplinaryLinks cases={previousAppraisal.disciplinaryCases} canOpen={canOpenCases} />
                            </div>
                          ) : null}
                        </LastTime>
                        <DisciplinaryLinks cases={linkedDisciplinaries} canOpen={canOpenCases} />
                        <p className="text-xs text-slate-500">
                          Live People Cases only. Expired, cleared, and no-further-action cases are left out.
                        </p>
                        <textarea
                          aria-label="Disciplinary notes"
                          value={form.disciplinaries}
                          onChange={(event) => updateForm('disciplinaries', event.target.value)}
                          rows={3}
                          className="w-full bg-[#060e1a] border border-[#1a2540] text-slate-100 text-sm rounded-lg px-3 py-2"
                        />
                      </>
                    ) : (
                      <NoteField
                        label={field.label}
                        value={form[field.key]}
                        onChange={(value) => updateForm(field.key, value)}
                        previous={field.key === 'lateness' ? combineLateSick(previousAppraisal) : previousAppraisal?.[field.key]}
                        previousWhen={previousWhen}
                        hint={field.key === 'lateness' ? lateSickHint : ''}
                      />
                    )}
                  </div>
                ))}
                {NOTE_FIELDS.slice(1).map((field) => (
                  <NoteField
                    key={field.key}
                    label={field.label}
                    value={form[field.key]}
                    onChange={(value) => updateForm(field.key, value)}
                    previous={previousAppraisal?.[field.key]}
                    previousWhen={previousWhen}
                  />
                ))}
                {showSamsara ? (
                  <NoteField
                    label="Samsara events"
                    value={form.samsaraEvents}
                    onChange={(value) => updateForm('samsaraEvents', value)}
                    previous={previousAppraisal?.samsaraEvents}
                    previousWhen={previousWhen}
                  />
                ) : null}
                {showWeekend ? (
                  <NoteField
                    label="Weekend availability"
                    value={form.weekendAvailability}
                    onChange={(value) => updateForm('weekendAvailability', value)}
                    previous={previousAppraisal?.weekendAvailability}
                    previousWhen={previousWhen}
                  />
                ) : null}
                <NoteField
                  label="Summary"
                  value={form.summary}
                  onChange={(value) => updateForm('summary', value)}
                  previous={previousAppraisal?.summary}
                  previousWhen={previousWhen}
                />
                <NoteField
                  label="Objectives for next time"
                  value={form.objectives}
                  onChange={(value) => updateForm('objectives', value)}
                  previous={previousAppraisal?.objectives}
                  previousWhen={previousWhen}
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2.5 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
                >
                  {saving ? 'Saving…' : form.id ? 'Save changes' : 'Record appraisal'}
                </button>
              </form>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white">History</h3>
                {selected.appraisalCount === 0 && selected.lastAppraisalDate ? (
                  <p className="text-sm text-slate-400">
                    The employee record has a last appraisal date of {formatAppraisalDate(selected.lastAppraisalDate)}, with no write-up stored yet.
                  </p>
                ) : null}
                {historyLoading ? (
                  <p className="text-sm text-slate-500">Loading history…</p>
                ) : history.length === 0 ? (
                  <p className="text-sm text-slate-500">No appraisals recorded yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {history.map((appraisal) => (
                      <li key={appraisal.id} className="rounded-xl border border-[#1a2540] bg-[#060e1a] px-4 py-3 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium text-white">
                              {formatAppraisalDate(appraisal.appraisalDate)}
                              {appraisal.rating ? ` · ${appraisalRatingLabel(appraisal.rating)}` : ''}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {appraisal.reviewerName || 'Reviewer not recorded'}
                              {appraisal.nextDueDate ? ` · Next due ${formatAppraisalDate(appraisal.nextDueDate)}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(appraisal)}
                              className="text-xs text-slate-300 hover:text-white"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(appraisal)}
                              disabled={deletingId === appraisal.id}
                              className="text-xs text-red-300 hover:text-red-200 disabled:opacity-40"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                        {appraisal.summary ? (
                          <p className="text-sm text-slate-300 whitespace-pre-wrap">{appraisal.summary}</p>
                        ) : null}
                        {appraisal.objectives ? (
                          <p className="text-sm text-slate-400 whitespace-pre-wrap">
                            <span className="text-slate-500">Objectives: </span>
                            {appraisal.objectives}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="shrink-0 border-t border-[#1a2540] px-5 py-3 flex justify-end bg-[#0b1220]">
              <button
                type="button"
                onClick={closePanel}
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-[#1a2540] hover:bg-[#243352]"
              >
                Close
              </button>
            </div>
          </aside>
        </div>,
        document.body,
      )}
    </div>
  );
}
