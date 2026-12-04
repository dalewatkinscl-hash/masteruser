/**
 * Employee Probation System API, letter generation (HTML + DOCX), calendar invites,
 * email delivery, SharePoint upload, and daily reminder helpers.
 *
 * Mounted as a single consolidated Cloud Function (`exports.probationApi`) under `/api/probation/**`
 * to avoid spawning multiple Cloud Run services.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  Header,
  Footer,
  AlignmentType,
  BorderStyle,
} = require('docx');
const { wrapWithLetterhead } = require('./letterTemplate');
const { buildIcsEvent, buildWebCalendarLinks } = require('./calendarIcs');
const { getLondonIsoDate, isEmployeeManagedBy } = require('./lineManager');

const COLLECTION = 'probation_records';
const NOTIFICATIONS_COLLECTION = 'hrMilestoneNotifications';
const EMPLOYEE_PORTAL_URL = 'https://employee.countrylion.co.uk';
const DEFAULT_PROBATION_MONTHS = 6;
const DEFAULT_MID_PROBATION_MONTHS = 3;
const REVIEW_LEAD_DAYS = 14; // Review meeting due 2 weeks before probation ends

function computeDefaultMidProbationDueDate(startDate, probationMonths) {
  if (!startDate) return '';
  const months = Number(probationMonths) > 0 ? Number(probationMonths) : DEFAULT_PROBATION_MONTHS;
  if (months >= 4) return addMonthsIso(startDate, DEFAULT_MID_PROBATION_MONTHS);
  return addMonthsIso(startDate, Math.max(1, Math.floor(months / 2)));
}
const DOCX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DOCUMENT_FONT = 'Century Gothic';

function toTrimmedString(value) {
  return String(value || '').trim();
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function serializeTimestamp(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  if (typeof value._seconds === 'number') return new Date(value._seconds * 1000).toISOString();
  if (typeof value === 'string') return value;
  return null;
}

function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '').trim());
}

function parseIsoDateUtc(iso) {
  const clean = String(iso || '').trim().slice(0, 10);
  if (!isIsoDate(clean)) return null;
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

function formatIsoDateUtc(dt) {
  if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return '';
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addMonthsIso(isoDate, months) {
  const dt = parseIsoDateUtc(isoDate);
  if (!dt) return '';
  const targetYear = dt.getUTCFullYear();
  const targetMonthIndex = dt.getUTCMonth() + Number(months || 0);
  const origDay = dt.getUTCDate();
  const firstOfTarget = new Date(Date.UTC(targetYear, targetMonthIndex, 1));
  const lastDayOfTarget = new Date(
    Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(origDay, lastDayOfTarget);
  return formatIsoDateUtc(
    new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth(), clampedDay)),
  );
}

function addDaysIso(isoDate, days) {
  const dt = parseIsoDateUtc(isoDate);
  if (!dt) return '';
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
  return formatIsoDateUtc(dt);
}

function daysBetweenIso(fromIso, toIso) {
  const from = parseIsoDateUtc(fromIso);
  const to = parseIsoDateUtc(toIso);
  if (!from || !to) return null;
  return Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
}

function formatUkDate(iso) {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return String(iso || '—');
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function actorName(profile) {
  return toTrimmedString(profile?.fullName) || toTrimmedString(profile?.email) || 'Unknown';
}

function employeeContactEmail(userDoc) {
  const emp = userDoc?.employeeProfile || {};
  const candidates = [
    userDoc?.businessCommsEmail,
    userDoc?.contactEmail,
    emp.personalEmail,
    userDoc?.email,
  ];
  for (const c of candidates) {
    const clean = toTrimmedString(c).toLowerCase();
    if (clean && clean.includes('@') && !clean.endsWith('@noemail.countrylion.local')) {
      return clean;
    }
  }
  return '';
}

function sanitizeFileSegment(value) {
  return String(value || '')
    .replace(/[^a-zA-Z0-9 _-]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/**
 * Derive an employee's effective probation view from `users/{uid}` + optional `probation_records/{uid}`.
 */
function deriveProbationItem(uid, userData, storedRecord, todayIso) {
  const emp = userData?.employeeProfile || {};
  const isActive = userData?.isActive !== false;
  const profileStartDate = isIsoDate(emp.startDate)
    ? emp.startDate
    : isIsoDate(emp.hireDate)
      ? emp.hireDate
      : '';

  const startDate = isIsoDate(storedRecord?.startDate)
    ? storedRecord.startDate
    : profileStartDate;

  const probationMonths = Number(storedRecord?.probationMonths) > 0
    ? Number(storedRecord.probationMonths)
    : DEFAULT_PROBATION_MONTHS;

  const initialEndDate = startDate ? addMonthsIso(startDate, probationMonths) : '';
  const probationEndDate = isIsoDate(storedRecord?.probationEndDate)
    ? storedRecord.probationEndDate
    : initialEndDate;

  const reviewDueDate = isIsoDate(storedRecord?.reviewDueDate)
    ? storedRecord.reviewDueDate
    : (probationEndDate ? addDaysIso(probationEndDate, -REVIEW_LEAD_DAYS) : '');

  const midProbationDueDate = isIsoDate(storedRecord?.midProbationDueDate)
    ? storedRecord.midProbationDueDate
    : computeDefaultMidProbationDueDate(startDate, probationMonths);

  const hasStored = Boolean(storedRecord);
  const autoEligible = Boolean(isActive && startDate && initialEndDate && initialEndDate >= todayIso);

  if (!hasStored && !autoEligible) {
    return null;
  }

  let status = toTrimmedString(storedRecord?.status) || 'active';
  const validStatuses = new Set(['active', 'meeting_scheduled', 'extended', 'passed', 'failed', 'exempt']);
  if (!validStatuses.has(status)) status = 'active';

  const meeting = storedRecord?.meeting && typeof storedRecord.meeting === 'object'
    ? {
        date: isIsoDate(storedRecord.meeting.date) ? storedRecord.meeting.date : '',
        time: toTrimmedString(storedRecord.meeting.time),
        location: toTrimmedString(storedRecord.meeting.location),
        reviewerUid: toTrimmedString(storedRecord.meeting.reviewerUid),
        reviewerName: toTrimmedString(storedRecord.meeting.reviewerName),
        notes: toTrimmedString(storedRecord.meeting.notes),
        inviteSentAt: serializeTimestamp(storedRecord.meeting.inviteSentAt),
        scheduledAt: serializeTimestamp(storedRecord.meeting.scheduledAt),
        scheduledByUid: toTrimmedString(storedRecord.meeting.scheduledByUid),
        scheduledByName: toTrimmedString(storedRecord.meeting.scheduledByName),
      }
    : null;

  const rawMid = storedRecord?.midProbation && typeof storedRecord.midProbation === 'object'
    ? storedRecord.midProbation
    : null;
  const midCompletedDate = isIsoDate(rawMid?.completedDate) ? rawMid.completedDate : '';
  const midCompletedAt = serializeTimestamp(rawMid?.completedAt);
  const midDate = isIsoDate(rawMid?.date) ? rawMid.date : '';
  const midStatus = (midCompletedAt || midCompletedDate)
    ? 'completed'
    : midDate
      ? 'scheduled'
      : 'pending';
  const midProbation = {
    status: midStatus,
    date: midDate,
    time: toTrimmedString(rawMid?.time),
    location: toTrimmedString(rawMid?.location),
    reviewerUid: toTrimmedString(rawMid?.reviewerUid),
    reviewerName: toTrimmedString(rawMid?.reviewerName),
    notes: toTrimmedString(rawMid?.notes),
    inviteSentAt: serializeTimestamp(rawMid?.inviteSentAt),
    scheduledAt: serializeTimestamp(rawMid?.scheduledAt),
    scheduledByUid: toTrimmedString(rawMid?.scheduledByUid),
    scheduledByName: toTrimmedString(rawMid?.scheduledByName),
    completedAt: midCompletedAt,
    completedDate: midCompletedDate,
    completedByUid: toTrimmedString(rawMid?.completedByUid),
    completedByName: toTrimmedString(rawMid?.completedByName),
    outcome: toTrimmedString(rawMid?.outcome),
    summaryNotes: toTrimmedString(rawMid?.summaryNotes),
    supportActions: toTrimmedString(rawMid?.supportActions),
  };

  const hasScheduledMeeting = Boolean(meeting?.date);
  if (status === 'active' && hasScheduledMeeting) {
    status = 'meeting_scheduled';
  }

  const isClosed = status === 'passed' || status === 'failed' || status === 'exempt';
  const daysUntilEnd = probationEndDate ? daysBetweenIso(todayIso, probationEndDate) : null;
  const daysUntilReviewDue = reviewDueDate ? daysBetweenIso(todayIso, reviewDueDate) : null;
  const daysUntilMidProbationDue = midProbationDueDate
    ? daysBetweenIso(todayIso, midProbationDueDate)
    : null;
  const totalSpanDays = startDate && probationEndDate ? Math.max(1, daysBetweenIso(startDate, probationEndDate) || 180) : 180;
  const elapsedDays = startDate ? (daysBetweenIso(startDate, todayIso) ?? 0) : 0;
  const progressPercent = isClosed
    ? 100
    : Math.max(0, Math.min(100, Math.round((elapsedDays / totalSpanDays) * 100)));

  let midProbationUrgency = 'upcoming';
  if (isClosed || midProbation.status === 'completed') {
    midProbationUrgency = 'completed';
  } else if (midProbation.status === 'scheduled' && midProbation.date < todayIso) {
    midProbationUrgency = 'overdue';
  } else if (midProbation.status === 'scheduled') {
    midProbationUrgency = 'scheduled';
  } else if (daysUntilMidProbationDue !== null && daysUntilMidProbationDue < 0) {
    midProbationUrgency = 'overdue';
  } else if (daysUntilMidProbationDue !== null && daysUntilMidProbationDue <= 14) {
    midProbationUrgency = 'due_soon';
  }

  let urgency = 'completed';
  if (!isClosed) {
    if (daysUntilEnd !== null && daysUntilEnd < 0) {
      urgency = 'overdue';
    } else if (hasScheduledMeeting && meeting.date < todayIso) {
      urgency = 'review_overdue';
    } else if (!hasScheduledMeeting && daysUntilReviewDue !== null && daysUntilReviewDue < 0) {
      urgency = 'review_overdue';
    } else if (midProbationUrgency === 'overdue') {
      urgency = 'mid_overdue';
    } else if (!hasScheduledMeeting && daysUntilReviewDue !== null && daysUntilReviewDue <= 14) {
      urgency = 'review_due_soon';
    } else if (midProbationUrgency === 'due_soon') {
      urgency = 'mid_due_soon';
    } else if (hasScheduledMeeting) {
      urgency = 'scheduled';
    } else if (midProbationUrgency === 'scheduled') {
      urgency = 'mid_scheduled';
    } else {
      urgency = 'on_track';
    }
  }

  const fullName = toTrimmedString(userData?.fullName)
    || toTrimmedString(storedRecord?.employeeNameSnapshot)
    || toTrimmedString(userData?.email)
    || 'Unknown employee';

  const department = toTrimmedString(emp.department) || toTrimmedString(storedRecord?.departmentSnapshot);
  const jobRole = toTrimmedString(emp.jobRole || emp.jobTitle) || toTrimmedString(storedRecord?.jobRoleSnapshot);
  const lineManagerId = toTrimmedString(emp.lineManagerId || emp.managerUid || userData?.managerUid);
  const lineManagerName = toTrimmedString(emp.lineManagerName || emp.managerName || emp.manager || userData?.managerName);
  const contactEmail = employeeContactEmail(userData);

  const calDate = meeting?.date || reviewDueDate || '';
  const calTime = meeting?.time || '10:00';
  const calendarLinks = calDate
    ? buildWebCalendarLinks({
        summary: `Probation Review Meeting — ${fullName}`,
        description: `6-Month Probation Review Meeting for ${fullName}${jobRole ? ` (${jobRole})` : ''}.\nProbation End Date: ${formatUkDate(probationEndDate)}.\nPortal: ${EMPLOYEE_PORTAL_URL}/dashboard/hr/probation`,
        location: meeting?.location || 'Country Lion Depot Office',
        startDate: calDate,
        startTime: calTime,
        durationMinutes: 45,
      })
    : null;

  const midCalDate = midProbation.date || midProbationDueDate || '';
  const midCalTime = midProbation.time || '10:00';
  const midProbationCalendarLinks = midCalDate
    ? buildWebCalendarLinks({
        summary: `Mid-Probation Check-In (3 Months) — ${fullName}`,
        description: `3-Month Mid-Probation Check-In for ${fullName}${jobRole ? ` (${jobRole})` : ''}.\nTarget Mid-Probation Date: ${formatUkDate(midProbationDueDate)}.\nProbation End Date: ${formatUkDate(probationEndDate)}.\nPortal: ${EMPLOYEE_PORTAL_URL}/dashboard/hr/probation`,
        location: midProbation.location || 'Country Lion Depot Office',
        startDate: midCalDate,
        startTime: midCalTime,
        durationMinutes: 30,
      })
    : null;

  const outcome = storedRecord?.outcome && typeof storedRecord.outcome === 'object'
    ? {
        decision: toTrimmedString(storedRecord.outcome.decision),
        decidedAt: serializeTimestamp(storedRecord.outcome.decidedAt),
        decidedDate: toTrimmedString(storedRecord.outcome.decidedDate),
        decidedByUid: toTrimmedString(storedRecord.outcome.decidedByUid),
        decidedByName: toTrimmedString(storedRecord.outcome.decidedByName),
        decidedByRole: toTrimmedString(storedRecord.outcome.decidedByRole),
        summaryNotes: toTrimmedString(storedRecord.outcome.summaryNotes),
        reasonForOutcome: toTrimmedString(storedRecord.outcome.reasonForOutcome),
        improvementTargets: toTrimmedString(storedRecord.outcome.improvementTargets),
        extensionMonths: Number(storedRecord.outcome.extensionMonths) || 0,
        previousEndDate: toTrimmedString(storedRecord.outcome.previousEndDate),
        newEndDate: toTrimmedString(storedRecord.outcome.newEndDate),
        lastDayOfEmployment: toTrimmedString(storedRecord.outcome.lastDayOfEmployment),
        noticePeriodText: toTrimmedString(storedRecord.outcome.noticePeriodText),
      }
    : null;

  const documents = Array.isArray(storedRecord?.documents)
    ? storedRecord.documents.map((doc) => ({
        id: toTrimmedString(doc.id),
        type: toTrimmedString(doc.type),
        title: toTrimmedString(doc.title),
        fileNameBase: toTrimmedString(doc.fileNameBase),
        createdAt: serializeTimestamp(doc.createdAt) || toTrimmedString(doc.createdAt),
        createdByName: toTrimmedString(doc.createdByName),
        visibleToEmployee: doc.visibleToEmployee !== false,
        emailedToEmployeeAt: serializeTimestamp(doc.emailedToEmployeeAt) || toTrimmedString(doc.emailedToEmployeeAt) || null,
        emailedToAddress: toTrimmedString(doc.emailedToAddress) || null,
        sharePointWebUrl: toTrimmedString(doc.sharePointWebUrl) || null,
        sharePointFolderPath: toTrimmedString(doc.sharePointFolderPath) || null,
      }))
    : [];

  const history = Array.isArray(storedRecord?.history)
    ? storedRecord.history.slice(-25).reverse()
    : [];

  return {
    uid,
    fullName,
    email: toTrimmedString(userData?.email),
    contactEmail,
    isActive,
    department,
    jobRole,
    lineManagerId,
    lineManagerName,
    startDate,
    probationMonths,
    probationEndDate,
    reviewDueDate,
    midProbationDueDate,
    status,
    urgency,
    midProbationUrgency,
    daysUntilEnd,
    daysUntilReviewDue,
    daysUntilMidProbationDue,
    progressPercent,
    hasStoredRecord: hasStored,
    meeting,
    calendarLinks,
    midProbation,
    midProbationCalendarLinks,
    outcome,
    documents,
    history,
    exemptReason: toTrimmedString(storedRecord?.exemptReason),
    updatedAt: serializeTimestamp(storedRecord?.updatedAt),
    updatedByName: toTrimmedString(storedRecord?.updatedByName),
  };
}

/**
 * Build structured letter content (shared between HTML letterhead and Word .docx).
 */
function buildProbationLetterContent(snapshot) {
  const type = snapshot.type; // 'passed' | 'failed' | 'extended'
  const employeeName = snapshot.employeeName || 'Colleague';
  const firstName = employeeName.split(/\s+/)[0] || employeeName;
  const letterDate = formatUkDate(snapshot.decidedDate || getLondonIsoDate());
  const startDateLabel = formatUkDate(snapshot.startDate);
  const endDateLabel = formatUkDate(snapshot.previousEndDate || snapshot.probationEndDate);
  const meetingDateLabel = snapshot.meetingDate ? formatUkDate(snapshot.meetingDate) : letterDate;
  const jobRole = snapshot.jobRole || 'your role';
  const department = snapshot.department || '';
  const managerName = snapshot.decidedByName || 'Country Lion Management';
  const managerRole = snapshot.decidedByRole || 'Management · Country Lion (Northampton) Limited';
  const summaryNotes = toTrimmedString(snapshot.summaryNotes);
  const reasonForOutcome = toTrimmedString(snapshot.reasonForOutcome);
  const improvementTargets = toTrimmedString(snapshot.improvementTargets);

  if (type === 'mid_checkin') {
    const midOutcome = toTrimmedString(snapshot.midOutcome) === 'concerns' ? 'concerns' : 'on_track';
    const supportActions = toTrimmedString(snapshot.supportActions);
    const reviewDueLabel = snapshot.reviewDueDate ? formatUkDate(snapshot.reviewDueDate) : formatUkDate(addDaysIso(snapshot.probationEndDate, -REVIEW_LEAD_DAYS));
    const title = '3-Month Mid-Probation Check-In Summary';
    const paragraphs = [
      `Further to your 3-month mid-probation check-in meeting held on ${meetingDateLabel}, this note summarises your progress so far as ${jobRole}${department ? ` (${department})` : ''} with Country Lion (Northampton) Limited.`,
      ...(summaryNotes ? [`Check-In Summary & Feedback:\n${summaryNotes}`] : []),
      ...(supportActions ? [`Agreed Support & Focus Areas:\n${supportActions}`] : []),
      midOutcome === 'concerns'
        ? 'As discussed, we have outlined key areas of focus and support for the second half of your probationary period, and your line manager will continue to check in with you regularly.'
        : 'You are currently progressing well against the standards expected for your role, and we encourage you to keep up the positive momentum during the remainder of your probationary period.',
      `Your full 6-month probationary period is scheduled to conclude on ${endDateLabel}, with your final probation review meeting target date set for ${reviewDueLabel}.`,
    ];
    return {
      title,
      shortTitle: 'Mid-Probation Check-In Record',
      addresseeName: firstName,
      employeeName,
      letterDate,
      metaRows: [
        ['Employee', employeeName],
        ...(jobRole ? [['Job Title', jobRole]] : []),
        ...(department ? [['Department', department]] : []),
        ['Start Date', startDateLabel],
        ['Mid-Probation Check-In Date', meetingDateLabel],
        ['Probation End Date', endDateLabel],
        ['Final Review Target Date', reviewDueLabel],
        ['Check-In Status', midOutcome === 'concerns' ? 'Areas for Support Identified' : 'Progressing On Track'],
      ],
      paragraphs,
      closing: 'Yours sincerely,',
      managerName,
      managerRole,
    };
  }

  if (type === 'passed') {
    const title = 'Confirmation of Successful Completion of Probationary Period';
    const paragraphs = [
      `Further to your probation review meeting held on ${meetingDateLabel}, I am pleased to confirm that you have successfully completed your probationary period as ${jobRole}${department ? ` (${department})` : ''} with Country Lion (Northampton) Limited.`,
      `Your employment, which commenced on ${startDateLabel}, is now confirmed on a permanent basis subject to the terms and conditions set out in your Statement of Main Terms of Employment.`,
      ...(summaryNotes ? [`Review Summary & Feedback:\n${summaryNotes}`] : []),
      'We would like to thank you for your hard work, professionalism, and contribution to the team so far, and we look forward to your continued success with Country Lion.',
      'Please retain a copy of this letter for your personal records. A copy will also be placed on your personnel file.',
    ];
    return {
      title,
      shortTitle: 'Probation Passed Letter',
      addresseeName: firstName,
      employeeName,
      letterDate,
      metaRows: [
        ['Employee', employeeName],
        ...(jobRole ? [['Job Title', jobRole]] : []),
        ...(department ? [['Department', department]] : []),
        ['Start Date', startDateLabel],
        ['Probation Period End', endDateLabel],
        ['Review Meeting Date', meetingDateLabel],
        ['Outcome', 'Probationary Period Passed'],
      ],
      paragraphs,
      closing: 'Yours sincerely,',
      managerName,
      managerRole,
    };
  }

  if (type === 'extended') {
    const newEndLabel = formatUkDate(snapshot.newEndDate);
    const nextReviewLabel = formatUkDate(snapshot.newReviewDueDate || addDaysIso(snapshot.newEndDate, -REVIEW_LEAD_DAYS));
    const extMonths = Number(snapshot.extensionMonths) || 0;
    const extPhrase = extMonths > 0
      ? `by ${extMonths} month${extMonths === 1 ? '' : 's'} until ${newEndLabel}`
      : `until ${newEndLabel}`;
    const title = 'Confirmation of Extension of Probationary Period';
    const paragraphs = [
      `Further to your probation review meeting held on ${meetingDateLabel}, I am writing to confirm our decision to extend your probationary period ${extPhrase}.`,
      `Your original probationary period (commencing ${startDateLabel}) was due to end on ${endDateLabel}. Extending your probation gives us both an opportunity to support your progress and review your performance against the required standards for your role as ${jobRole}.`,
      ...(reasonForOutcome ? [`Reason for Extension:\n${reasonForOutcome}`] : []),
      ...(improvementTargets ? [`Key Areas & Targets for Improvement:\n${improvementTargets}`] : []),
      ...(summaryNotes ? [`Additional Meeting Notes & Support:\n${summaryNotes}`] : []),
      `A further probation review meeting will be scheduled approximately two weeks prior to your revised probation end date (target review date: ${nextReviewLabel}) to assess your progress and confirm whether you have successfully passed your probationary period.`,
      'During this extended probationary period, your probationary terms and notice provisions continue to apply. Please do not hesitate to speak with your line manager if you need any additional guidance or support.',
    ];
    return {
      title,
      shortTitle: 'Probation Extension Letter',
      addresseeName: firstName,
      employeeName,
      letterDate,
      metaRows: [
        ['Employee', employeeName],
        ...(jobRole ? [['Job Title', jobRole]] : []),
        ...(department ? [['Department', department]] : []),
        ['Start Date', startDateLabel],
        ['Original Probation End', endDateLabel],
        ['Revised Probation End', newEndLabel],
        ['Next Review Target Date', nextReviewLabel],
        ['Outcome', 'Probationary Period Extended'],
      ],
      paragraphs,
      closing: 'Yours sincerely,',
      managerName,
      managerRole,
    };
  }

  // type === 'failed'
  const lastDayLabel = snapshot.lastDayOfEmployment
    ? formatUkDate(snapshot.lastDayOfEmployment)
    : endDateLabel;
  const noticePeriodText = toTrimmedString(snapshot.noticePeriodText) || 'your contractual / statutory probationary notice period';
  const title = 'Outcome of Probation Review — Termination of Employment';
  const paragraphs = [
    `Further to your probation review meeting held on ${meetingDateLabel}, I am writing to confirm our decision that you have not successfully passed your probationary period as ${jobRole}${department ? ` (${department})` : ''} with Country Lion (Northampton) Limited.`,
    ...(reasonForOutcome ? [`Reasons for Decision:\n${reasonForOutcome}`] : []),
    ...(summaryNotes ? [`Review Summary:\n${summaryNotes}`] : []),
    `Accordingly, your employment with Country Lion (Northampton) Limited will terminate with ${noticePeriodText}. Your last day of employment will be ${lastDayLabel}.`,
    'Any outstanding salary, together with payment for any accrued but untaken statutory annual leave up to your final day of employment, will be processed in the next payroll run and your P45 will be issued accordingly. Please ensure all company property (including uniform, ID badges, keys, and equipment) is returned on or before your final day.',
    'You have the right to appeal against this decision. If you wish to appeal, you should submit your appeal in writing to HR / Senior Management within 5 working days of receiving this letter, clearly setting out the grounds for your appeal.',
    'We thank you for the time you have spent with the company and wish you well for the future.',
  ];
  return {
    title,
    shortTitle: 'Probation Unsuccessful Letter',
    addresseeName: firstName,
    employeeName,
    letterDate,
    metaRows: [
      ['Employee', employeeName],
      ...(jobRole ? [['Job Title', jobRole]] : []),
      ...(department ? [['Department', department]] : []),
      ['Start Date', startDateLabel],
      ['Review Meeting Date', meetingDateLabel],
      ['Final Day of Employment', lastDayLabel],
      ['Outcome', 'Probationary Period Not Passed'],
    ],
    paragraphs,
    closing: 'Yours sincerely,',
    managerName,
    managerRole,
  };
}

function renderProbationLetterHtml(snapshot, { includePrintBar = true } = {}) {
  const letter = buildProbationLetterContent(snapshot);
  const metaRowsHtml = letter.metaRows
    .map(([k, v]) => `<p><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</p>`)
    .join('\n');

  const paragraphsHtml = letter.paragraphs
    .map((text) => {
      const idx = text.indexOf(':\n');
      if (idx > 0 && idx < 60) {
        const heading = text.slice(0, idx);
        const rest = text.slice(idx + 2);
        return `<h2>${escapeHtml(heading)}</h2><p style="white-space:pre-wrap">${escapeHtml(rest)}</p>`;
      }
      return `<p style="white-space:pre-wrap">${escapeHtml(text)}</p>`;
    })
    .join('\n');

  const printBar = includePrintBar
    ? `<div class="no-print" style="position:sticky;top:0;z-index:50;background:#0f172a;color:#f8fafc;padding:10px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-family:system-ui,-apple-system,sans-serif;font-size:13px;">
         <span><strong>${escapeHtml(letter.shortTitle)}</strong> — ${escapeHtml(letter.employeeName)}</span>
         <button onclick="window.print()" style="background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:7px 16px;font-weight:600;cursor:pointer;">Print / Save as PDF</button>
       </div>`
    : '';

  const bodyHtml = `
    <p class="date">${escapeHtml(letter.letterDate)}</p>
    <h1>${escapeHtml(letter.title)}</h1>
    <div class="meeting-details">
      ${metaRowsHtml}
    </div>
    ${paragraphsHtml}
    <div class="closing">
      <p>${escapeHtml(letter.closing)}</p>
      <div class="sig-block">
        <p class="sig-name">${escapeHtml(letter.managerName)}</p>
        <p class="sig-printed">${escapeHtml(letter.managerName)}</p>
        <p class="sig-role">${escapeHtml(letter.managerRole)}</p>
      </div>
    </div>
  `;

  const extraStyles = `
    @media print { .no-print { display: none !important; } }
  `;

  const html = wrapWithLetterhead({
    title: `${letter.shortTitle} - ${letter.employeeName}`,
    bodyHtml,
    extraStyles,
    addresseeName: letter.addresseeName,
  });

  if (!printBar) return html;
  return html.replace('<body>', `<body>\n${printBar}`);
}

let cachedHeaderBuffer = null;
let cachedFooterBuffer = null;
function getLetterheadBuffers() {
  try {
    if (!cachedHeaderBuffer) {
      cachedHeaderBuffer = fs.readFileSync(path.join(__dirname, 'assets', 'letterhead', 'header.png'));
    }
    if (!cachedFooterBuffer) {
      cachedFooterBuffer = fs.readFileSync(path.join(__dirname, 'assets', 'letterhead', 'footer.png'));
    }
  } catch (err) {
    console.warn('Could not load letterhead PNGs for DOCX:', err.message);
  }
  return { headerBuf: cachedHeaderBuffer, footerBuf: cachedFooterBuffer };
}

function fontRun(text, extra = {}) {
  return new TextRun({
    text: String(text || ''),
    font: {
      ascii: DOCUMENT_FONT,
      hAnsi: DOCUMENT_FONT,
      cs: DOCUMENT_FONT,
      eastAsia: DOCUMENT_FONT,
    },
    color: '111111',
    size: 22,
    ...extra,
  });
}

async function buildProbationLetterDocxBuffer(snapshot) {
  const letter = buildProbationLetterContent(snapshot);
  const { headerBuf, footerBuf } = getLetterheadBuffers();

  const children = [
    new Paragraph({
      spacing: { after: 200 },
      children: [fontRun(letter.letterDate)],
    }),
    new Paragraph({
      spacing: { after: 220 },
      children: [fontRun(`Dear ${letter.addresseeName},`, { size: 24 })],
    }),
    new Paragraph({
      spacing: { after: 200 },
      children: [fontRun(letter.title, { bold: true, size: 26 })],
    }),
    ...letter.metaRows.map(([k, v], idx) =>
      new Paragraph({
        spacing: { after: idx === letter.metaRows.length - 1 ? 240 : 60 },
        border: {
          left: { color: '4F46E5', space: 8, style: BorderStyle.SINGLE, size: 12 },
        },
        indent: { left: 160 },
        children: [fontRun(`${k}: `, { bold: true, size: 20 }), fontRun(v, { size: 20 })],
      }),
    ),
  ];

  for (const para of letter.paragraphs) {
    const idx = para.indexOf(':\n');
    if (idx > 0 && idx < 60) {
      const heading = para.slice(0, idx);
      const rest = para.slice(idx + 2);
      children.push(
        new Paragraph({
          spacing: { before: 160, after: 80 },
          children: [fontRun(heading.toUpperCase(), { bold: true, size: 20 })],
        }),
      );
      for (const line of rest.split('\n')) {
        children.push(
          new Paragraph({
            spacing: { after: 120 },
            children: [fontRun(line)],
          }),
        );
      }
    } else {
      children.push(
        new Paragraph({
          spacing: { after: 180 },
          children: [fontRun(para)],
        }),
      );
    }
  }

  children.push(
    new Paragraph({
      spacing: { before: 260, after: 220 },
      children: [fontRun(letter.closing)],
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [fontRun(letter.managerName, { bold: true })],
    }),
    new Paragraph({
      spacing: { after: 120 },
      children: [fontRun(letter.managerRole, { size: 20, color: '444444' })],
    }),
  );

  const sectionHeaders = headerBuf
    ? {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: headerBuf,
                  transformation: { width: 600, height: 95 },
                  type: 'png',
                }),
              ],
            }),
          ],
        }),
      }
    : undefined;

  const sectionFooters = footerBuf
    ? {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: footerBuf,
                  transformation: { width: 600, height: 65 },
                  type: 'png',
                }),
              ],
            }),
          ],
        }),
      }
    : undefined;

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1440, right: 1080, bottom: 1200, left: 1080 },
          },
        },
        headers: sectionHeaders,
        footers: sectionFooters,
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

function createMailTransporter(getGmailCredentials) {
  const creds = typeof getGmailCredentials === 'function' ? getGmailCredentials() : null;
  if (!creds?.user || !creds?.pass) return null;
  return {
    user: creds.user,
    transporter: nodemailer.createTransport({
      service: 'gmail',
      auth: { user: creds.user, pass: creds.pass },
    }),
  };
}

/**
 * Daily probation reminder check — called from existing `checkHrMilestoneAlerts` cron (07:00 Europe/London).
 * Sends deduplicated emails to HR and the employee's line manager when a probation review meeting
 * is due within 14 days (4 weeks before probation end) or overdue.
 */
async function runProbationReminders(db, admin, options = {}) {
  const gmailUser = toTrimmedString(options.gmailUser);
  const gmailPass = toTrimmedString(options.gmailPass);
  const hrEmail = toTrimmedString(options.hrEmail) || 'hradmin@countrylion.co.uk';
  if (!gmailUser || !gmailPass) {
    return { checked: 0, sent: 0, skipped: 0, reason: 'gmail_not_configured' };
  }

  const todayIso = getLondonIsoDate();
  const [usersSnap, probSnap] = await Promise.all([
    db.collection('users').get(),
    db.collection(COLLECTION).get(),
  ]);

  const usersByUid = new Map();
  usersSnap.docs.forEach((doc) => usersByUid.set(doc.id, doc.data() || {}));

  const probByUid = new Map();
  probSnap.docs.forEach((doc) => probByUid.set(doc.id, doc.data() || {}));

  const items = [];
  for (const [uid, userData] of usersByUid.entries()) {
    const item = deriveProbationItem(uid, userData, probByUid.get(uid) || null, todayIso);
    if (!item) continue;
    if (item.status === 'passed' || item.status === 'failed' || item.status === 'exempt') continue;
    if (!item.isActive) continue;
    items.push(item);
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: gmailUser, pass: gmailPass },
  });

  let sent = 0;
  let skipped = 0;

  for (const item of items) {
    let alertKind = '';
    if (item.daysUntilEnd !== null && item.daysUntilEnd < 0) {
      alertKind = 'probation_end_overdue';
    } else if (!item.meeting?.date && item.daysUntilReviewDue !== null && item.daysUntilReviewDue <= 0) {
      alertKind = 'probation_review_due_now';
    } else if (!item.meeting?.date && item.daysUntilReviewDue !== null && item.daysUntilReviewDue <= 14) {
      alertKind = 'probation_review_upcoming_14d';
    }

    if (!alertKind) continue;

    const notifId = `${alertKind}_${item.uid}_${item.probationEndDate}`;
    const existing = await db.collection(NOTIFICATIONS_COLLECTION).doc(notifId).get();
    if (existing.exists) {
      skipped += 1;
      continue;
    }

    const recipients = new Set([hrEmail.toLowerCase()]);
    if (item.lineManagerId && usersByUid.has(item.lineManagerId)) {
      const lmEmail = employeeContactEmail(usersByUid.get(item.lineManagerId));
      if (lmEmail) recipients.add(lmEmail);
    }

    const portalLink = `${EMPLOYEE_PORTAL_URL}/dashboard/hr/probation`;
    const headline =
      alertKind === 'probation_end_overdue'
        ? `OVERDUE Probation Review: ${item.fullName} (ended ${formatUkDate(item.probationEndDate)})`
        : alertKind === 'probation_review_due_now'
          ? `Probation Review Due Now: ${item.fullName} (ends ${formatUkDate(item.probationEndDate)})`
          : `Upcoming Probation Review: ${item.fullName} (review due ${formatUkDate(item.reviewDueDate)})`;

    const text = [
      headline,
      '',
      `Employee: ${item.fullName}`,
      `Job Title: ${item.jobRole || '—'}`,
      `Department: ${item.department || '—'}`,
      `Line Manager: ${item.lineManagerName || '—'}`,
      `Start Date: ${formatUkDate(item.startDate)}`,
      `Target Review Meeting Date (2 weeks before end): ${formatUkDate(item.reviewDueDate)}`,
      `Probation End Date: ${formatUkDate(item.probationEndDate)}`,
      '',
      'Schedule the review meeting or record the outcome in the Employee Portal:',
      portalLink,
    ].join('\n');

    const html = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;">
        <div style="background:#0b1220;color:#fff;padding:18px 24px;border-radius:10px 10px 0 0;">
          <h2 style="margin:0;font-size:18px;">Country Lion · Probation Reminder</h2>
        </div>
        <div style="border:1px solid #e2e8f0;border-top:none;padding:24px;border-radius:0 0 10px 10px;background:#fff;">
          <p style="font-size:15px;font-weight:600;margin-top:0;">${escapeHtml(headline)}</p>
          <table style="width:100%;border-collapse:collapse;font-size:14px;margin:16px 0;">
            <tr><td style="padding:6px 0;color:#64748b;width:42%;">Employee</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(item.fullName)}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Job Title</td><td style="padding:6px 0;">${escapeHtml(item.jobRole || '—')}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Department</td><td style="padding:6px 0;">${escapeHtml(item.department || '—')}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Line Manager</td><td style="padding:6px 0;">${escapeHtml(item.lineManagerName || '—')}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Start Date</td><td style="padding:6px 0;">${escapeHtml(formatUkDate(item.startDate))}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Review Due (2 wks before end)</td><td style="padding:6px 0;font-weight:600;color:#b45309;">${escapeHtml(formatUkDate(item.reviewDueDate))}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Probation End Date</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(formatUkDate(item.probationEndDate))}</td></tr>
          </table>
          <p style="margin:24px 0 8px;">
            <a href="${portalLink}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:11px 22px;border-radius:8px;font-weight:600;">Open Probation Tracker</a>
          </p>
        </div>
      </div>
    `;

    try {
      await transporter.sendMail({
        from: `"Country Lion HR" <${gmailUser}>`,
        to: [...recipients].join(', '),
        subject: headline,
        text,
        html,
      });
      await db.collection(NOTIFICATIONS_COLLECTION).doc(notifId).set({
        type: alertKind,
        employeeUid: item.uid,
        employeeName: item.fullName,
        probationEndDate: item.probationEndDate,
        recipients: [...recipients],
        sentAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      sent += 1;
    } catch (err) {
      console.error(`Probation reminder email failed for ${item.uid}:`, err.message);
    }
  }

  // 3-Month Mid-Probation Check-In reminders
  for (const item of items) {
    if (item.midProbation?.status !== 'pending') continue;
    if (item.daysUntilEnd !== null && item.daysUntilEnd < 0) continue;

    let midAlertKind = '';
    if (item.daysUntilMidProbationDue !== null && item.daysUntilMidProbationDue <= 0) {
      midAlertKind = 'mid_probation_checkin_due_now';
    } else if (item.daysUntilMidProbationDue !== null && item.daysUntilMidProbationDue <= 14) {
      midAlertKind = 'mid_probation_checkin_upcoming_14d';
    }
    if (!midAlertKind || !item.midProbationDueDate) continue;

    const notifId = `${midAlertKind}_${item.uid}_${item.midProbationDueDate}`;
    const existing = await db.collection(NOTIFICATIONS_COLLECTION).doc(notifId).get();
    if (existing.exists) {
      skipped += 1;
      continue;
    }

    const recipients = new Set([hrEmail.toLowerCase()]);
    if (item.lineManagerId && usersByUid.has(item.lineManagerId)) {
      const lmEmail = employeeContactEmail(usersByUid.get(item.lineManagerId));
      if (lmEmail) recipients.add(lmEmail);
    }

    const portalLink = `${EMPLOYEE_PORTAL_URL}/dashboard/hr/probation`;
    const headline =
      midAlertKind === 'mid_probation_checkin_due_now'
        ? `Mid-Probation Check-In Due Now: ${item.fullName} (3-month date ${formatUkDate(item.midProbationDueDate)})`
        : `Upcoming 3-Month Mid-Probation Check-In: ${item.fullName} (due ${formatUkDate(item.midProbationDueDate)})`;

    const text = [
      headline,
      '',
      `Employee: ${item.fullName}`,
      `Job Title: ${item.jobRole || '—'}`,
      `Department: ${item.department || '—'}`,
      `Line Manager: ${item.lineManagerName || '—'}`,
      `Start Date: ${formatUkDate(item.startDate)}`,
      `3-Month Mid-Probation Check-In Date: ${formatUkDate(item.midProbationDueDate)}`,
      `Final Probation End Date: ${formatUkDate(item.probationEndDate)}`,
      '',
      'Schedule or record the 3-month mid-probation check-in in the Employee Portal:',
      portalLink,
    ].join('\n');

    const html = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:600px;margin:0 auto;color:#0f172a;">
        <div style="background:#0b1220;color:#fff;padding:18px 24px;border-radius:10px 10px 0 0;">
          <h2 style="margin:0;font-size:18px;">Country Lion · Mid-Probation Check-In</h2>
        </div>
        <div style="border:1px solid #e2e8f0;border-top:none;padding:24px;border-radius:0 0 10px 10px;background:#fff;">
          <p style="font-size:15px;font-weight:600;margin-top:0;">${escapeHtml(headline)}</p>
          <table style="width:100%;border-collapse:collapse;font-size:14px;margin:16px 0;">
            <tr><td style="padding:6px 0;color:#64748b;width:44%;">Employee</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(item.fullName)}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Job Title</td><td style="padding:6px 0;">${escapeHtml(item.jobRole || '—')}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Department</td><td style="padding:6px 0;">${escapeHtml(item.department || '—')}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Line Manager</td><td style="padding:6px 0;">${escapeHtml(item.lineManagerName || '—')}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Start Date</td><td style="padding:6px 0;">${escapeHtml(formatUkDate(item.startDate))}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">3-Month Check-In Due</td><td style="padding:6px 0;font-weight:600;color:#4f46e5;">${escapeHtml(formatUkDate(item.midProbationDueDate))}</td></tr>
            <tr><td style="padding:6px 0;color:#64748b;">Final Probation End</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(formatUkDate(item.probationEndDate))}</td></tr>
          </table>
          <p style="margin:24px 0 8px;">
            <a href="${portalLink}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:11px 22px;border-radius:8px;font-weight:600;">Open Probation Tracker</a>
          </p>
        </div>
      </div>
    `;

    try {
      await transporter.sendMail({
        from: `"Country Lion HR" <${gmailUser}>`,
        to: [...recipients].join(', '),
        subject: headline,
        text,
        html,
      });
      await db.collection(NOTIFICATIONS_COLLECTION).doc(notifId).set({
        type: midAlertKind,
        employeeUid: item.uid,
        employeeName: item.fullName,
        midProbationDueDate: item.midProbationDueDate,
        probationEndDate: item.probationEndDate,
        recipients: [...recipients],
        sentAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      sent += 1;
    } catch (err) {
      console.error(`Mid-probation reminder email failed for ${item.uid}:`, err.message);
    }
  }

  return { checked: items.length, sent, skipped };
}

function createProbationApi({
  admin,
  db,
  onRequest,
  withCors,
  getVerifiedSessionUser,
  getEffectivePortalRole,
  canViewAllEmployeeProfiles,
  canManageCases,
  getSharePointConfig,
  isSharePointConfigured,
  uploadProbationDocument,
  gmailSecrets = [],
  getGmailCredentials = null,
}) {
  function isFullHrAccess(profile) {
    if (!profile) return false;
    if (profile.portalsAccess?.master_admin === 'admin') return true;
    if (canViewAllEmployeeProfiles(profile, getEffectivePortalRole)) return true;
    if (typeof canManageCases === 'function' && canManageCases(profile, getEffectivePortalRole)) return true;
    return false;
  }

  async function getActiveCoveredManagerIds(managerUid, todayIso) {
    if (!managerUid) return [];
    const snap = await db
      .collection('manager_covers')
      .where('coverManagerUid', '==', managerUid)
      .where('status', '==', 'active')
      .get();
    const covered = [];
    snap.docs.forEach((doc) => {
      const data = doc.data() || {};
      const start = toTrimmedString(data.startDate);
      const end = toTrimmedString(data.endDate);
      if (start && end && todayIso >= start && todayIso <= end && data.managerUid) {
        covered.push({ uid: data.managerUid, name: toTrimmedString(data.managerName) });
      }
    });
    return covered;
  }

  async function canManageEmployeeProbation(sessionProfile, targetUserData, todayIso) {
    if (isFullHrAccess(sessionProfile)) return true;
    if (!targetUserData) return false;
    if (isEmployeeManagedBy(targetUserData, sessionProfile.uid, sessionProfile.fullName)) {
      return true;
    }
    const covered = await getActiveCoveredManagerIds(sessionProfile.uid, todayIso);
    return covered.some((cov) => isEmployeeManagedBy(targetUserData, cov.uid, cov.name));
  }

  async function deliverDocument({
    userData,
    docEntry,
    sendEmail = false,
    uploadSharePoint = false,
  }) {
    const results = {
      emailed: false,
      emailError: '',
      emailedTo: '',
      sharePointUploaded: false,
      sharePointError: '',
      sharePointWebUrl: docEntry.sharePointWebUrl || null,
      sharePointFolderPath: docEntry.sharePointFolderPath || null,
    };

    let docxBuf = null;
    const ensureDocx = async () => {
      if (!docxBuf) {
        docxBuf = await buildProbationLetterDocxBuffer(docEntry.snapshot);
      }
      return docxBuf;
    };

    const fileName = `${docEntry.fileNameBase || 'Probation_Letter'}.docx`;

    if (sendEmail) {
      const toEmail = employeeContactEmail(userData);
      const mailer = createMailTransporter(getGmailCredentials);
      if (!toEmail) {
        results.emailError = 'Employee does not have a valid email address on file.';
      } else if (!mailer) {
        results.emailError = 'Email service (Gmail) is not configured.';
      } else {
        try {
          const buf = await ensureDocx();
          const letter = buildProbationLetterContent(docEntry.snapshot);
          const textBody = [
            `Dear ${letter.addresseeName},`,
            '',
            letter.title,
            '',
            ...letter.paragraphs,
            '',
            letter.closing,
            letter.managerName,
            letter.managerRole,
            '',
            `You can also view this letter anytime in the Country Lion Employee Portal: ${EMPLOYEE_PORTAL_URL}/dashboard/my-cases`,
          ].join('\n');

          await mailer.transporter.sendMail({
            from: `"Country Lion HR" <${mailer.user}>`,
            to: toEmail,
            subject: `${letter.title} — Country Lion`,
            text: textBody,
            html: renderProbationLetterHtml(docEntry.snapshot, { includePrintBar: false }),
            attachments: [
              {
                filename: fileName,
                content: buf,
                contentType: DOCX_MIME_TYPE,
              },
            ],
          });
          results.emailed = true;
          results.emailedTo = toEmail;
        } catch (err) {
          console.error('Probation letter email failed:', err);
          results.emailError = err.message || 'Failed to send email.';
        }
      }
    }

    if (uploadSharePoint) {
      const spConfig = typeof getSharePointConfig === 'function' ? getSharePointConfig() : null;
      if (!spConfig || !isSharePointConfigured(spConfig)) {
        results.sharePointError = 'SharePoint integration is not configured.';
      } else if (typeof uploadProbationDocument !== 'function') {
        results.sharePointError = 'SharePoint probation upload helper is unavailable.';
      } else {
        try {
          const buf = await ensureDocx();
          const empProfile = userData?.employeeProfile || {};
          const uploaded = await uploadProbationDocument(spConfig, {
            fullName: userData?.fullName || docEntry.snapshot?.employeeName || '',
            isActive: userData?.isActive !== false,
            sharePointFolderName: empProfile.sharePointFolderName || '',
            employeeRoot: empProfile.sharePointEmployeeRoot || '',
            fileName,
            fileBuffer: buf,
            mimeType: DOCX_MIME_TYPE,
          });
          results.sharePointUploaded = true;
          results.sharePointWebUrl = uploaded.sharePointWebUrl || null;
          results.sharePointFolderPath = uploaded.folderPath || null;
        } catch (err) {
          console.error('Probation SharePoint upload failed:', err);
          results.sharePointError = err.message || 'Failed to upload to SharePoint.';
        }
      }
    }

    return results;
  }

  const secretOpts = Array.isArray(gmailSecrets) && gmailSecrets.length > 0 ? { secrets: gmailSecrets } : {};

  const probationApi = onRequest(
    { region: 'europe-west2', memory: '256MiB', timeoutSeconds: 60, ...secretOpts },
    withCors(async (req, res) => {
      const session = await getVerifiedSessionUser(req);
      if (!session) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const rawPath = String(req.path || '/');
      const subPath = rawPath
        .replace(/^\/api\/probation/i, '')
        .replace(/^\/probation/i, '')
        .replace(/\/+$/, '') || '/';
      const method = String(req.method || 'GET').toUpperCase();
      const todayIso = getLondonIsoDate();
      const spConfigured = Boolean(
        typeof getSharePointConfig === 'function' && isSharePointConfigured(getSharePointConfig()),
      );

      try {
        // 1. GET /my — Employee self-service view of their own probation status & visible letters
        if (method === 'GET' && subPath === '/my') {
          const uid = session.profile.uid;
          const [userSnap, probSnap] = await Promise.all([
            db.collection('users').doc(uid).get(),
            db.collection(COLLECTION).doc(uid).get(),
          ]);
          const item = userSnap.exists
            ? deriveProbationItem(uid, userSnap.data() || {}, probSnap.exists ? probSnap.data() : null, todayIso)
            : null;
          if (!item) {
            res.status(200).json({ probation: null, documents: [] });
            return;
          }
          const visibleDocs = (item.documents || []).filter((d) => d.visibleToEmployee);
          res.status(200).json({
            probation: {
              uid: item.uid,
              startDate: item.startDate,
              probationEndDate: item.probationEndDate,
              reviewDueDate: item.reviewDueDate,
              midProbationDueDate: item.midProbationDueDate,
              status: item.status,
              daysUntilEnd: item.daysUntilEnd,
              midProbation: item.midProbation
                ? {
                    status: item.midProbation.status,
                    date: item.midProbation.date,
                    time: item.midProbation.time,
                    location: item.midProbation.location,
                    reviewerName: item.midProbation.reviewerName,
                    completedDate: item.midProbation.completedDate,
                    outcome: item.midProbation.outcome,
                  }
                : null,
              meeting: item.meeting
                ? {
                    date: item.meeting.date,
                    time: item.meeting.time,
                    location: item.meeting.location,
                    reviewerName: item.meeting.reviewerName,
                  }
                : null,
            },
            documents: visibleDocs,
          });
          return;
        }

        // 2. GET /list — All probation records visible to HR/Admin or Line Manager
        if (method === 'GET' && subPath === '/list') {
          const fullHr = isFullHrAccess(session.profile);
          const coveredManagers = fullHr ? [] : await getActiveCoveredManagerIds(session.profile.uid, todayIso);

          const [usersSnap, probSnap] = await Promise.all([
            db.collection('users').get(),
            db.collection(COLLECTION).get(),
          ]);

          const probByUid = new Map();
          probSnap.docs.forEach((doc) => probByUid.set(doc.id, doc.data() || {}));

          const records = [];
          const eligibleToAdd = [];
          const reviewerOptions = [];

          usersSnap.docs.forEach((doc) => {
            const uid = doc.id;
            const userData = doc.data() || {};
            const managedByCaller =
              fullHr ||
              isEmployeeManagedBy(userData, session.profile.uid, session.profile.fullName) ||
              coveredManagers.some((cov) => isEmployeeManagedBy(userData, cov.uid, cov.name));

            if (userData.isActive !== false) {
              const emp = userData.employeeProfile || {};
              const isMgr =
                emp.isManager === true ||
                emp.isManagement === true ||
                userData.portalsAccess?.master_admin === 'admin' ||
                canViewAllEmployeeProfiles(userData, getEffectivePortalRole);
              if (isMgr || uid === session.profile.uid) {
                reviewerOptions.push({
                  uid,
                  fullName: userData.fullName || userData.email || uid,
                  jobRole: emp.jobRole || emp.jobTitle || '',
                });
              }
            }

            if (!managedByCaller) return;

            const stored = probByUid.get(uid) || null;
            const item = deriveProbationItem(uid, userData, stored, todayIso);
            if (item) {
              records.push(item);
            } else if (userData.isActive !== false) {
              const emp = userData.employeeProfile || {};
              eligibleToAdd.push({
                uid,
                fullName: userData.fullName || userData.email || uid,
                department: emp.department || '',
                jobRole: emp.jobRole || emp.jobTitle || '',
                startDate: emp.startDate || emp.hireDate || '',
              });
            }
          });

          if (!fullHr && records.length === 0 && eligibleToAdd.length === 0) {
            res.status(403).json({ error: 'HR or line manager access required.' });
            return;
          }

          const urgencyRank = {
            overdue: 0,
            review_overdue: 1,
            mid_overdue: 2,
            review_due_soon: 3,
            mid_due_soon: 4,
            scheduled: 5,
            mid_scheduled: 6,
            on_track: 7,
            completed: 8,
          };
          records.sort((a, b) => {
            const rankDiff = (urgencyRank[a.urgency] ?? 9) - (urgencyRank[b.urgency] ?? 9);
            if (rankDiff !== 0) return rankDiff;
            if (a.urgency === 'completed') {
              return String(b.updatedAt || b.probationEndDate || '').localeCompare(
                String(a.updatedAt || a.probationEndDate || ''),
              );
            }
            return String(a.probationEndDate || '9999-99-99').localeCompare(
              String(b.probationEndDate || '9999-99-99'),
            );
          });

          eligibleToAdd.sort((a, b) => a.fullName.localeCompare(b.fullName, undefined, { sensitivity: 'base' }));
          reviewerOptions.sort((a, b) => a.fullName.localeCompare(b.fullName, undefined, { sensitivity: 'base' }));

          const openStatuses = new Set(['active', 'meeting_scheduled', 'extended']);
          const summary = {
            onProbation: records.filter((r) => openStatuses.has(r.status)).length,
            needsAttention: records.filter((r) =>
              ['overdue', 'review_overdue', 'mid_overdue', 'review_due_soon', 'mid_due_soon'].includes(r.urgency),
            ).length,
            meetingScheduled: records.filter((r) => ['scheduled', 'mid_scheduled'].includes(r.urgency)).length,
            midCheckInDue: records.filter((r) =>
              openStatuses.has(r.status) && ['overdue', 'due_soon'].includes(r.midProbationUrgency),
            ).length,
            extended: records.filter((r) => r.status === 'extended').length,
            passed: records.filter((r) => r.status === 'passed').length,
            failed: records.filter((r) => r.status === 'failed').length,
            exempt: records.filter((r) => r.status === 'exempt').length,
          };

          res.status(200).json({
            today: todayIso,
            scope: fullHr ? 'all' : 'team',
            sharePointConfigured: spConfigured,
            summary,
            records,
            eligibleToAdd,
            reviewerOptions,
          });
          return;
        }

        // 3. GET /employee/:uid — Single employee probation view (for EmployeeDetail card)
        const empMatch = subPath.match(/^\/employee\/([^/]+)$/);
        if (method === 'GET' && empMatch) {
          const targetUid = decodeURIComponent(empMatch[1]);
          const [userSnap, probSnap] = await Promise.all([
            db.collection('users').doc(targetUid).get(),
            db.collection(COLLECTION).doc(targetUid).get(),
          ]);
          if (!userSnap.exists) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
          }
          const userData = userSnap.data() || {};
          const allowed = await canManageEmployeeProbation(session.profile, userData, todayIso);
          if (!allowed) {
            res.status(403).json({ error: 'You do not have permission to view this employee’s probation.' });
            return;
          }
          const item = deriveProbationItem(targetUid, userData, probSnap.exists ? probSnap.data() : null, todayIso);
          res.status(200).json({
            record: item,
            sharePointConfigured: spConfigured,
          });
          return;
        }

        // 4. GET /document/:uid/:docId?format=html|docx — Render/download official outcome letter
        const docMatch = subPath.match(/^\/document\/([^/]+)\/([^/]+)$/);
        if (method === 'GET' && docMatch) {
          const targetUid = decodeURIComponent(docMatch[1]);
          const docId = decodeURIComponent(docMatch[2]);
          const format = toTrimmedString(req.query?.format || 'html').toLowerCase();

          const [userSnap, probSnap] = await Promise.all([
            db.collection('users').doc(targetUid).get(),
            db.collection(COLLECTION).doc(targetUid).get(),
          ]);
          if (!probSnap.exists) {
            res.status(404).json({ error: 'Probation record not found.' });
            return;
          }
          const probData = probSnap.data() || {};
          const docs = Array.isArray(probData.documents) ? probData.documents : [];
          const docEntry = docs.find((d) => d.id === docId);
          if (!docEntry || !docEntry.snapshot) {
            res.status(404).json({ error: 'Probation document not found.' });
            return;
          }

          const isSelf = session.profile.uid === targetUid;
          const canManage = userSnap.exists
            ? await canManageEmployeeProbation(session.profile, userSnap.data() || {}, todayIso)
            : isFullHrAccess(session.profile);

          if (!canManage && !(isSelf && docEntry.visibleToEmployee !== false)) {
            res.status(403).json({ error: 'You do not have permission to access this document.' });
            return;
          }

          const safeBase = sanitizeFileSegment(docEntry.fileNameBase || docEntry.title || 'Probation_Letter').replace(/\s+/g, '_');

          if (format === 'docx') {
            const buf = await buildProbationLetterDocxBuffer(docEntry.snapshot);
            res.setHeader('Content-Type', DOCX_MIME_TYPE);
            res.setHeader('Content-Disposition', `attachment; filename="${safeBase}.docx"`);
            res.status(200).send(buf);
            return;
          }

          const html = renderProbationLetterHtml(docEntry.snapshot, { includePrintBar: true });
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.status(200).send(html);
          return;
        }

        // 5. GET /calendar/:uid — Download .ics calendar file for final review or mid-probation check-in
        const calMatch = subPath.match(/^\/calendar\/([^/]+)$/);
        if (method === 'GET' && calMatch) {
          const targetUid = decodeURIComponent(calMatch[1]);
          const stage = toTrimmedString(req.query?.stage).toLowerCase() === 'mid' ? 'mid' : 'final';
          const [userSnap, probSnap] = await Promise.all([
            db.collection('users').doc(targetUid).get(),
            db.collection(COLLECTION).doc(targetUid).get(),
          ]);
          if (!userSnap.exists) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
          }
          const userData = userSnap.data() || {};
          const allowed = await canManageEmployeeProbation(session.profile, userData, todayIso);
          if (!allowed) {
            res.status(403).json({ error: 'Permission denied.' });
            return;
          }
          const item = deriveProbationItem(targetUid, userData, probSnap.exists ? probSnap.data() : null, todayIso);
          if (stage === 'mid') {
            const meetingDate = item?.midProbation?.date || item?.midProbationDueDate;
            if (!item || !meetingDate) {
              res.status(400).json({ error: 'No mid-probation check-in date set for this employee.' });
              return;
            }
            const meetingTime = item.midProbation?.time || '10:00';
            const ics = buildIcsEvent({
              uid: `mid-probation-${targetUid}-${meetingDate}@countrylion.co.uk`,
              summary: `Mid-Probation Check-In (3 Months) — ${item.fullName}`,
              description: `3-Month Mid-Probation Check-In for ${item.fullName}${item.jobRole ? ` (${item.jobRole})` : ''}.\nTarget Check-In Date: ${formatUkDate(item.midProbationDueDate)}.\nProbation End Date: ${formatUkDate(item.probationEndDate)}.\n${item.midProbation?.notes ? `Notes: ${item.midProbation.notes}\n` : ''}Portal: ${EMPLOYEE_PORTAL_URL}/dashboard/hr/probation`,
              location: item.midProbation?.location || 'Country Lion Depot Office',
              startDate: meetingDate,
              startTime: meetingTime,
              durationMinutes: 30,
            });
            const fileName = `Mid_Probation_CheckIn_${sanitizeFileSegment(item.fullName).replace(/\s+/g, '_')}.ics`;
            res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
            res.status(200).send(ics);
            return;
          }

          if (!item || !(item.meeting?.date || item.reviewDueDate)) {
            res.status(400).json({ error: 'No review date set for this employee.' });
            return;
          }
          const meetingDate = item.meeting?.date || item.reviewDueDate;
          const meetingTime = item.meeting?.time || '10:00';
          const ics = buildIcsEvent({
            uid: `probation-review-${targetUid}-${meetingDate}@countrylion.co.uk`,
            summary: `Probation Review Meeting — ${item.fullName}`,
            description: `6-Month Probation Review Meeting for ${item.fullName}${item.jobRole ? ` (${item.jobRole})` : ''}.\nProbation End Date: ${formatUkDate(item.probationEndDate)}.\n${item.meeting?.notes ? `Notes: ${item.meeting.notes}\n` : ''}Portal: ${EMPLOYEE_PORTAL_URL}/dashboard/hr/probation`,
            location: item.meeting?.location || 'Country Lion Depot Office',
            startDate: meetingDate,
            startTime: meetingTime,
            durationMinutes: 45,
          });
          const fileName = `Probation_Review_${sanitizeFileSegment(item.fullName).replace(/\s+/g, '_')}.ics`;
          res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
          res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
          res.status(200).send(ics);
          return;
        }

        // 6. POST /schedule — Schedule (or reschedule) the final probation review or 3-month mid-probation check-in
        if (method === 'POST' && subPath === '/schedule') {
          const targetUid = toTrimmedString(req.body?.uid);
          const stage = toTrimmedString(req.body?.stage).toLowerCase() === 'mid' ? 'mid' : 'final';
          const date = toTrimmedString(req.body?.date);
          const time = toTrimmedString(req.body?.time) || '10:00';
          const location = toTrimmedString(req.body?.location) || 'Depot Office';
          const reviewerUid = toTrimmedString(req.body?.reviewerUid) || session.profile.uid;
          let reviewerName = toTrimmedString(req.body?.reviewerName);
          const notes = toTrimmedString(req.body?.notes);
          const sendInviteEmail = Boolean(req.body?.sendInviteEmail);

          if (!targetUid || !isIsoDate(date)) {
            res.status(400).json({ error: 'Employee uid and a valid meeting date (YYYY-MM-DD) are required.' });
            return;
          }

          const [userSnap, probSnap] = await Promise.all([
            db.collection('users').doc(targetUid).get(),
            db.collection(COLLECTION).doc(targetUid).get(),
          ]);
          if (!userSnap.exists) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
          }
          const userData = userSnap.data() || {};
          if (!(await canManageEmployeeProbation(session.profile, userData, todayIso))) {
            res.status(403).json({ error: 'You do not have permission to schedule probation reviews for this employee.' });
            return;
          }

          let reviewerEmail = '';
          if (reviewerUid) {
            const revSnap = await db.collection('users').doc(reviewerUid).get();
            if (revSnap.exists) {
              const revData = revSnap.data() || {};
              if (!reviewerName) reviewerName = revData.fullName || revData.email || '';
              reviewerEmail = employeeContactEmail(revData);
            }
          }
          if (!reviewerName) reviewerName = actorName(session.profile);

          const existing = probSnap.exists ? probSnap.data() : null;
          const derived = deriveProbationItem(targetUid, userData, existing, todayIso);
          const emp = userData.employeeProfile || {};
          const startDate = derived?.startDate || emp.startDate || emp.hireDate || todayIso;
          const probationMonths = derived?.probationMonths || DEFAULT_PROBATION_MONTHS;
          const probationEndDate = derived?.probationEndDate || addMonthsIso(startDate, probationMonths);
          const reviewDueDate = derived?.reviewDueDate || addDaysIso(probationEndDate, -REVIEW_LEAD_DAYS);
          const midProbationDueDate = derived?.midProbationDueDate || computeDefaultMidProbationDueDate(startDate, probationMonths);

          const nowTs = admin.firestore.Timestamp.now();
          let inviteSentAt = null;
          let inviteEmailError = '';

          if (sendInviteEmail) {
            const empEmail = employeeContactEmail(userData);
            const mailer = createMailTransporter(getGmailCredentials);
            const recipients = [empEmail, reviewerEmail].filter((e) => e && e.includes('@'));
            const uniqueRecipients = [...new Set(recipients)];
            if (uniqueRecipients.length === 0) {
              inviteEmailError = 'No valid email address found for employee or reviewer.';
            } else if (!mailer) {
              inviteEmailError = 'Email service (Gmail) is not configured.';
            } else {
              try {
                const isMid = stage === 'mid';
                const icsText = buildIcsEvent({
                  uid: `${isMid ? 'mid-probation' : 'probation-review'}-${targetUid}-${date}@countrylion.co.uk`,
                  summary: isMid
                    ? `Mid-Probation Check-In (3 Months) — ${userData.fullName || 'Employee'}`
                    : `Probation Review Meeting — ${userData.fullName || 'Employee'}`,
                  description: `${isMid ? '3-Month Mid-Probation Check-In' : 'Probation review meeting'} for ${userData.fullName || 'Employee'}.\nLocation: ${location}\nReviewer: ${reviewerName}${notes ? `\nNotes: ${notes}` : ''}`,
                  location,
                  startDate: date,
                  startTime: time,
                  durationMinutes: isMid ? 30 : 45,
                });
                await mailer.transporter.sendMail({
                  from: `"Country Lion HR" <${mailer.user}>`,
                  to: uniqueRecipients.join(', '),
                  subject: isMid
                    ? `Mid-Probation Check-In (3 Months) — ${userData.fullName || 'Employee'} (${formatUkDate(date)})`
                    : `Probation Review Meeting — ${userData.fullName || 'Employee'} (${formatUkDate(date)})`,
                  text: [
                    'Hello,',
                    '',
                    `${isMid ? 'A 3-month mid-probation check-in meeting' : 'A probation review meeting'} has been scheduled for ${userData.fullName || 'Employee'}:`,
                    `Date: ${formatUkDate(date)}`,
                    `Time: ${time}`,
                    `Location: ${location}`,
                    `Reviewer: ${reviewerName}`,
                    ...(notes ? [`Notes: ${notes}`] : []),
                    '',
                    'A calendar invite (.ics) is attached so you can add this straight to your calendar.',
                  ].join('\n'),
                  attachments: [
                    {
                      filename: isMid ? 'mid-probation-checkin.ics' : 'probation-review-meeting.ics',
                      content: icsText,
                      contentType: 'text/calendar; charset=utf-8; method=REQUEST',
                    },
                  ],
                });
                inviteSentAt = nowTs;
              } catch (err) {
                console.error('Probation meeting invite email failed:', err);
                inviteEmailError = err.message || 'Failed to send meeting invite email.';
              }
            }
          }

          const history = Array.isArray(existing?.history) ? [...existing.history] : [];
          if (stage === 'mid') {
            history.push({
              at: new Date().toISOString(),
              byName: actorName(session.profile),
              action: 'mid_checkin_scheduled',
              summary: `Scheduled 3-month mid-probation check-in for ${formatUkDate(date)} at ${time} (${location}) with ${reviewerName}${inviteSentAt ? ' · invite emailed' : ''}`,
            });

            const existingMid = existing?.midProbation && typeof existing.midProbation === 'object' ? existing.midProbation : {};
            const payload = {
              employeeUid: targetUid,
              employeeNameSnapshot: userData.fullName || userData.email || targetUid,
              departmentSnapshot: emp.department || '',
              jobRoleSnapshot: emp.jobRole || emp.jobTitle || '',
              startDate,
              probationMonths,
              probationEndDate,
              reviewDueDate,
              midProbationDueDate,
              status: existing?.status && existing.status !== 'passed' && existing.status !== 'failed' && existing.status !== 'exempt'
                ? existing.status
                : 'active',
              midProbation: {
                ...existingMid,
                date,
                time,
                location,
                reviewerUid,
                reviewerName,
                notes,
                inviteSentAt: inviteSentAt || existingMid.inviteSentAt || null,
                scheduledAt: nowTs,
                scheduledByUid: session.profile.uid,
                scheduledByName: actorName(session.profile),
                completedAt: null,
                completedDate: '',
              },
              history,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              updatedByUid: session.profile.uid,
              updatedByName: actorName(session.profile),
            };

            await db.collection(COLLECTION).doc(targetUid).set(payload, { merge: true });
            const updatedSnap = await db.collection(COLLECTION).doc(targetUid).get();
            const record = deriveProbationItem(targetUid, userData, updatedSnap.data() || {}, todayIso);

            res.status(200).json({
              ok: true,
              stage: 'mid',
              record,
              inviteSent: Boolean(inviteSentAt),
              inviteEmailError,
            });
            return;
          }

          const nextStatus = existing?.status === 'extended' ? 'extended' : 'meeting_scheduled';
          history.push({
            at: new Date().toISOString(),
            byName: actorName(session.profile),
            action: 'meeting_scheduled',
            summary: `Scheduled review meeting for ${formatUkDate(date)} at ${time} (${location}) with ${reviewerName}${inviteSentAt ? ' · invite emailed' : ''}`,
          });

          const payload = {
            employeeUid: targetUid,
            employeeNameSnapshot: userData.fullName || userData.email || targetUid,
            departmentSnapshot: emp.department || '',
            jobRoleSnapshot: emp.jobRole || emp.jobTitle || '',
            startDate,
            probationMonths,
            probationEndDate,
            reviewDueDate,
            midProbationDueDate,
            status: nextStatus,
            meeting: {
              date,
              time,
              location,
              reviewerUid,
              reviewerName,
              notes,
              inviteSentAt: inviteSentAt || existing?.meeting?.inviteSentAt || null,
              scheduledAt: nowTs,
              scheduledByUid: session.profile.uid,
              scheduledByName: actorName(session.profile),
            },
            history,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedByUid: session.profile.uid,
            updatedByName: actorName(session.profile),
          };

          await db.collection(COLLECTION).doc(targetUid).set(payload, { merge: true });
          const updatedSnap = await db.collection(COLLECTION).doc(targetUid).get();
          const record = deriveProbationItem(targetUid, userData, updatedSnap.data() || {}, todayIso);

          res.status(200).json({
            ok: true,
            stage: 'final',
            record,
            inviteSent: Boolean(inviteSentAt),
            inviteEmailError,
          });
          return;
        }

        // 6b. POST /mid-checkin — Record completion of the 3-month mid-probation check-in (+ optional summary letter)
        if (method === 'POST' && subPath === '/mid-checkin') {
          const targetUid = toTrimmedString(req.body?.uid);
          const outcome = toTrimmedString(req.body?.outcome).toLowerCase() === 'concerns' ? 'concerns' : 'on_track';
          const completedDate = isIsoDate(req.body?.completedDate) ? req.body.completedDate : todayIso;
          const summaryNotes = toTrimmedString(req.body?.summaryNotes);
          const supportActions = toTrimmedString(req.body?.supportActions);
          const generateDocument = req.body?.generateDocument !== false;
          const visibleToEmployee = req.body?.visibleToEmployee !== false;
          const sendEmail = Boolean(req.body?.sendEmail);
          const uploadSharePoint = Boolean(req.body?.uploadSharePoint);

          if (!targetUid || !summaryNotes) {
            res.status(400).json({ error: 'Employee uid and check-in summary notes are required.' });
            return;
          }

          const [userSnap, probSnap] = await Promise.all([
            db.collection('users').doc(targetUid).get(),
            db.collection(COLLECTION).doc(targetUid).get(),
          ]);
          if (!userSnap.exists) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
          }
          const userData = userSnap.data() || {};
          if (!(await canManageEmployeeProbation(session.profile, userData, todayIso))) {
            res.status(403).json({ error: 'You do not have permission to record mid-probation check-ins for this employee.' });
            return;
          }

          const existing = probSnap.exists ? probSnap.data() : null;
          const derived = deriveProbationItem(targetUid, userData, existing, todayIso);
          const emp = userData.employeeProfile || {};
          const startDate = derived?.startDate || emp.startDate || emp.hireDate || todayIso;
          const probationMonths = derived?.probationMonths || DEFAULT_PROBATION_MONTHS;
          const probationEndDate = derived?.probationEndDate || addMonthsIso(startDate, probationMonths);
          const reviewDueDate = derived?.reviewDueDate || addDaysIso(probationEndDate, -REVIEW_LEAD_DAYS);
          const midProbationDueDate = derived?.midProbationDueDate || computeDefaultMidProbationDueDate(startDate, probationMonths);

          const callerJobRole =
            toTrimmedString(session.profile?.employeeProfile?.jobRole || session.profile?.employeeProfile?.jobTitle)
            || 'Management · Country Lion (Northampton) Limited';
          const managerName = actorName(session.profile);
          const employeeName = userData.fullName || userData.email || targetUid;

          const existingDocs = Array.isArray(existing?.documents) ? [...existing.documents] : [];
          let createdDocSummary = null;
          let delivery = null;

          if (generateDocument) {
            const docId = `prob_mid_checkin_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
            const letterTitle = '3-Month Mid-Probation Check-In Summary';
            const fileNameBase = sanitizeFileSegment(`${employeeName} - ${letterTitle} - ${completedDate}`);
            const snapshot = {
              type: 'mid_checkin',
              employeeName,
              jobRole: emp.jobRole || emp.jobTitle || '',
              department: emp.department || '',
              startDate,
              probationEndDate,
              reviewDueDate,
              meetingDate: completedDate,
              decidedDate: completedDate,
              decidedByName: managerName,
              decidedByRole: callerJobRole,
              midOutcome: outcome,
              summaryNotes,
              supportActions,
            };

            const docEntry = {
              id: docId,
              type: 'mid_checkin',
              title: letterTitle,
              fileNameBase,
              createdAt: new Date().toISOString(),
              createdByUid: session.profile.uid,
              createdByName: managerName,
              visibleToEmployee,
              emailedToEmployeeAt: null,
              emailedToAddress: null,
              sharePointWebUrl: null,
              sharePointFolderPath: null,
              snapshot,
            };

            delivery = await deliverDocument({
              userData,
              docEntry,
              sendEmail,
              uploadSharePoint,
            });
            if (delivery.emailed) {
              docEntry.emailedToEmployeeAt = new Date().toISOString();
              docEntry.emailedToAddress = delivery.emailedTo;
            }
            if (delivery.sharePointUploaded) {
              docEntry.sharePointWebUrl = delivery.sharePointWebUrl;
              docEntry.sharePointFolderPath = delivery.sharePointFolderPath;
            }

            existingDocs.unshift(docEntry);
            createdDocSummary = {
              id: docEntry.id,
              type: docEntry.type,
              title: docEntry.title,
              visibleToEmployee: docEntry.visibleToEmployee,
              emailedToEmployeeAt: docEntry.emailedToEmployeeAt,
              sharePointWebUrl: docEntry.sharePointWebUrl,
            };
          }

          const history = Array.isArray(existing?.history) ? [...existing.history] : [];
          history.push({
            at: new Date().toISOString(),
            byName: managerName,
            action: 'mid_checkin_completed',
            summary: `Completed 3-month mid-probation check-in on ${formatUkDate(completedDate)} (${outcome === 'concerns' ? 'Concerns / support needed' : 'On track'})${createdDocSummary ? ' · summary letter generated' : ''}.`,
          });

          const existingMid = existing?.midProbation && typeof existing.midProbation === 'object' ? existing.midProbation : {};
          const nowTs = admin.firestore.Timestamp.now();
          const payload = {
            employeeUid: targetUid,
            employeeNameSnapshot: employeeName,
            departmentSnapshot: emp.department || '',
            jobRoleSnapshot: emp.jobRole || emp.jobTitle || '',
            startDate,
            probationMonths,
            probationEndDate,
            reviewDueDate,
            midProbationDueDate,
            status: existing?.status && existing.status !== 'passed' && existing.status !== 'failed' && existing.status !== 'exempt'
              ? existing.status
              : 'active',
            midProbation: {
              ...existingMid,
              completedAt: nowTs,
              completedDate,
              completedByUid: session.profile.uid,
              completedByName: managerName,
              outcome,
              summaryNotes,
              supportActions,
            },
            documents: existingDocs,
            history,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedByUid: session.profile.uid,
            updatedByName: managerName,
          };

          await db.collection(COLLECTION).doc(targetUid).set(payload, { merge: true });
          const updatedSnap = await db.collection(COLLECTION).doc(targetUid).get();
          const record = deriveProbationItem(targetUid, userData, updatedSnap.data() || {}, todayIso);

          res.status(200).json({
            ok: true,
            record,
            document: createdDocSummary,
            delivery,
          });
          return;
        }

        // 7. POST /outcome — Record Pass / Fail / Extend decision and generate official outcome document
        if (method === 'POST' && subPath === '/outcome') {
          const targetUid = toTrimmedString(req.body?.uid);
          const decision = toTrimmedString(req.body?.decision).toLowerCase();
          const summaryNotes = toTrimmedString(req.body?.summaryNotes);
          const reasonForOutcome = toTrimmedString(req.body?.reasonForOutcome);
          const improvementTargets = toTrimmedString(req.body?.improvementTargets);
          const extensionMonths = Number(req.body?.extensionMonths) || 0;
          const customNewEndDate = toTrimmedString(req.body?.newEndDate);
          const lastDayOfEmployment = toTrimmedString(req.body?.lastDayOfEmployment);
          const noticePeriodText = toTrimmedString(req.body?.noticePeriodText);
          const decidedDate = isIsoDate(req.body?.decidedDate) ? req.body.decidedDate : todayIso;
          const visibleToEmployee = req.body?.visibleToEmployee !== false;
          const sendEmail = Boolean(req.body?.sendEmail);
          const uploadSharePoint = Boolean(req.body?.uploadSharePoint);

          if (!targetUid || !['passed', 'failed', 'extended'].includes(decision)) {
            res.status(400).json({ error: 'Employee uid and decision (passed, failed, or extended) are required.' });
            return;
          }
          if ((decision === 'failed' || decision === 'extended') && !reasonForOutcome) {
            res.status(400).json({ error: 'Please provide a reason for this outcome so it is recorded on the letter.' });
            return;
          }

          const [userSnap, probSnap] = await Promise.all([
            db.collection('users').doc(targetUid).get(),
            db.collection(COLLECTION).doc(targetUid).get(),
          ]);
          if (!userSnap.exists) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
          }
          const userData = userSnap.data() || {};
          if (!(await canManageEmployeeProbation(session.profile, userData, todayIso))) {
            res.status(403).json({ error: 'You do not have permission to record probation outcomes for this employee.' });
            return;
          }

          const existing = probSnap.exists ? probSnap.data() : null;
          const derived = deriveProbationItem(targetUid, userData, existing, todayIso);
          const emp = userData.employeeProfile || {};
          const startDate = derived?.startDate || emp.startDate || emp.hireDate || todayIso;
          const probationMonths = derived?.probationMonths || DEFAULT_PROBATION_MONTHS;
          const previousEndDate = derived?.probationEndDate || addMonthsIso(startDate, probationMonths);

          let nextEndDate = previousEndDate;
          let nextReviewDueDate = derived?.reviewDueDate || addDaysIso(previousEndDate, -REVIEW_LEAD_DAYS);

          if (decision === 'extended') {
            if (isIsoDate(customNewEndDate)) {
              nextEndDate = customNewEndDate;
            } else {
              const monthsToAdd = extensionMonths > 0 ? extensionMonths : 3;
              nextEndDate = addMonthsIso(previousEndDate, monthsToAdd);
            }
            nextReviewDueDate = addDaysIso(nextEndDate, -REVIEW_LEAD_DAYS);
          }

          const callerJobRole =
            toTrimmedString(session.profile?.employeeProfile?.jobRole || session.profile?.employeeProfile?.jobTitle)
            || 'Management · Country Lion (Northampton) Limited';
          const managerName = actorName(session.profile);
          const employeeName = userData.fullName || userData.email || targetUid;

          const docId = `prob_${decision}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          const letterTitle =
            decision === 'passed'
              ? 'Probation Passed Confirmation Letter'
              : decision === 'extended'
                ? 'Probation Extension Letter'
                : 'Probation Unsuccessful Outcome Letter';
          const fileNameBase = sanitizeFileSegment(
            `${employeeName} - ${letterTitle} - ${decidedDate}`,
          );

          const snapshot = {
            type: decision,
            employeeName,
            jobRole: emp.jobRole || emp.jobTitle || '',
            department: emp.department || '',
            startDate,
            previousEndDate,
            probationEndDate: nextEndDate,
            newEndDate: decision === 'extended' ? nextEndDate : '',
            newReviewDueDate: decision === 'extended' ? nextReviewDueDate : '',
            extensionMonths: decision === 'extended' ? (extensionMonths || 3) : 0,
            meetingDate: existing?.meeting?.date || decidedDate,
            decidedDate,
            decidedByName: managerName,
            decidedByRole: callerJobRole,
            summaryNotes,
            reasonForOutcome,
            improvementTargets,
            lastDayOfEmployment: decision === 'failed' ? (lastDayOfEmployment || previousEndDate) : '',
            noticePeriodText: decision === 'failed' ? noticePeriodText : '',
          };

          const docEntry = {
            id: docId,
            type: decision,
            title: letterTitle,
            fileNameBase,
            createdAt: new Date().toISOString(),
            createdByUid: session.profile.uid,
            createdByName: managerName,
            visibleToEmployee,
            emailedToEmployeeAt: null,
            emailedToAddress: null,
            sharePointWebUrl: null,
            sharePointFolderPath: null,
            snapshot,
          };

          const delivery = await deliverDocument({
            userData,
            docEntry,
            sendEmail,
            uploadSharePoint,
          });

          if (delivery.emailed) {
            docEntry.emailedToEmployeeAt = new Date().toISOString();
            docEntry.emailedToAddress = delivery.emailedTo;
          }
          if (delivery.sharePointUploaded) {
            docEntry.sharePointWebUrl = delivery.sharePointWebUrl;
            docEntry.sharePointFolderPath = delivery.sharePointFolderPath;
          }

          const existingDocs = Array.isArray(existing?.documents) ? [...existing.documents] : [];
          existingDocs.unshift(docEntry);

          const history = Array.isArray(existing?.history) ? [...existing.history] : [];
          history.push({
            at: new Date().toISOString(),
            byName: managerName,
            action: `outcome_${decision}`,
            summary:
              decision === 'passed'
                ? `Probation PASSED — confirmation letter generated${delivery.emailed ? ' & emailed' : ''}${delivery.sharePointUploaded ? ' & saved to SharePoint' : ''}.`
                : decision === 'extended'
                  ? `Probation EXTENDED until ${formatUkDate(nextEndDate)} (next review due ${formatUkDate(nextReviewDueDate)}) — extension letter generated.`
                  : `Probation NOT PASSED — outcome letter generated (final day: ${formatUkDate(lastDayOfEmployment || previousEndDate)}).`,
          });

          const nowTs = admin.firestore.Timestamp.now();
          const updatePayload = {
            employeeUid: targetUid,
            employeeNameSnapshot: employeeName,
            departmentSnapshot: emp.department || '',
            jobRoleSnapshot: emp.jobRole || emp.jobTitle || '',
            startDate,
            probationMonths,
            probationEndDate: nextEndDate,
            reviewDueDate: nextReviewDueDate,
            status: decision,
            meeting: decision === 'extended' ? null : (existing?.meeting || null),
            outcome: {
              decision,
              decidedAt: nowTs,
              decidedDate,
              decidedByUid: session.profile.uid,
              decidedByName: managerName,
              decidedByRole: callerJobRole,
              summaryNotes,
              reasonForOutcome,
              improvementTargets,
              extensionMonths: decision === 'extended' ? (extensionMonths || 3) : 0,
              previousEndDate,
              newEndDate: decision === 'extended' ? nextEndDate : '',
              lastDayOfEmployment: decision === 'failed' ? (lastDayOfEmployment || previousEndDate) : '',
              noticePeriodText: decision === 'failed' ? noticePeriodText : '',
            },
            documents: existingDocs,
            history,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedByUid: session.profile.uid,
            updatedByName: managerName,
          };

          await db.collection(COLLECTION).doc(targetUid).set(updatePayload, { merge: true });
          const updatedSnap = await db.collection(COLLECTION).doc(targetUid).get();
          const record = deriveProbationItem(targetUid, userData, updatedSnap.data() || {}, todayIso);

          res.status(200).json({
            ok: true,
            record,
            document: {
              id: docEntry.id,
              type: docEntry.type,
              title: docEntry.title,
              visibleToEmployee: docEntry.visibleToEmployee,
              emailedToEmployeeAt: docEntry.emailedToEmployeeAt,
              sharePointWebUrl: docEntry.sharePointWebUrl,
            },
            delivery,
          });
          return;
        }

        // 8. POST /document/:uid/:docId/deliver — Resend email, upload to SharePoint, or toggle portal visibility
        const deliverMatch = subPath.match(/^\/document\/([^/]+)\/([^/]+)\/deliver$/);
        if (method === 'POST' && deliverMatch) {
          const targetUid = decodeURIComponent(deliverMatch[1]);
          const docId = decodeURIComponent(deliverMatch[2]);
          const sendEmail = Boolean(req.body?.sendEmail);
          const uploadSharePoint = Boolean(req.body?.uploadSharePoint);
          const hasVisibilityToggle = typeof req.body?.visibleToEmployee === 'boolean';

          const [userSnap, probSnap] = await Promise.all([
            db.collection('users').doc(targetUid).get(),
            db.collection(COLLECTION).doc(targetUid).get(),
          ]);
          if (!userSnap.exists || !probSnap.exists) {
            res.status(404).json({ error: 'Probation record not found.' });
            return;
          }
          const userData = userSnap.data() || {};
          if (!(await canManageEmployeeProbation(session.profile, userData, todayIso))) {
            res.status(403).json({ error: 'Permission denied.' });
            return;
          }

          const probData = probSnap.data() || {};
          const docs = Array.isArray(probData.documents) ? [...probData.documents] : [];
          const idx = docs.findIndex((d) => d.id === docId);
          if (idx < 0 || !docs[idx]?.snapshot) {
            res.status(404).json({ error: 'Probation document not found.' });
            return;
          }

          const docEntry = { ...docs[idx] };
          if (hasVisibilityToggle) {
            docEntry.visibleToEmployee = req.body.visibleToEmployee;
          }

          const delivery = await deliverDocument({
            userData,
            docEntry,
            sendEmail,
            uploadSharePoint,
          });

          if (delivery.emailed) {
            docEntry.emailedToEmployeeAt = new Date().toISOString();
            docEntry.emailedToAddress = delivery.emailedTo;
          }
          if (delivery.sharePointUploaded) {
            docEntry.sharePointWebUrl = delivery.sharePointWebUrl;
            docEntry.sharePointFolderPath = delivery.sharePointFolderPath;
          }

          docs[idx] = docEntry;
          const history = Array.isArray(probData.history) ? [...probData.history] : [];
          const actions = [];
          if (delivery.emailed) actions.push(`emailed to ${delivery.emailedTo}`);
          if (delivery.sharePointUploaded) actions.push('uploaded to SharePoint');
          if (hasVisibilityToggle) {
            actions.push(docEntry.visibleToEmployee ? 'made visible in employee portal' : 'hidden from employee portal');
          }
          if (actions.length > 0) {
            history.push({
              at: new Date().toISOString(),
              byName: actorName(session.profile),
              action: 'document_delivered',
              summary: `${docEntry.title}: ${actions.join(', ')}.`,
            });
          }

          await db.collection(COLLECTION).doc(targetUid).update({
            documents: docs,
            history,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedByUid: session.profile.uid,
            updatedByName: actorName(session.profile),
          });

          const updatedSnap = await db.collection(COLLECTION).doc(targetUid).get();
          const record = deriveProbationItem(targetUid, userData, updatedSnap.data() || {}, todayIso);
          res.status(200).json({ ok: true, record, delivery });
          return;
        }

        // 9. POST /manage — Start/re-open probation manually, update dates, or mark exempt
        if (method === 'POST' && subPath === '/manage') {
          const targetUid = toTrimmedString(req.body?.uid);
          const action = toTrimmedString(req.body?.action).toLowerCase(); // 'start' | 'exempt' | 'update_dates'
          if (!targetUid || !['start', 'exempt', 'update_dates'].includes(action)) {
            res.status(400).json({ error: 'uid and valid action (start, exempt, update_dates) are required.' });
            return;
          }

          const [userSnap, probSnap] = await Promise.all([
            db.collection('users').doc(targetUid).get(),
            db.collection(COLLECTION).doc(targetUid).get(),
          ]);
          if (!userSnap.exists) {
            res.status(404).json({ error: 'Employee not found.' });
            return;
          }
          const userData = userSnap.data() || {};
          if (!(await canManageEmployeeProbation(session.profile, userData, todayIso))) {
            res.status(403).json({ error: 'Permission denied.' });
            return;
          }

          const existing = probSnap.exists ? probSnap.data() : null;
          const emp = userData.employeeProfile || {};
          const managerName = actorName(session.profile);
          const history = Array.isArray(existing?.history) ? [...existing.history] : [];

          if (action === 'exempt') {
            const reason = toTrimmedString(req.body?.reason) || 'Marked exempt / already completed probation';
            const derived = deriveProbationItem(targetUid, userData, existing, todayIso);
            const startDate = derived?.startDate || emp.startDate || emp.hireDate || todayIso;
            const probationEndDate = derived?.probationEndDate || addMonthsIso(startDate, DEFAULT_PROBATION_MONTHS);
            history.push({
              at: new Date().toISOString(),
              byName: managerName,
              action: 'marked_exempt',
              summary: reason,
            });
            await db.collection(COLLECTION).doc(targetUid).set({
              employeeUid: targetUid,
              employeeNameSnapshot: userData.fullName || userData.email || targetUid,
              departmentSnapshot: emp.department || '',
              jobRoleSnapshot: emp.jobRole || emp.jobTitle || '',
              startDate,
              probationMonths: derived?.probationMonths || DEFAULT_PROBATION_MONTHS,
              probationEndDate,
              reviewDueDate: addDaysIso(probationEndDate, -REVIEW_LEAD_DAYS),
              status: 'exempt',
              exemptReason: reason,
              history,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              updatedByUid: session.profile.uid,
              updatedByName: managerName,
            }, { merge: true });
          } else {
            const startDate = isIsoDate(req.body?.startDate)
              ? req.body.startDate
              : (emp.startDate || emp.hireDate || todayIso);
            const probationMonths = Number(req.body?.probationMonths) > 0
              ? Number(req.body.probationMonths)
              : DEFAULT_PROBATION_MONTHS;
            const probationEndDate = isIsoDate(req.body?.probationEndDate)
              ? req.body.probationEndDate
              : addMonthsIso(startDate, probationMonths);
            const reviewDueDate = addDaysIso(probationEndDate, -REVIEW_LEAD_DAYS);
            const midProbationDueDate = isIsoDate(req.body?.midProbationDueDate)
              ? req.body.midProbationDueDate
              : computeDefaultMidProbationDueDate(startDate, probationMonths);

            history.push({
              at: new Date().toISOString(),
              byName: managerName,
              action,
              summary:
                action === 'start'
                  ? `Placed on ${probationMonths}-month probation (3-month check-in ${formatUkDate(midProbationDueDate)}, ends ${formatUkDate(probationEndDate)}, final review due ${formatUkDate(reviewDueDate)}).`
                  : `Updated probation dates (3-month check-in ${formatUkDate(midProbationDueDate)}, ends ${formatUkDate(probationEndDate)}, final review due ${formatUkDate(reviewDueDate)}).`,
            });

            await db.collection(COLLECTION).doc(targetUid).set({
              employeeUid: targetUid,
              employeeNameSnapshot: userData.fullName || userData.email || targetUid,
              departmentSnapshot: emp.department || '',
              jobRoleSnapshot: emp.jobRole || emp.jobTitle || '',
              startDate,
              probationMonths,
              probationEndDate,
              reviewDueDate,
              midProbationDueDate,
              status: existing?.meeting?.date && action === 'update_dates' ? 'meeting_scheduled' : 'active',
              ...(action === 'start' ? { meeting: null, midProbation: null, exemptReason: '' } : {}),
              history,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              updatedByUid: session.profile.uid,
              updatedByName: managerName,
            }, { merge: true });
          }

          const updatedSnap = await db.collection(COLLECTION).doc(targetUid).get();
          const record = deriveProbationItem(targetUid, userData, updatedSnap.data() || {}, todayIso);
          res.status(200).json({ ok: true, record });
          return;
        }

        res.status(404).json({ error: `Unknown probation endpoint: ${method} ${subPath}` });
      } catch (error) {
        console.error('probationApi failed:', method, subPath, error);
        res.status(500).json({ error: error.message || 'Probation request failed.' });
      }
    }),
  );

  return { probationApi };
}

module.exports = {
  COLLECTION,
  createProbationApi,
  runProbationReminders,
  deriveProbationItem,
  renderProbationLetterHtml,
  buildProbationLetterDocxBuffer,
};
