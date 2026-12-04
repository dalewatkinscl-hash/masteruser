'use strict';

/**
 * Aggregated HR Dashboard summary endpoint for the cross-portal HR Dashboard.
 * Mounted as `exports.getHrDashboardSummary` -> `/api/getHrDashboardSummary`.
 */

const {
  serializeCase,
  serializeTimestamp,
  canViewHrOnlyRecord,
  outcomePresetById,
} = require('./peopleCases');
const {
  APPRAISAL_CYCLE_MONTHS,
  DUE_SOON_DAYS,
  buildAppraisalSchedule,
  londonTodayIso,
} = require('./appraisals');
const {
  COLLECTION: PROBATION_COLLECTION,
  deriveProbationItem,
} = require('./probation');
const {
  UPCOMING_HIGHLIGHT_DAYS,
  formatIsoDate,
  getNextSpecialBirthday,
  getNextWorkAnniversary,
} = require('./milestones');

const EMPLOYEE_PORTAL_BASE = 'https://employee.countrylion.co.uk';
const OUT_OF_SCOPE_APPRAISAL_DEPARTMENTS = new Set([
  'director',
  'directors',
  'casual driver',
  'casual drivers',
]);
const OUT_OF_SCOPE_APPRAISAL_NAMES = new Set([
  'driver',
  'test driver',
  'test office',
]);
const OUT_OF_SCOPE_APPRAISAL_EMAILS = new Set([
  'driver@countrylion.co.uk',
  'testdriver@countrylion.co.uk',
  'testoffice@countrylion.co.uk',
]);
const PROBATION_URGENCY_RANK = {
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
const APPRAISAL_STATUS_RANK = {
  overdue: 0,
  due_soon: 1,
  missing: 2,
  current: 3,
};

function toTrimmedString(value) {
  return String(value || '').trim();
}

function toIsoDateOnly(value) {
  if (!value) return '';
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? '' : new Date(parsed).toISOString().slice(0, 10);
  }
  if (typeof value.toDate === 'function') {
    try {
      return value.toDate().toISOString().slice(0, 10);
    } catch {
      return '';
    }
  }
  if (typeof value._seconds === 'number') {
    return new Date(value._seconds * 1000).toISOString().slice(0, 10);
  }
  if (typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000).toISOString().slice(0, 10);
  }
  return '';
}

function addMonthsIsoDate(isoDate, months) {
  const key = toIsoDateOnly(isoDate);
  if (!key) return '';
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCMonth(date.getUTCMonth() + Number(months || 0));
  return date.toISOString().slice(0, 10);
}

function subtractDaysIso(isoDate, days) {
  const key = toIsoDateOnly(isoDate);
  if (!key) return '';
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d - days));
  return date.toISOString().slice(0, 10);
}

function isSeniorManagerRole(jobRole) {
  return toTrimmedString(jobRole).toLowerCase() === 'senior manager';
}

function isDirectorProfile(profile) {
  const ep = profile?.employeeProfile || {};
  const department = toTrimmedString(ep.department).toLowerCase();
  const jobRole = toTrimmedString(ep.jobRole).toLowerCase();
  return department === 'director' || department === 'directors' || jobRole === 'director';
}

function isAppraisalOutOfScopeEmployee({ department = '', fullName = '', email = '' } = {}) {
  if (OUT_OF_SCOPE_APPRAISAL_DEPARTMENTS.has(toTrimmedString(department).toLowerCase())) {
    return true;
  }
  const name = toTrimmedString(fullName).toLowerCase();
  const mail = toTrimmedString(email).toLowerCase();
  return OUT_OF_SCOPE_APPRAISAL_NAMES.has(name) || OUT_OF_SCOPE_APPRAISAL_EMAILS.has(mail);
}

function isVehicleAccidentCase(item = {}) {
  return (
    (item.processFamily || '') === 'vehicle_accident'
    || Boolean(item.vehiclesAccidentId)
    || Boolean(item.accidentFault)
    || Boolean(item.convertedFromAccidentAt)
    || (Number(item.accidentPenaltyPoints) || 0) > 0
    || (item.origin || '') === 'bump_card'
  );
}

function getAccidentPointsDate(caseItem = {}) {
  return toIsoDateOnly(
    caseItem.eventDate
    || caseItem.convertedFromAccidentAt
    || caseItem.closedAt
    || caseItem.openedAt
    || caseItem.createdAt,
  );
}

function getRecordedAccidentPoints(caseItem = {}) {
  const fault = String(caseItem.accidentFault || '').toLowerCase();
  if (fault === 'third_party' || fault === 'pending') return 0;
  const points = Number(caseItem.accidentPenaltyPoints) || 0;
  return points > 0 ? points : 0;
}

function activeAccidentPoints(caseItem = {}, todayIso) {
  const points = getRecordedAccidentPoints(caseItem);
  if (points < 1) return 0;
  const start = getAccidentPointsDate(caseItem);
  if (!start) return 0;
  const expiry = addMonthsIsoDate(start, 12);
  return expiry && expiry > todayIso ? points : 0;
}

function getNextBirthdayWithinWindow(employee, todayIso, windowDays) {
  const dobIso = toIsoDateOnly(employee?.employeeProfile?.dateOfBirth);
  if (!dobIso) return null;
  const [, monthStr, dayStr] = dobIso.split('-');
  const birthYear = Number(dobIso.slice(0, 4));
  const birthMonth = Number(monthStr) - 1;
  const birthDay = Number(dayStr);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const todayDate = new Date(Date.UTC(ty, tm - 1, td));

  let next = new Date(Date.UTC(ty, birthMonth, birthDay));
  if (next < todayDate) {
    next = new Date(Date.UTC(ty + 1, birthMonth, birthDay));
  }
  const daysUntil = Math.round((next - todayDate) / 86400000);
  if (daysUntil < 0 || daysUntil > windowDays) return null;
  const ageTurning = next.getUTCFullYear() - birthYear;
  return {
    dateIso: next.toISOString().slice(0, 10),
    daysUntil,
    ageTurning,
  };
}

function caseDateKey(item = {}) {
  return (
    toIsoDateOnly(item.eventDate)
    || toIsoDateOnly(item.openedAt)
    || toIsoDateOnly(item.createdAt)
    || toIsoDateOnly(item.closedAt)
    || ''
  );
}

function docTypeBucket(docType) {
  if (docType === 'file_note_for_improvement') return 'file_note_for_improvement';
  if (docType === 'return_to_work') return 'return_to_work';
  if (docType === 'warning' || docType === 'outcome') return 'warning';
  return 'other';
}

function docLabel(doc = {}) {
  const type = doc.documentType || '';
  if (type === 'file_note_for_improvement') return 'File note for improvement';
  if (type === 'return_to_work') return 'Return to work interview';
  if (type === 'warning') return doc.warningPresetLabel || 'Disciplinary warning';
  if (type === 'outcome') return doc.warningPresetLabel || 'Outcome letter';
  return doc.title || doc.fileName || 'Document awaiting signature';
}

function createHrDashboardSummaryApi({
  db,
  onRequest,
  withCors,
  getVerifiedSessionUser,
  getEffectivePortalRole,
  canViewAllEmployeeProfiles,
  canManageCases,
  canModerateSuggestions,
  setSharedSessionCookie,
  peopleCasesHelpers,
}) {
  const {
    grievanceSubjectUidsOf,
    ACTIVE_MEASURE_PRESETS,
    measureExpiresAt,
    isSupersededMeasure,
    isActiveDisciplinaryMeasure,
    measureGivenAt,
    measureReason,
    isActiveRestriction,
    restrictionMeasureFromCase,
  } = peopleCasesHelpers;

  function canAccessSummary(profile) {
    if (!profile) return false;
    if (profile.portalsAccess?.master_admin === 'admin') return true;
    const hrRole = getEffectivePortalRole(profile, 'hr_app');
    if (hrRole === 'manager' || hrRole === 'admin') return true;
    if (canViewAllEmployeeProfiles(profile, getEffectivePortalRole)) return true;
    if (canManageCases(profile, getEffectivePortalRole)) return true;
    if (canModerateSuggestions(profile)) return true;
    return false;
  }

  function canAccessAppraisalsSummary(profile) {
    if (canViewAllEmployeeProfiles(profile, getEffectivePortalRole)) return true;
    if (isDirectorProfile(profile)) return true;
    return isSeniorManagerRole(profile?.employeeProfile?.jobRole);
  }

  const getHrDashboardSummary = onRequest(
    { region: 'europe-west2' },
    withCors(async (req, res) => {
      if (req.method !== 'GET') {
        res.status(405).json({ error: 'Method not allowed.' });
        return;
      }

      const session = await getVerifiedSessionUser(req);
      if (!session) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      if (!canAccessSummary(session.profile)) {
        res.status(403).json({ error: 'HR or manager access required.' });
        return;
      }

      if (session.verified?.sessionCookie) {
        setSharedSessionCookie(res, session.verified.sessionCookie);
      }

      try {
        const profile = session.profile;
        const viewerUid = toTrimmedString(profile.uid);
        const todayIso = londonTodayIso();
        const hrRole = getEffectivePortalRole(profile, 'hr_app');
        const isHrOrAdmin = profile.portalsAccess?.master_admin === 'admin' || hrRole === 'manager' || hrRole === 'admin';

        const canCases = canManageCases(profile, getEffectivePortalRole);
        const canDirectory = canViewAllEmployeeProfiles(profile, getEffectivePortalRole);
        const canProbation = canDirectory || canCases;
        const canAppraisals = canAccessAppraisalsSummary(profile);
        const canSuggestions = canModerateSuggestions(profile);
        const canMilestones = canDirectory || isHrOrAdmin;

        const [
          usersSnap,
          casesSnap,
          pendingDocsSnap,
          requiresSigDocsSnap,
          probationSnap,
          appraisalsSnap,
          suggestionsSnap,
        ] = await Promise.all([
          db.collection('users').get(),
          canCases ? db.collection('disciplinary_cases').get() : Promise.resolve(null),
          canCases
            ? db.collection('disciplinary_documents').where('employeeSignStatus', '==', 'pending').get()
            : Promise.resolve(null),
          canCases
            ? db.collection('disciplinary_documents').where('requiresEmployeeSignature', '==', true).get()
            : Promise.resolve(null),
          canProbation ? db.collection(PROBATION_COLLECTION).get() : Promise.resolve(null),
          canAppraisals ? db.collection('appraisals').get() : Promise.resolve(null),
          canSuggestions
            ? db.collection('suggestions').where('status', '==', 'new').get()
            : Promise.resolve(null),
        ]);

        const usersByUid = new Map();
        const activeUsers = [];
        for (const doc of usersSnap.docs) {
          const data = { uid: doc.id, ...(doc.data() || {}) };
          usersByUid.set(doc.id, data);
          if (data.isActive !== false) {
            activeUsers.push(data);
          }
        }

        // --- Cases, Sanctions, Unsigned Docs, Driver Accidents ---
        let openCasesSection = { restricted: true };
        let activeSanctionsSection = { restricted: true };
        let unsignedDocsSection = { restricted: true };
        let driverAccidentsSection = { restricted: true };

        if (canCases && casesSnap) {
          const visibleCases = [];
          const visibleCasesById = new Map();

          for (const doc of casesSnap.docs) {
            const item = serializeCase(doc);
            if (viewerUid && grievanceSubjectUidsOf(item).includes(viewerUid)) continue;
            if (!canViewHrOnlyRecord(profile, item)) continue;
            visibleCases.push(item);
            visibleCasesById.set(item.id, item);
          }

          // 1) Open cases
          const byFamily = {
            disciplinary: 0,
            grievance: 0,
            return_to_work: 0,
            vehicle_accident: 0,
            record: 0,
            other: 0,
          };
          const openList = [];
          let attentionCount = 0;

          for (const item of visibleCases) {
            const isClosed = item.status === 'closed' || item.stage === 'closed';
            if (isClosed) continue;
            const fam = item.processFamily || 'disciplinary';
            if (fam === 'samsara_coaching') continue;
            if (fam in byFamily) byFamily[fam] += 1;
            else byFamily.other += 1;

            const needsAttention = (
              item.status === 'pending_employee'
              || Boolean(item.suspensionActive)
              || (item.slaDueAt && item.slaDueAt < todayIso)
              || item.stage === 'training_decision'
              || Boolean(item.hasBlockedSteps)
            );
            if (needsAttention) attentionCount += 1;

            openList.push({
              id: item.id,
              title: item.title || 'Untitled case',
              employeeUid: item.employeeUid || '',
              employeeName: item.employeeNameSnapshot || usersByUid.get(item.employeeUid)?.fullName || 'Unknown',
              processFamily: fam,
              stage: item.stage || '',
              status: item.status || 'open',
              slaDueAt: item.slaDueAt || '',
              dateKey: caseDateKey(item),
              needsAttention,
              url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/cases/${item.id}`,
            });
          }

          openList.sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || ''));
          openCasesSection = {
            restricted: false,
            total: openList.length,
            attentionCount,
            byFamily,
            items: openList.slice(0, 10),
          };

          // 2) Active sanctions (warnings + driving restrictions)
          const sanctionItems = [];
          const sanctionEmployees = new Set();
          let warningsCount = 0;
          let restrictionsCount = 0;

          for (const item of visibleCases) {
            if ((item.processFamily || 'disciplinary') !== 'disciplinary') continue;
            if (!item.employeeUid) continue;
            const emp = usersByUid.get(item.employeeUid);
            if (emp && emp.isActive === false) continue;

            const employeeName = emp?.fullName || item.employeeNameSnapshot || 'Unknown';

            if (ACTIVE_MEASURE_PRESETS.has(item.outcomePreset) && isActiveDisciplinaryMeasure(item, todayIso)) {
              const preset = outcomePresetById(item.outcomePreset);
              warningsCount += 1;
              sanctionEmployees.add(item.employeeUid);
              sanctionItems.push({
                caseId: item.id,
                employeeUid: item.employeeUid,
                employeeName,
                kind: 'warning',
                outcomePreset: item.outcomePreset,
                label: preset?.label || item.outcomePreset,
                reason: measureReason(item),
                givenAt: measureGivenAt(item),
                expiresAt: measureExpiresAt(item) || '',
                url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/cases/${item.id}`,
              });
            }

            if (isActiveRestriction(item, todayIso)) {
              const r = restrictionMeasureFromCase(item);
              restrictionsCount += 1;
              sanctionEmployees.add(item.employeeUid);
              sanctionItems.push({
                caseId: item.id,
                employeeUid: item.employeeUid,
                employeeName,
                kind: 'restriction',
                outcomePreset: 'restriction',
                label: r.measureType,
                reason: r.reason,
                givenAt: r.givenAt || '',
                expiresAt: r.expiresAt || '',
                url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/cases/${item.id}`,
              });
            }
          }

          sanctionItems.sort((a, b) => {
            if (a.expiresAt && b.expiresAt) return a.expiresAt.localeCompare(b.expiresAt);
            if (a.expiresAt) return -1;
            if (b.expiresAt) return 1;
            return (b.givenAt || '').localeCompare(a.givenAt || '');
          });

          activeSanctionsSection = {
            restricted: false,
            totalMeasures: sanctionItems.length,
            employeesCount: sanctionEmployees.size,
            warningsCount,
            restrictionsCount,
            items: sanctionItems.slice(0, 10),
          };

          // 3) Unsigned documents awaiting employee signature
          const docMap = new Map();
          for (const snap of [pendingDocsSnap, requiresSigDocsSnap]) {
            if (!snap) continue;
            for (const docSnap of snap.docs) {
              if (!docMap.has(docSnap.id)) {
                docMap.set(docSnap.id, { id: docSnap.id, ...(docSnap.data() || {}) });
              }
            }
          }

          const byType = {
            file_note_for_improvement: 0,
            return_to_work: 0,
            warning: 0,
            other: 0,
          };
          const unsignedItems = [];

          for (const docData of docMap.values()) {
            if (docData.employeeSignStatus === 'signed') continue;
            if (docData.employeeSignature?.signedAt) continue;
            if (docData.employeeSignStatus !== 'pending' && !docData.requiresEmployeeSignature) continue;
            if (docData.caseId && !visibleCasesById.has(docData.caseId)) continue;

            const parentCase = visibleCasesById.get(docData.caseId) || {};
            const emp = usersByUid.get(docData.employeeUid || parentCase.employeeUid);
            const bucket = docTypeBucket(docData.documentType);
            byType[bucket] += 1;

            const issuedIso = toIsoDateOnly(docData.issuedToEmployeeAt || docData.createdAt);
            unsignedItems.push({
              id: docData.id,
              caseId: docData.caseId || '',
              employeeUid: docData.employeeUid || parentCase.employeeUid || '',
              employeeName: emp?.fullName || parentCase.employeeNameSnapshot || 'Unknown',
              documentType: docData.documentType || 'other',
              label: docLabel(docData),
              fileName: docData.fileName || '',
              issuedAt: issuedIso,
              url: docData.caseId
                ? `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/cases/${docData.caseId}`
                : `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/cases`,
            });
          }

          unsignedItems.sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
          unsignedDocsSection = {
            restricted: false,
            total: unsignedItems.length,
            byType,
            items: unsignedItems.slice(0, 12),
          };

          // 4) Driver vehicle accidents
          const cutoff12m = addMonthsIsoDate(todayIso, -12);
          const accidentCases = visibleCases.filter(isVehicleAccidentCase);
          const driversWithPoints = new Set();
          let openAccidentsCount = 0;
          let totalLast12Months = 0;
          let totalActivePoints = 0;
          let awaitingBumpOrTriageCount = 0;
          const accidentItems = [];

          for (const item of accidentCases) {
            const isClosed = item.status === 'closed' || item.stage === 'closed';
            const pointsDate = getAccidentPointsDate(item);
            const activePts = activeAccidentPoints(item, todayIso);
            if (!isClosed) openAccidentsCount += 1;
            if (pointsDate && cutoff12m && pointsDate >= cutoff12m) totalLast12Months += 1;
            if (activePts > 0) {
              totalActivePoints += activePts;
              if (item.employeeUid) driversWithPoints.add(item.employeeUid);
            }
            if (
              !isClosed
              && (item.stage === 'recorded' || item.stage === 'triage' || item.stage === 'awaiting_bump')
            ) {
              awaitingBumpOrTriageCount += 1;
            }

            accidentItems.push({
              id: item.id,
              employeeUid: item.employeeUid || '',
              employeeName: item.employeeNameSnapshot || usersByUid.get(item.employeeUid)?.fullName || 'Unknown driver',
              vehicleReg: item.vehicleReg || '',
              eventDate: pointsDate,
              stage: item.stage || '',
              status: item.status || 'open',
              isClosed,
              fault: item.accidentFault || 'pending',
              penaltyPoints: Number(item.accidentPenaltyPoints) || 0,
              activePoints: activePts,
              url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/cases/${item.id}`,
            });
          }

          accidentItems.sort((a, b) => {
            if (a.isClosed !== b.isClosed) return a.isClosed ? 1 : -1;
            return (b.eventDate || '').localeCompare(a.eventDate || '');
          });

          driverAccidentsSection = {
            restricted: false,
            openCount: openAccidentsCount,
            totalAll: accidentCases.length,
            totalLast12Months,
            driversWithActivePoints: driversWithPoints.size,
            totalActivePoints,
            awaitingBumpOrTriageCount,
            items: accidentItems.slice(0, 10),
          };
        }

        // --- Probation ---
        let probationSection = { restricted: true };
        if (canProbation && probationSnap) {
          const probByUid = new Map();
          probationSnap.docs.forEach((doc) => probByUid.set(doc.id, doc.data() || {}));

          const activeItems = [];
          let overdueCount = 0;
          let reviewDueSoonCount = 0;
          let scheduledCount = 0;

          for (const userData of activeUsers) {
            const item = deriveProbationItem(userData.uid, userData, probByUid.get(userData.uid) || null, todayIso);
            if (!item || !item.isActive) continue;
            if (item.status === 'passed' || item.status === 'failed' || item.status === 'exempt') continue;

            if (item.urgency === 'overdue' || item.urgency === 'review_overdue' || item.urgency === 'mid_overdue') {
              overdueCount += 1;
            } else if (item.urgency === 'review_due_soon' || item.urgency === 'mid_due_soon') {
              reviewDueSoonCount += 1;
            } else if (item.urgency === 'scheduled' || item.urgency === 'mid_scheduled') {
              scheduledCount += 1;
            }

            activeItems.push({
              uid: item.uid,
              fullName: item.fullName,
              jobRole: item.jobRole || '',
              department: item.department || '',
              probationEndDate: item.probationEndDate || '',
              reviewDueDate: item.reviewDueDate || '',
              midProbationDueDate: item.midProbationDueDate || '',
              midProbationStatus: item.midProbation?.status || 'pending',
              daysUntilEnd: item.daysUntilEnd,
              daysUntilReviewDue: item.daysUntilReviewDue,
              daysUntilMidProbationDue: item.daysUntilMidProbationDue,
              progressPercent: item.progressPercent,
              urgency: item.urgency,
              status: item.status,
              url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/probation`,
            });
          }

          activeItems.sort((a, b) => {
            const rankDiff = (PROBATION_URGENCY_RANK[a.urgency] ?? 9) - (PROBATION_URGENCY_RANK[b.urgency] ?? 9);
            if (rankDiff !== 0) return rankDiff;
            const aDays = a.daysUntilEnd ?? 9999;
            const bDays = b.daysUntilEnd ?? 9999;
            if (aDays !== bDays) return aDays - bDays;
            return (a.fullName || '').localeCompare(b.fullName || '');
          });

          probationSection = {
            restricted: false,
            activeCount: activeItems.length,
            overdueCount,
            reviewDueSoonCount,
            scheduledCount,
            items: activeItems.slice(0, 10),
          };
        }

        // --- Appraisals ---
        let appraisalsSection = { restricted: true };
        if (canAppraisals && appraisalsSnap) {
          const latestByUid = new Map();
          appraisalsSnap.docs.forEach((doc) => {
            const data = doc.data() || {};
            const uid = toTrimmedString(data.employeeUid);
            const appraisalDate = toIsoDateOnly(data.appraisalDate);
            if (!uid || !appraisalDate) return;
            const createdIso = serializeTimestamp(data.createdAt) || '';
            const current = latestByUid.get(uid);
            const isLater = appraisalDate > (current?.appraisalDate || '');
            const isSameNewer = appraisalDate === current?.appraisalDate && createdIso > (current?.createdAt || '');
            if (!current || isLater || isSameNewer) {
              latestByUid.set(uid, {
                appraisalDate,
                nextDueDate: toIsoDateOnly(data.nextDueDate),
                createdAt: createdIso,
              });
            }
          });

          const isAppraisalAdmin = profile.portalsAccess?.master_admin === 'admin' || hrRole === 'admin';
          const canSeeMainList = canDirectory;
          const upcomingRows = [];
          let overdueCount = 0;
          let dueSoonCount = 0;
          let missingCount = 0;

          for (const userData of activeUsers) {
            const ep = userData.employeeProfile || {};
            const department = toTrimmedString(ep.department);
            const jobRole = toTrimmedString(ep.jobRole);
            if (isAppraisalOutOfScopeEmployee({ department, fullName: userData.fullName, email: userData.email })) {
              continue;
            }
            const senior = isSeniorManagerRole(jobRole);
            if (senior) {
              const allowedSenior = (viewerUid && viewerUid === userData.uid) || isAppraisalAdmin || isDirectorProfile(profile);
              if (!allowedSenior) continue;
            } else if (!canSeeMainList) {
              continue;
            }

            const schedule = buildAppraisalSchedule({
              lastAppraisalDate: ep.lastAppraisalDate,
              startDate: ep.startDate,
              latestRecord: latestByUid.get(userData.uid) || null,
              today: todayIso,
            });

            if (schedule.status === 'overdue') overdueCount += 1;
            else if (schedule.status === 'due_soon') dueSoonCount += 1;
            else if (schedule.status === 'missing') missingCount += 1;

            if (schedule.status === 'overdue' || schedule.status === 'due_soon') {
              upcomingRows.push({
                uid: userData.uid,
                fullName: userData.fullName || userData.email || 'Unknown',
                jobRole,
                department,
                status: schedule.status,
                lastAppraisalDate: schedule.lastAppraisalDate || '',
                nextDueDate: schedule.nextDueDate || '',
                daysUntilDue: schedule.daysUntilDue,
                url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/appraisals`,
              });
            }
          }

          upcomingRows.sort((a, b) => {
            const rankDiff = (APPRAISAL_STATUS_RANK[a.status] ?? 9) - (APPRAISAL_STATUS_RANK[b.status] ?? 9);
            if (rankDiff !== 0) return rankDiff;
            const ad = a.daysUntilDue ?? 9999;
            const bd = b.daysUntilDue ?? 9999;
            if (ad !== bd) return ad - bd;
            return (a.fullName || '').localeCompare(b.fullName || '');
          });

          appraisalsSection = {
            restricted: false,
            cycleMonths: APPRAISAL_CYCLE_MONTHS,
            dueSoonDays: DUE_SOON_DAYS,
            overdueCount,
            dueSoonCount,
            missingCount,
            upcomingTotal: overdueCount + dueSoonCount,
            items: upcomingRows.slice(0, 10),
          };
        }

        // --- Milestones (next 30 days: service anniversaries + special birthdays + regular birthdays) ---
        let milestonesSection = { restricted: true };
        if (canMilestones) {
          const specialItems = [];
          const regularBirthdays = [];
          let serviceCount = 0;
          let specialBirthdayCount = 0;

          for (const emp of activeUsers) {
            const department = emp.employeeProfile?.department || '';
            const fullName = emp.fullName || emp.email || 'Unknown';

            const anniv = getNextWorkAnniversary(emp);
            if (anniv && anniv.daysUntil >= 0 && anniv.daysUntil <= UPCOMING_HIGHLIGHT_DAYS) {
              serviceCount += 1;
              specialItems.push({
                uid: emp.uid,
                fullName,
                department,
                kind: 'service',
                label: `${anniv.yearsServed} years service`,
                dateIso: formatIsoDate(anniv.date),
                daysUntil: anniv.daysUntil,
                url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/employees/${emp.uid}`,
              });
            }

            const specialBday = getNextSpecialBirthday(emp);
            const isSpecialBirthdayWithinWindow = (
              specialBday && specialBday.daysUntil >= 0 && specialBday.daysUntil <= UPCOMING_HIGHLIGHT_DAYS
            );
            if (isSpecialBirthdayWithinWindow) {
              specialBirthdayCount += 1;
              specialItems.push({
                uid: emp.uid,
                fullName,
                department,
                kind: 'special_birthday',
                label: `${specialBday.milestoneAge}th birthday`,
                dateIso: formatIsoDate(specialBday.date),
                daysUntil: specialBday.daysUntil,
                url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/employees/${emp.uid}`,
              });
            } else {
              const regularBday = getNextBirthdayWithinWindow(emp, todayIso, UPCOMING_HIGHLIGHT_DAYS);
              if (regularBday) {
                regularBirthdays.push({
                  uid: emp.uid,
                  fullName,
                  department,
                  kind: 'birthday',
                  label: 'Birthday',
                  dateIso: regularBday.dateIso,
                  daysUntil: regularBday.daysUntil,
                  url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/employees/${emp.uid}`,
                });
              }
            }
          }

          specialItems.sort((a, b) => a.daysUntil - b.daysUntil || a.fullName.localeCompare(b.fullName));
          regularBirthdays.sort((a, b) => a.daysUntil - b.daysUntil || a.fullName.localeCompare(b.fullName));

          milestonesSection = {
            restricted: false,
            windowDays: UPCOMING_HIGHLIGHT_DAYS,
            totalSpecial: specialItems.length,
            serviceCount,
            specialBirthdayCount,
            allBirthdaysCount: specialBirthdayCount + regularBirthdays.length,
            items: specialItems,
            regularBirthdays,
          };
        }

        // --- Suggestion Box (new unreviewed items) ---
        let suggestionsSection = { restricted: true };
        if (canSuggestions && suggestionsSnap) {
          const items = suggestionsSnap.docs
            .map((doc) => {
              const data = doc.data() || {};
              const createdAt = data.createdAt?.toDate?.()?.toISOString?.() || null;
              return {
                id: doc.id,
                title: data.title || 'Untitled suggestion',
                category: data.category || 'other',
                status: data.status || 'new',
                isAnonymous: Boolean(data.isAnonymous),
                authorName: data.isAnonymous ? 'Anonymous' : (data.authorName || 'Colleague'),
                createdAt,
                url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hub/suggestions`,
              };
            })
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

          suggestionsSection = {
            restricted: false,
            newCount: items.length,
            items: items.slice(0, 8),
          };
        }

        // --- New starters fallback (from User Management profiles) ---
        const recentCutoff = subtractDaysIso(todayIso, 30);
        const onboardingRoles = new Set(['candidate', 'new_starter', 'trainee']);
        const fallbackItems = [];
        let activeOnboardingCount = 0;
        let recentStartersCount = 0;

        for (const emp of activeUsers) {
          const mentorRole = toTrimmedString(emp.portalsAccess?.mentoring_app || emp.portalsAccess?.mentor).toLowerCase();
          const startDate = toIsoDateOnly(emp.employeeProfile?.startDate);
          const isOnboardingRole = onboardingRoles.has(mentorRole);
          const isRecentStarter = Boolean(startDate && recentCutoff && startDate >= recentCutoff && startDate <= todayIso);
          if (!isOnboardingRole && !isRecentStarter) continue;
          if (isOnboardingRole) activeOnboardingCount += 1;
          if (isRecentStarter) recentStartersCount += 1;

          fallbackItems.push({
            uid: emp.uid,
            fullName: emp.fullName || emp.email || 'Unknown',
            role: mentorRole ? mentorRole.replace(/_/g, ' ') : 'new starter',
            department: emp.employeeProfile?.department || '',
            jobRole: emp.employeeProfile?.jobRole || '',
            startDate,
            redFlag: false,
            url: `${EMPLOYEE_PORTAL_BASE}/dashboard/hr/employees/${emp.uid}`,
          });
        }

        fallbackItems.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '') || a.fullName.localeCompare(b.fullName));

        res.status(200).json({
          ok: true,
          generatedAt: new Date().toISOString(),
          today: todayIso,
          activeEmployeesCount: activeUsers.length,
          openCases: openCasesSection,
          activeSanctions: activeSanctionsSection,
          unsignedDocs: unsignedDocsSection,
          driverAccidents: driverAccidentsSection,
          probation: probationSection,
          appraisals: appraisalsSection,
          milestones: milestonesSection,
          suggestions: suggestionsSection,
          newStartersFallback: {
            activeOnboardingCount,
            recentStartersCount,
            total: fallbackItems.length,
            items: fallbackItems.slice(0, 12),
          },
        });
      } catch (error) {
        console.error('getHrDashboardSummary failed:', error);
        res.status(500).json({ error: 'Failed to build HR dashboard summary.' });
      }
    }),
  );

  return { getHrDashboardSummary };
}

module.exports = {
  createHrDashboardSummaryApi,
};
