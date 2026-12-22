/**
 * Read lateness and sickness from the Attendance portal (attendance-cl)
 * so a new appraisal can prefill its Late & Sick note.
 */

const ATTENDANCE_PROJECT_ID = process.env.ATTENDANCE_PROJECT_ID || 'attendance-cl';
const ATTENDANCE_APP_NAME = 'attendance-portal';
const APPRAISAL_LOOKBACK_MONTHS = 3;
const SICK_PATTERN = /\b(sick|sickness|illness|ill health|unwell)\b/i;

const EVENT_LABELS = {
  shift_start: 'Shift start',
  shift_end: 'Shift end',
  lunch_out: 'Lunch out',
  lunch_in: 'Lunch in',
};

const STATUS_LABELS = {
  open: 'open',
  investigating: 'under investigation',
  recorded: 'entered into record',
};

function text(value) {
  return String(value == null ? '' : value).trim();
}

function isoDate(value) {
  const match = text(value).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function londonDate(value) {
  if (!value) return '';
  let date = null;
  if (typeof value.toDate === 'function') date = value.toDate();
  else if (typeof value === 'object' && value._seconds != null) date = new Date(value._seconds * 1000);
  else if (value instanceof Date) date = value;
  else if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  else date = new Date(value);
  if (!date || Number.isNaN(date.getTime())) return isoDate(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const read = (type) => parts.find((part) => part.type === type)?.value || '';
  return `${read('year')}-${read('month')}-${read('day')}`;
}

function londonTime(value) {
  let date = null;
  if (!value) return '';
  if (typeof value.toDate === 'function') date = value.toDate();
  else if (typeof value === 'object' && value._seconds != null) date = new Date(value._seconds * 1000);
  else date = new Date(value);
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function displayDate(value) {
  const iso = isoDate(value);
  if (!iso) return '';
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

function addDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function addMonths(iso, months) {
  const match = isoDate(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1 + months;
  const day = Number(match[3]);
  const targetYear = year + Math.floor(monthIndex / 12);
  const normalizedMonth = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

function inRange(date, from, to) {
  return Boolean(date) && date >= from && date <= to;
}

function minutesBetween(expected, actual) {
  const toDate = (value) => {
    if (!value) return null;
    if (typeof value.toDate === 'function') return value.toDate();
    if (typeof value === 'object' && value._seconds != null) return new Date(value._seconds * 1000);
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const start = toDate(expected);
  const end = toDate(actual);
  if (!start || !end) return null;
  return Math.round((end.getTime() - start.getTime()) / 60000);
}

function attendancePeriod({ appraisalDate, previousAppraisalDate }) {
  const to = isoDate(appraisalDate);
  const previous = isoDate(previousAppraisalDate);
  if (previous && previous < to) {
    return { from: addDays(previous, 1), to, sincePreviousAppraisal: true, previousAppraisalDate: previous };
  }
  return {
    from: addDays(addMonths(to, -APPRAISAL_LOOKBACK_MONTHS), 1),
    to,
    sincePreviousAppraisal: false,
    previousAppraisalDate: '',
  };
}

function getAttendanceDb(admin) {
  const existing = admin.apps.find((app) => app && app.name === ATTENDANCE_APP_NAME);
  const app = existing || admin.initializeApp({ projectId: ATTENDANCE_PROJECT_ID }, ATTENDANCE_APP_NAME);
  return app.firestore();
}

function describeLate(item) {
  const date = londonDate(item.expectedAt || item.actualAt || item.escalatedAt || item.createdAt);
  const event = EVENT_LABELS[text(item.eventType)] || text(item.eventType).replace(/_/g, ' ');
  const minutes = minutesBetween(item.expectedAt, item.actualAt);
  const expected = londonTime(item.expectedAt);
  const actual = londonTime(item.actualAt);
  const details = [];
  if (event) details.push(event);
  if (expected && actual) details.push(`expected ${expected}, clocked ${actual}`);
  if (minutes != null && minutes > 0) details.push(`${minutes} min late`);
  const reason = text(item.employeeComment);
  if (reason) details.push(`reason: ${reason}`);
  const note = text(item.managerNote);
  if (note) details.push(`manager note: ${note}`);
  const status = STATUS_LABELS[text(item.status).toLowerCase()];
  if (status && text(item.status).toLowerCase() !== 'recorded') details.push(status);
  return {
    date,
    line: `${displayDate(date)}${details.length ? ` · ${details.join(' · ')}` : ''}`,
  };
}

function isSickHoliday(item) {
  const label = [item.reason, item.type, item.label, item.holidayType, item.absenceType, item.category]
    .map(text)
    .filter(Boolean)
    .join(' ');
  return SICK_PATTERN.test(label);
}

function holidayDates(item) {
  const start = isoDate(item.startDate || item.date);
  const end = isoDate(item.endDate || item.date || item.startDate) || start;
  if (!start) return [];
  const dates = [];
  let cursor = start;
  for (let i = 0; cursor && cursor <= end && i < 370; i += 1) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

function groupSickDays(days) {
  const sorted = [...new Set(days)].sort();
  const ranges = [];
  sorted.forEach((date) => {
    const current = ranges[ranges.length - 1];
    if (current && addDays(current.end, 1) === date) {
      current.end = date;
      current.days += 1;
      return;
    }
    ranges.push({ start: date, end: date, days: 1 });
  });
  return ranges;
}

function buildLateSickText({ period, lateItems, sickDays }) {
  const periodLabel = period.sincePreviousAppraisal
    ? `since the last appraisal on ${displayDate(period.previousAppraisalDate)}, ${displayDate(period.from)} to ${displayDate(period.to)}`
    : `${displayDate(period.from)} to ${displayDate(period.to)}`;
  const lines = [`Attendance portal, ${periodLabel}.`, ''];

  if (lateItems.length) {
    lines.push(`Late (${lateItems.length}):`);
    lateItems.forEach((item) => lines.push(`- ${item.line}`));
  } else {
    lines.push('Late: None recorded.');
  }

  lines.push('');
  const ranges = groupSickDays(sickDays);
  if (ranges.length) {
    const totalDays = ranges.reduce((sum, range) => sum + range.days, 0);
    lines.push(`Sick (${totalDays} day${totalDays === 1 ? '' : 's'}, ${ranges.length} occasion${ranges.length === 1 ? '' : 's'}):`);
    ranges.forEach((range) => {
      const when = range.start === range.end
        ? displayDate(range.start)
        : `${displayDate(range.start)} to ${displayDate(range.end)}`;
      lines.push(`- ${when}${range.days > 1 ? ` · ${range.days} days` : ''}`);
    });
  } else {
    lines.push('Sick: None recorded.');
  }
  return lines.join('\n').slice(0, 4000);
}

async function loadAttendanceLateSick({
  admin,
  employeeUid,
  appraisalDate,
  previousAppraisalDate = '',
}) {
  const period = attendancePeriod({ appraisalDate, previousAppraisalDate });
  if (!employeeUid || !period.from || !period.to) {
    return { available: false, text: '', error: 'Attendance period could not be worked out.' };
  }

  try {
    const attendanceDb = getAttendanceDb(admin);
    const [irregularitiesSnap, holidaysSnap] = await Promise.all([
      attendanceDb.collection('irregularities').where('uid', '==', employeeUid).get(),
      attendanceDb.collection('roster_holidays').where('uid', '==', employeeUid).get(),
    ]);

    const lateItems = irregularitiesSnap.docs
      .map((doc) => doc.data() || {})
      .filter((item) => text(item.kind).toLowerCase() === 'late')
      .filter((item) => text(item.status).toLowerCase() !== 'dismissed')
      .map(describeLate)
      .filter((item) => inRange(item.date, period.from, period.to))
      .sort((left, right) => left.date.localeCompare(right.date));

    const sickDays = [];
    holidaysSnap.docs.forEach((doc) => {
      const item = doc.data() || {};
      if (!isSickHoliday(item)) return;
      holidayDates(item).forEach((date) => {
        if (inRange(date, period.from, period.to)) sickDays.push(date);
      });
    });

    return {
      available: true,
      from: period.from,
      to: period.to,
      lateCount: lateItems.length,
      sickDays: new Set(sickDays).size,
      text: buildLateSickText({ period, lateItems, sickDays }),
    };
  } catch (error) {
    console.error('loadAttendanceLateSick failed', error);
    return {
      available: false,
      from: period.from,
      to: period.to,
      text: '',
      error: 'Could not read lateness and sickness from the Attendance portal.',
    };
  }
}

module.exports = {
  attendancePeriod,
  buildLateSickText,
  loadAttendanceLateSick,
};
