import { useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { ensureAttendanceAuth, saveAttendanceLateReason } from '../lib/attendanceClient';
import AttendanceClockModal from './AttendanceClockModal';
import { CalendarIcon, ExternalLinkIcon } from './PortalIcons';

const DEFAULT_SHIFT_HOURS = 10.5;
const LATE_AFTER_MS = 60 * 1000;
const EARLY_OUT_TOLERANCE_MS = 5 * 60 * 1000;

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

function lateMinsBetween(actualAt, expectedAt) {
  if (!actualAt || !expectedAt) return 0;
  return Math.max(1, Math.round((actualAt.getTime() - expectedAt.getTime()) / 60000));
}

function earlyMinsBetween(actualAt, expectedAt) {
  if (!actualAt || !expectedAt) return 0;
  return Math.max(1, Math.round((expectedAt.getTime() - actualAt.getTime()) / 60000));
}

function slotBoxClass(status) {
  if (status?.state === 'ok') {
    return 'cl-keep-white rounded-lg border border-emerald-500 bg-emerald-600 text-white px-2.5 py-1.5 shadow-[0_0_12px_rgba(16,185,129,0.4)] transition-all';
  }
  if (status?.state === 'late' || status?.state === 'early') {
    return 'cl-keep-white rounded-lg border border-red-500 bg-red-600 text-white px-2.5 py-1.5 shadow-[0_0_12px_rgba(239,68,68,0.4)] transition-all';
  }
  return 'rounded-lg border border-cl-border bg-cl-elevated px-2.5 py-1.5 transition-all';
}

function slotLabelClass(status) {
  return status?.state === 'ok' || status?.state === 'late' || status?.state === 'early'
    ? 'text-[10px] font-semibold uppercase tracking-wider text-white/85'
    : 'text-[10px] font-semibold uppercase tracking-wider text-cl-muted';
}

function slotValueClass(status) {
  return status?.state === 'ok' || status?.state === 'late' || status?.state === 'early'
    ? 'text-xs sm:text-sm font-semibold text-white mt-0.5 tabular-nums'
    : 'text-xs sm:text-sm font-semibold text-cl-fg mt-0.5 tabular-nums';
}

function formatSinglePunchStatus(res, meta = {}) {
  if (!res) return null;
  if (res.state === 'late' || res.state === 'early') {
    const isEarly = res.state === 'early';
    const mins = isEarly
      ? earlyMinsBetween(res.actualAt, res.expectedAt)
      : lateMinsBetween(res.actualAt, res.expectedAt);
    return {
      state: res.state,
      detail: isEarly
        ? `Early ${formatTime(res.actualAt)}${mins ? ` (-${mins}m)` : ''}`
        : `Late ${formatTime(res.actualAt)}${mins ? ` (+${mins}m)` : ''}`,
      label: meta.label || '',
      eventType: res.eventType || meta.eventType || '',
      expectedEventId: res.expectedEventId || '',
      clockingId: res.clockingId || '',
      expectedAt: res.expectedAt || null,
      actualAt: res.actualAt || null,
      irregularityId: res.irregularityId || '',
      existingComment: res.existingComment || '',
    };
  }
  return {
    state: 'ok',
    detail: `✓ ${formatTime(res.actualAt)}`,
  };
}

function evaluateTodaySlotStatuses({ shift, events, clockings, irregularities = [] }) {
  const sortedEvents = [...(Array.isArray(events) ? events : [])].sort(
    (a, b) => (toDate(a.expectedAt)?.getTime() || 0) - (toDate(b.expectedAt)?.getTime() || 0),
  );
  const sortedClocks = [...(Array.isArray(clockings) ? clockings : [])].sort(
    (a, b) => (toDate(a.at)?.getTime() || 0) - (toDate(b.at)?.getTime() || 0),
  );
  const clockById = new Map();
  sortedClocks.forEach((c) => {
    if (c?.id) clockById.set(c.id, c);
  });

  const irregByEventId = new Map();
  const irregByClockId = new Map();
  (Array.isArray(irregularities) ? irregularities : []).forEach((irr) => {
    if (irr?.expectedEventId) irregByEventId.set(irr.expectedEventId, irr);
    if (irr?.clockingId) irregByClockId.set(irr.clockingId, irr);
  });

  const findIrreg = (expectedEventId, clockingId) =>
    (expectedEventId && irregByEventId.get(expectedEventId)) ||
    (clockingId && irregByClockId.get(clockingId)) ||
    null;

  const evalEvent = (ev) => {
    if (!ev) return null;
    if (!ev.matchedClockingId && !ev.matchedAt && ev.status !== 'ok') return null;
    const actualAt =
      toDate(ev.matchedAt) || toDate(clockById.get(ev.matchedClockingId)?.at) || null;
    const expectedAt = toDate(ev.expectedAt) || null;
    if (!actualAt && ev.status !== 'ok' && ev.status !== 'late') return null;
    const matchedIrreg = findIrreg(ev.id, ev.matchedClockingId);
    const isClockOut = ev.type === 'shift_end' || ev.type === 'lunch_out';
    let state = ev.status === 'late' ? 'late' : 'ok';
    if (isClockOut) {
      state =
        actualAt && expectedAt && actualAt.getTime() + EARLY_OUT_TOLERANCE_MS < expectedAt.getTime()
          ? 'early'
          : 'ok';
    }
    return {
      state,
      actualAt,
      expectedAt,
      eventType: ev.type || '',
      expectedEventId: ev.id || '',
      clockingId: ev.matchedClockingId || '',
      irregularityId: matchedIrreg?.id || '',
      existingComment: String(matchedIrreg?.employeeComment || '').trim(),
    };
  };

  const hasShift2 = Boolean(shift?.shift2StartAt && shift?.shift2EndAt);
  const startEvents = sortedEvents.filter((e) => e.type === 'shift_start');
  const endEvents = sortedEvents.filter((e) => e.type === 'shift_end');
  const lunchOutEvents = sortedEvents.filter((e) => e.type === 'lunch_out');
  const lunchInEvents = sortedEvents.filter((e) => e.type === 'lunch_in');

  const inClocks = sortedClocks.filter((c) => c.type === 'in');
  const outClocks = sortedClocks.filter((c) => c.type === 'out');

  // Start
  let startRes = evalEvent(startEvents[0]);
  if (!startRes && shift?.startAt && inClocks.length > 0) {
    const expectedAt = toDate(shift.startAt);
    const actualAt = toDate(inClocks[0].at);
    if (expectedAt && actualAt) {
      const matchedIrreg = findIrreg(startEvents[0]?.id, inClocks[0].id);
      startRes = {
        state: actualAt.getTime() > expectedAt.getTime() + LATE_AFTER_MS ? 'late' : 'ok',
        actualAt,
        expectedAt,
        eventType: 'shift_start',
        expectedEventId: startEvents[0]?.id || '',
        clockingId: inClocks[0].id || '',
        irregularityId: matchedIrreg?.id || '',
        existingComment: String(matchedIrreg?.employeeComment || '').trim(),
      };
    }
  }
  const start = formatSinglePunchStatus(startRes, { label: 'Start', eventType: 'shift_start' });

  // Lunch
  let lunch = null;
  if (shift?.lunchStartAt) {
    let outRes = evalEvent(lunchOutEvents[0]);
    let inRes = evalEvent(lunchInEvents[0]);

    if (!outRes && !inRes) {
      const lunchStartExpected = toDate(shift.lunchStartAt);
      const lunchEndExpected = toDate(shift.lunchEndAt);
      const TWO_HOURS = 2 * 60 * 60 * 1000;

      if (lunchStartExpected) {
        const matchOut = outClocks.find((c) => {
          const t = toDate(c.at)?.getTime();
          return t && Math.abs(t - lunchStartExpected.getTime()) <= TWO_HOURS;
        });
        if (matchOut) {
          const actualAt = toDate(matchOut.at);
          const matchedIrreg = findIrreg(lunchOutEvents[0]?.id, matchOut.id);
          outRes = {
            state:
              actualAt.getTime() + EARLY_OUT_TOLERANCE_MS < lunchStartExpected.getTime()
                ? 'early'
                : 'ok',
            actualAt,
            expectedAt: lunchStartExpected,
            eventType: 'lunch_out',
            expectedEventId: lunchOutEvents[0]?.id || '',
            clockingId: matchOut.id || '',
            irregularityId: matchedIrreg?.id || '',
            existingComment: String(matchedIrreg?.employeeComment || '').trim(),
          };
        }
      }

      if (lunchEndExpected) {
        const matchIn = inClocks.find((c) => {
          const t = toDate(c.at)?.getTime();
          return t && Math.abs(t - lunchEndExpected.getTime()) <= TWO_HOURS;
        });
        if (matchIn) {
          const actualAt = toDate(matchIn.at);
          const matchedIrreg = findIrreg(lunchInEvents[0]?.id, matchIn.id);
          inRes = {
            state:
              actualAt.getTime() > lunchEndExpected.getTime() + LATE_AFTER_MS ? 'late' : 'ok',
            actualAt,
            expectedAt: lunchEndExpected,
            eventType: 'lunch_in',
            expectedEventId: lunchInEvents[0]?.id || '',
            clockingId: matchIn.id || '',
            irregularityId: matchedIrreg?.id || '',
            existingComment: String(matchedIrreg?.employeeComment || '').trim(),
          };
        }
      }
    }

    const isFlagged = (res) => res?.state === 'late' || res?.state === 'early';
    if (isFlagged(outRes) || isFlagged(inRes)) {
      const flaggedPunch = isFlagged(inRes) ? inRes : outRes;
      const isEarly = flaggedPunch.state === 'early';
      const mins = isEarly
        ? earlyMinsBetween(flaggedPunch.actualAt, flaggedPunch.expectedAt)
        : lateMinsBetween(flaggedPunch.actualAt, flaggedPunch.expectedAt);
      lunch = {
        state: flaggedPunch.state,
        detail: isEarly
          ? `Early ${formatTime(flaggedPunch.actualAt)}${mins ? ` (-${mins}m)` : ''}`
          : `Late ${formatTime(flaggedPunch.actualAt)}${mins ? ` (+${mins}m)` : ''}`,
        label: isFlagged(inRes) ? 'Lunch return' : 'Lunch out',
        eventType: flaggedPunch.eventType || (isFlagged(inRes) ? 'lunch_in' : 'lunch_out'),
        expectedEventId: flaggedPunch.expectedEventId || '',
        clockingId: flaggedPunch.clockingId || '',
        expectedAt: flaggedPunch.expectedAt || null,
        actualAt: flaggedPunch.actualAt || null,
        irregularityId: flaggedPunch.irregularityId || '',
        existingComment: flaggedPunch.existingComment || '',
      };
    } else if (outRes && inRes) {
      lunch = {
        state: 'ok',
        detail: `✓ ${formatTime(outRes.actualAt)}–${formatTime(inRes.actualAt)}`,
      };
    } else if (outRes) {
      lunch = {
        state: 'ok',
        detail: `✓ Out ${formatTime(outRes.actualAt)}`,
      };
    } else if (inRes) {
      lunch = {
        state: 'ok',
        detail: `✓ In ${formatTime(inRes.actualAt)}`,
      };
    }
  }

  // Finish (single-block shift)
  let finishRes = !hasShift2 ? evalEvent(endEvents[endEvents.length - 1]) : null;
  if (!hasShift2 && !finishRes && shift?.endAt && outClocks.length > 0) {
    const expectedAt = toDate(shift.endAt);
    const FOUR_HOURS = 4 * 60 * 60 * 1000;
    if (expectedAt) {
      const matchOut = [...outClocks].reverse().find((c) => {
        const t = toDate(c.at)?.getTime();
        return t && t >= expectedAt.getTime() - FOUR_HOURS;
      });
      if (matchOut) {
        const actualAt = toDate(matchOut.at);
        const lastEndEv = endEvents[endEvents.length - 1];
        const matchedIrreg = findIrreg(lastEndEv?.id, matchOut.id);
        finishRes = {
          state:
            actualAt.getTime() + EARLY_OUT_TOLERANCE_MS < expectedAt.getTime() ? 'early' : 'ok',
          actualAt,
          expectedAt,
          eventType: 'shift_end',
          expectedEventId: lastEndEv?.id || '',
          clockingId: matchOut.id || '',
          irregularityId: matchedIrreg?.id || '',
          existingComment: String(matchedIrreg?.employeeComment || '').trim(),
        };
      }
    }
  }
  const finish = formatSinglePunchStatus(finishRes, { label: 'Finish', eventType: 'shift_end' });

  // Split shifts (AM / PM)
  const combinePair = (sRes, eRes, label) => {
    if (!sRes && !eRes) return null;
    const isFlagged = (res) => res?.state === 'late' || res?.state === 'early';
    if (isFlagged(sRes) || isFlagged(eRes)) {
      const flaggedPunch = isFlagged(sRes) ? sRes : eRes;
      const isEarly = flaggedPunch.state === 'early';
      const mins = isEarly
        ? earlyMinsBetween(flaggedPunch.actualAt, flaggedPunch.expectedAt)
        : lateMinsBetween(flaggedPunch.actualAt, flaggedPunch.expectedAt);
      return {
        state: flaggedPunch.state,
        detail: isEarly
          ? `Early ${formatTime(flaggedPunch.actualAt)}${mins ? ` (-${mins}m)` : ''}`
          : `Late ${formatTime(flaggedPunch.actualAt)}${mins ? ` (+${mins}m)` : ''}`,
        label,
        eventType: flaggedPunch.eventType || (isFlagged(sRes) ? 'shift_start' : 'shift_end'),
        expectedEventId: flaggedPunch.expectedEventId || '',
        clockingId: flaggedPunch.clockingId || '',
        expectedAt: flaggedPunch.expectedAt || null,
        actualAt: flaggedPunch.actualAt || null,
        irregularityId: flaggedPunch.irregularityId || '',
        existingComment: flaggedPunch.existingComment || '',
      };
    }
    if (sRes && eRes) {
      return { state: 'ok', detail: `✓ ${formatTime(sRes.actualAt)}–${formatTime(eRes.actualAt)}` };
    }
    if (sRes) return { state: 'ok', detail: `✓ In ${formatTime(sRes.actualAt)}` };
    return { state: 'ok', detail: `✓ Out ${formatTime(eRes.actualAt)}` };
  };

  const am = hasShift2
    ? combinePair(evalEvent(startEvents[0]), evalEvent(endEvents[0]), 'AM Shift')
    : null;
  const pm = hasShift2
    ? combinePair(evalEvent(startEvents[1]), evalEvent(endEvents[1]), 'PM Shift')
    : null;

  return { start, lunch, finish, am, pm };
}

function SlotTile({ status, label, value, onSelectLateSlot }) {
  const isFlagged = status?.state === 'late' || status?.state === 'early';
  const content = (
    <>
      <div className={slotLabelClass(status)}>{label}</div>
      <div className={slotValueClass(status)}>{value}</div>
      {status?.detail ? (
        <div className="text-[10px] font-medium text-white/90 mt-0.5 tabular-nums truncate">
          {status.detail}
        </div>
      ) : null}
      {isFlagged ? (
        <div className="text-[9px] font-medium text-white/85 mt-0.5 truncate underline decoration-white/50">
          {status.existingComment ? 'Reason saved ✓ · tap to edit' : 'Tap to add reason'}
        </div>
      ) : null}
    </>
  );

  if (isFlagged && onSelectLateSlot) {
    return (
      <button
        type="button"
        onClick={() => onSelectLateSlot(status)}
        title={
          status.existingComment
            ? `Saved reason: ${status.existingComment}\nClick to edit`
            : status.state === 'early'
              ? 'Click to add a reason for clocking out early'
              : 'Click to add a reason for being late'
        }
        className={`${slotBoxClass(status)} cursor-pointer hover:bg-red-500 text-left w-full focus:outline-none focus:ring-2 focus:ring-red-300`}
      >
        {content}
      </button>
    );
  }

  return <div className={slotBoxClass(status)}>{content}</div>;
}

function DayLogTile({ title, dateKey, shift, profileShiftHours, slotStatuses = null, onSelectLateSlot = null }) {
  const activities = Array.isArray(shift?.activities)
    ? shift.activities.filter((a) => a && a.startAt && a.endAt)
    : [];
  const hasShift2 = Boolean(shift?.shift2StartAt && shift?.shift2EndAt);
  const hasShiftTimes = Boolean(shift?.startAt || shift?.endAt || hasShift2);
  const hasContent = Boolean(hasShiftTimes || shift?.lunchStartAt || activities.length > 0);

  const contractedHours = Number(shift?.contractedHours || profileShiftHours || DEFAULT_SHIFT_HOURS);
  let earliestFinishDate = hasShift2 ? null : toDate(shift?.earliestFinishAt);
  if (!hasShift2 && !earliestFinishDate && shift?.startAt && shift?.endAt && Number.isFinite(contractedHours) && contractedHours > 0) {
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
          {hasShift2 ? (
            <div className="grid grid-cols-2 gap-2">
              <SlotTile
                status={slotStatuses?.am}
                label="AM Shift"
                value={shift?.startAt ? `${formatTime(shift.startAt)}–${formatTime(shift.endAt)}` : '—'}
                onSelectLateSlot={onSelectLateSlot}
              />
              <SlotTile
                status={slotStatuses?.pm}
                label="PM Shift"
                value={`${formatTime(shift.shift2StartAt)}–${formatTime(shift.shift2EndAt)}`}
                onSelectLateSlot={onSelectLateSlot}
              />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <SlotTile
                status={slotStatuses?.start}
                label="Start"
                value={shift?.startAt ? formatTime(shift.startAt) : '—'}
                onSelectLateSlot={onSelectLateSlot}
              />
              <SlotTile
                status={slotStatuses?.lunch}
                label="Lunch"
                value={formatLunchRange(shift)}
                onSelectLateSlot={onSelectLateSlot}
              />
              <SlotTile
                status={slotStatuses?.finish}
                label="Finish"
                value={shift?.endAt ? formatTime(shift.endAt) : '—'}
                onSelectLateSlot={onSelectLateSlot}
              />
            </div>
          )}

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
  const [todayEvents, setTodayEvents] = useState([]);
  const [irregularities, setIrregularities] = useState([]);
  const [profileShiftHours, setProfileShiftHours] = useState(DEFAULT_SHIFT_HOURS);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lateModalSlot, setLateModalSlot] = useState(null);
  const [lateReasonText, setLateReasonText] = useState('');
  const [lateSaving, setLateSaving] = useState(false);
  const [lateError, setLateError] = useState('');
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
    let unsubEvents = null;
    let unsubIrregularities = null;

    setLoading(true);
    setError('');

    ensureAttendanceAuth()
      .then(({ db }) => {
        if (cancelled) return;
        const shiftQuery = query(collection(db, 'shifts'), where('uid', '==', user.uid));
        unsubShifts = onSnapshot(
          shiftQuery,
          (snap) => {
            setShifts(
              snap.docs
                .map((d) => ({ id: d.id, ...d.data() }))
                .filter((s) => s.confirmed !== false),
            );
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

        const eventsQuery = query(
          collection(db, 'expected_events'),
          where('uid', '==', user.uid),
          where('date', '==', todayKey),
        );
        unsubEvents = onSnapshot(eventsQuery, (snap) => {
          setTodayEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        });

        const irregQuery = query(
          collection(db, 'irregularities'),
          where('uid', '==', user.uid),
        );
        unsubIrregularities = onSnapshot(irregQuery, (snap) => {
          setIrregularities(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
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
      if (unsubEvents) unsubEvents();
      if (unsubIrregularities) unsubIrregularities();
    };
  }, [user?.uid, todayKey]);

  const byDate = useMemo(() => {
    const map = {};
    shifts.forEach((s) => {
      if (s.date) map[s.date] = s;
    });
    return map;
  }, [shifts]);

  const todaySlotStatuses = useMemo(
    () =>
      evaluateTodaySlotStatuses({
        shift: byDate[todayKey],
        events: todayEvents,
        clockings: todayClockings,
        irregularities,
      }),
    [byDate, todayKey, todayEvents, todayClockings, irregularities],
  );

  const openLateModal = (slot) => {
    setLateError('');
    setLateReasonText(slot?.existingComment || '');
    setLateModalSlot(slot);
  };

  const closeLateModal = () => {
    if (lateSaving) return;
    setLateModalSlot(null);
    setLateReasonText('');
    setLateError('');
  };

  const handleSaveLateReason = async (e) => {
    e.preventDefault();
    if (!lateModalSlot || lateSaving) return;
    const trimmed = lateReasonText.trim();
    if (!trimmed) {
      setLateError('Please enter a reason for being late.');
      return;
    }
    setLateSaving(true);
    setLateError('');
    try {
      await saveAttendanceLateReason({
        irregularityId: lateModalSlot.irregularityId || '',
        expectedEventId: lateModalSlot.expectedEventId || '',
        reason: trimmed,
        fallbackMeta: {
          uid: user?.uid || '',
          displayName: user?.fullName || user?.email || user?.uid || '',
          expectedAt: lateModalSlot.expectedAt || null,
          actualAt: lateModalSlot.actualAt || null,
          eventType: lateModalSlot.eventType || '',
          clockingId: lateModalSlot.clockingId || '',
        },
      });
      setLateModalSlot(null);
      setLateReasonText('');
    } catch (err) {
      setLateError(err?.message || 'Could not save reason. Please try again.');
    } finally {
      setLateSaving(false);
    }
  };

  const lastPunchToday = todayClockings[0] || null;
  const suggestedMode = lastPunchToday?.type === 'in' ? 'out' : 'in';

  return (
    <section className="cl-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <CalendarIcon className="w-5 h-5 text-cl-accent shrink-0" />
          <h2 className="text-base font-semibold text-cl-fg">Attendance · Today &amp; Tomorrow</h2>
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
            slotStatuses={todaySlotStatuses}
            onSelectLateSlot={openLateModal}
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

      {lateModalSlot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="late-reason-title"
          onClick={closeLateModal}
        >
          <div
            className="cl-card w-full max-w-md p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 id="late-reason-title" className="text-base font-semibold text-cl-fg">
                Late {lateModalSlot.label || 'clock'}
              </h3>
              <p className="text-xs text-cl-muted tabular-nums">
                Expected {lateModalSlot.expectedAt ? formatTime(lateModalSlot.expectedAt) : '—'}
                {' · '}
                Clocked {lateModalSlot.actualAt ? formatTime(lateModalSlot.actualAt) : '—'}
              </p>
            </div>

            <form onSubmit={handleSaveLateReason} className="space-y-3">
              <div>
                <label
                  htmlFor="late-reason-input"
                  className="block text-xs font-medium text-cl-muted mb-1.5"
                >
                  Reason for being late
                </label>
                <textarea
                  id="late-reason-input"
                  rows={3}
                  autoFocus
                  value={lateReasonText}
                  onChange={(e) => setLateReasonText(e.target.value)}
                  placeholder="Explain why you were late…"
                  className="cl-input w-full resize-none"
                />
              </div>

              {lateError ? (
                <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                  {lateError}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeLateModal}
                  disabled={lateSaving}
                  className="px-3.5 py-2 rounded-lg border border-cl-border text-sm font-medium text-cl-muted hover:text-cl-fg hover:bg-white/[0.05] disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={lateSaving}
                  className="cl-keep-white px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {lateSaving ? 'Saving…' : 'Save reason'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
