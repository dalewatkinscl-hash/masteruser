import { useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { ensureAttendanceAuth } from '../lib/attendanceClient';
import AttendanceClockModal from './AttendanceClockModal';
import { CalendarIcon, ExternalLinkIcon } from './PortalIcons';

const DEFAULT_SHIFT_HOURS = 10.5;

const ACTIVITY_LABELS = {
  cpc_training: 'CPC Training',
  cleaning: 'Cleaning Duties',
  meeting: 'Meeting',
};

function toDate(value) {
  if (!value) return null;
  if (value?.toDate) return value.toDate();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toDateKey(date = new Date()) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysToDateKey(dateKey, days) {
  const [y, mo, d] = String(dateKey).split('-').map(Number);
  const date = new Date(y, mo - 1, d);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

function formatDayHeading(dateKey) {
  const [y, mo, d] = String(dateKey).split('-').map(Number);
  const date = new Date(y, mo - 1, d);
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function formatTime(value) {
  const date = toDate(value);
  if (!date) return '—';
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function formatLunchRange(shift) {
  if (!shift) return 'None';
  const parts = [];
  if (shift.lunchStartAt) {
    parts.push(`${formatTime(shift.lunchStartAt)}–${formatTime(shift.lunchEndAt)}`);
  }
  if (shift.lunch2StartAt) {
    parts.push(`${formatTime(shift.lunch2StartAt)}–${formatTime(shift.lunch2EndAt)}`);
  }
  return parts.length ? parts.join(', ') : 'None';
}

function activityPillClass(type) {
  if (type === 'cpc_training') return 'bg-emerald-600/85 border-emerald-400/70';
  if (type === 'cleaning') return 'bg-sky-600/85 border-sky-400/70';
  return 'bg-violet-600/85 border-violet-400/70';
}

function DayLogTile({ title, dateKey, shift, profileShiftHours }) {
  const activities = Array.isArray(shift?.activities)
    ? shift.activities.filter((a) => a && a.startAt && a.endAt)
    : [];
  const hasShiftTimes = Boolean(shift?.startAt || shift?.endAt);
  const hasContent = Boolean(hasShiftTimes || shift?.lunchStartAt || activities.length > 0);

  const contractedHours = Number(shift?.contractedHours || profileShiftHours || DEFAULT_SHIFT_HOURS);
  let earliestFinishDate = toDate(shift?.earliestFinishAt);
  if (!earliestFinishDate && shift?.startAt && shift?.endAt && Number.isFinite(contractedHours) && contractedHours > 0) {
    const startDate = toDate(shift.startAt);
    const endDate = toDate(shift.endAt);
    if (startDate && endDate) {
      const earliestMs = startDate.getTime() + Math.round(contractedHours * 60) * 60000;
      if (endDate.getTime() > earliestMs) {
        earliestFinishDate = new Date(earliestMs);
      }
    }
  }

  return (
    <div className="rounded-xl border border-cl-border bg-cl-surface p-3.5 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-cl-fg">{title}</p>
        <span className="text-xs text-cl-muted">{formatDayHeading(dateKey)}</span>
      </div>

      {hasContent ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-cl-border bg-cl-elevated px-2.5 py-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-cl-muted">
                Start
              </div>
              <div className="text-xs sm:text-sm font-semibold text-cl-fg mt-0.5 tabular-nums">
                {shift?.startAt ? formatTime(shift.startAt) : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-cl-border bg-cl-elevated px-2.5 py-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-cl-muted">
                Lunch
              </div>
              <div className="text-xs sm:text-sm font-semibold text-cl-fg mt-0.5 tabular-nums">
                {formatLunchRange(shift)}
              </div>
            </div>
            <div className="rounded-lg border border-cl-border bg-cl-elevated px-2.5 py-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-cl-muted">
                Finish
              </div>
              <div className="text-xs sm:text-sm font-semibold text-cl-fg mt-0.5 tabular-nums">
                {shift?.endAt ? formatTime(shift.endAt) : '—'}
              </div>
            </div>
          </div>

          {earliestFinishDate && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1.5 text-xs">
              <span className="text-cl-fg font-medium">
                Earliest legal finish{' '}
                <span className="text-cl-muted font-normal">({contractedHours}h min)</span>
              </span>
              <span className="font-bold text-cl-fg tabular-nums">
                {formatTime(earliestFinishDate)}
              </span>
            </div>
          )}

          {activities.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {activities.map((act, idx) => (
                <span
                  key={`${act.type}-${idx}`}
                  className={`cl-keep-white inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium text-white border ${activityPillClass(
                    act.type,
                  )}`}
                >
                  {act.label || ACTIVITY_LABELS[act.type] || act.type} {formatTime(act.startAt)}–
                  {formatTime(act.endAt)}
                </span>
              ))}
            </div>
          )}

          {shift?.comment ? (
            <p className="text-xs text-cl-muted border-t border-cl-border pt-2">
              <span className="uppercase tracking-wider font-semibold text-cl-muted/80">Note · </span>
              {shift.comment}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-cl-muted py-1">No shift rostered.</p>
      )}
    </div>
  );
}

export default function AttendanceSummaryCard({ user }) {
  const todayKey = toDateKey();
  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  const [shifts, setShifts] = useState([]);
  const [todayClockings, setTodayClockings] = useState([]);
  const [profileShiftHours, setProfileShiftHours] = useState(DEFAULT_SHIFT_HOURS);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    let unsubShifts = null;
    let unsubProfile = null;
    let unsubClockings = null;

    setLoading(true);
    setError('');

    ensureAttendanceAuth()
      .then(({ db }) => {
        if (cancelled) return;
        const shiftQuery = query(collection(db, 'shifts'), where('uid', '==', user.uid));
        unsubShifts = onSnapshot(
          shiftQuery,
          (snap) => {
            setShifts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
            setLoading(false);
          },
          (err) => {
            console.error('Attendance shifts snapshot failed', err);
            setError('Could not load attendance schedule.');
            setLoading(false);
          },
        );

        unsubProfile = onSnapshot(doc(db, 'staff_profiles', user.uid), (snap) => {
          const hours = Number(snap.data()?.shiftHours);
          if (Number.isFinite(hours) && hours > 0) {
            setProfileShiftHours(hours);
          }
        });

        const clockQuery = query(
          collection(db, 'clockings'),
          where('uid', '==', user.uid),
          orderBy('at', 'desc'),
          limit(10),
        );
        unsubClockings = onSnapshot(clockQuery, (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((c) => {
              if (c.date) return c.date === todayKey;
              const d = toDate(c.at);
              return d ? toDateKey(d) === todayKey : false;
            });
          setTodayClockings(list);
        });
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Attendance auth init failed', err);
          setError('Could not connect to attendance schedule.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (unsubShifts) unsubShifts();
      if (unsubProfile) unsubProfile();
      if (unsubClockings) unsubClockings();
    };
  }, [user?.uid, todayKey]);

  const byDate = useMemo(() => {
    const map = {};
    shifts.forEach((s) => {
      if (s.date) map[s.date] = s;
    });
    return map;
  }, [shifts]);

  const lastPunchToday = todayClockings[0] || null;
  const suggestedMode = lastPunchToday?.type === 'in' ? 'out' : 'in';

  return (
    <section className="cl-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <CalendarIcon className="w-5 h-5 text-cl-accent shrink-0" />
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-semibold text-cl-fg">Attendance · Today &amp; Tomorrow</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border border-indigo-500/35 bg-indigo-500/15 text-indigo-300">
              Admin preview
            </span>
          </div>
        </div>
        <a
          href="https://attendance.countrylion.co.uk/log"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:underline shrink-0"
        >
          <span>Open Attendance</span>
          <ExternalLinkIcon className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="cl-keep-white w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.99] px-5 py-3.5 text-base font-bold text-white shadow-md transition-all flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-5 h-5 shrink-0"
            aria-hidden="true"
          >
            <path d="M3 7V5a2 2 0 0 1 2-2h2" />
            <path d="M17 3h2a2 2 0 0 1 2 2v2" />
            <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
            <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
            <path d="M7 12h10" />
          </svg>
          <span>Clock IN/OUT</span>
        </button>
        {lastPunchToday ? (
          <p className="text-xs text-cl-muted text-center">
            Last punch today: Clocked {lastPunchToday.type} at {formatTime(lastPunchToday.at)}
          </p>
        ) : null}
      </div>

      {loading ? (
        <p className="text-sm text-cl-muted">Loading today and tomorrow&apos;s logs…</p>
      ) : error ? (
        <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          {error}
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DayLogTile
            title="Today"
            dateKey={todayKey}
            shift={byDate[todayKey]}
            profileShiftHours={profileShiftHours}
          />
          <DayLogTile
            title="Tomorrow"
            dateKey={tomorrowKey}
            shift={byDate[tomorrowKey]}
            profileShiftHours={profileShiftHours}
          />
        </div>
      )}

      <AttendanceClockModal
        open={scannerOpen}
        user={user}
        defaultMode={suggestedMode}
        onClose={() => setScannerOpen(false)}
      />
    </section>
  );
}
