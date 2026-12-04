import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { canAccessHrDirectory } from '../utils/employeeProfile';
import {
  addDaysIso,
  addMonthsIso,
  deliverProbationDocument,
  fetchProbationList,
  formatUkDate,
  manageProbationRecord,
  probationCalendarUrl,
  probationDocumentUrl,
  recordMidProbationCheckIn,
  recordProbationOutcome,
  scheduleProbationMeeting,
} from '../utils/probation';

function computeDefaultMidDateClient(startDate, probationMonths) {
  if (!startDate) return '';
  const m = Number(probationMonths) > 0 ? Number(probationMonths) : 6;
  return m >= 4 ? addMonthsIso(startDate, 3) : addMonthsIso(startDate, Math.max(1, Math.floor(m / 2)));
}

function urgencyBadgeInfo(item) {
  if (item.status === 'passed') {
    return { label: 'Passed', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' };
  }
  if (item.status === 'failed') {
    return { label: 'Not Passed', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35' };
  }
  if (item.status === 'exempt') {
    return { label: 'Exempt', cls: 'bg-cl-surface text-cl-muted border-cl-border' };
  }
  if (item.urgency === 'overdue') {
    const days = Math.abs(Number(item.daysUntilEnd) || 0);
    return {
      label: `Probation Overdue (${days}d)`,
      cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    };
  }
  if (item.urgency === 'review_overdue') {
    return {
      label: item.meeting?.date ? 'Meeting Date Passed — Record Outcome' : 'Final Review Overdue',
      cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    };
  }
  if (item.urgency === 'mid_overdue') {
    return {
      label: item.midProbation?.date ? '3-Month Check-In Date Passed' : '3-Month Check-In Overdue',
      cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    };
  }
  if (item.urgency === 'review_due_soon') {
    const d = Number(item.daysUntilReviewDue);
    return {
      label: d === 0 ? 'Final Review Due Today' : `Final Review Due in ${d}d`,
      cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    };
  }
  if (item.urgency === 'mid_due_soon') {
    const d = Number(item.daysUntilMidProbationDue);
    return {
      label: d === 0 ? '3-Month Check-In Due Today' : `3-Month Check-In in ${d}d`,
      cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    };
  }
  if (item.urgency === 'scheduled' && item.meeting?.date) {
    return {
      label: `Final Review: ${formatUkDate(item.meeting.date)}${item.meeting.time ? ` ${item.meeting.time}` : ''}`,
      cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
    };
  }
  if (item.urgency === 'mid_scheduled' && item.midProbation?.date) {
    return {
      label: `3-Month Check-In: ${formatUkDate(item.midProbation.date)}${item.midProbation.time ? ` ${item.midProbation.time}` : ''}`,
      cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
    };
  }
  if (item.status === 'extended') {
    return { label: 'Extended', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' };
  }
  return { label: 'On Track', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35' };
}

function progressBarClass(item) {
  if (item.status === 'passed') return 'bg-emerald-500';
  if (item.status === 'failed') return 'bg-rose-500';
  if (['overdue', 'review_overdue', 'mid_overdue'].includes(item.urgency)) return 'bg-rose-500';
  if (['review_due_soon', 'mid_due_soon'].includes(item.urgency) || item.status === 'extended') return 'bg-amber-500';
  if (['scheduled', 'mid_scheduled'].includes(item.urgency)) return 'bg-indigo-500';
  return 'bg-sky-500';
}

export default function ProbationDashboard() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const canDirectory = canAccessHrDirectory(user);

  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState(null);

  const [today, setToday] = useState('');
  const [scope, setScope] = useState('all');
  const [sharePointConfigured, setSharePointConfigured] = useState(false);
  const [summary, setSummary] = useState({
    onProbation: 0,
    needsAttention: 0,
    meetingScheduled: 0,
    extended: 0,
    passed: 0,
    failed: 0,
    exempt: 0,
  });
  const [records, setRecords] = useState([]);
  const [eligibleToAdd, setEligibleToAdd] = useState([]);
  const [reviewerOptions, setReviewerOptions] = useState([]);

  const [activeFilter, setActiveFilter] = useState('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDocs, setExpandedDocs] = useState({});
  const [expandedHistory, setExpandedHistory] = useState({});
  const [busyAction, setBusyAction] = useState('');

  // Modal states
  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [scheduleStage, setScheduleStage] = useState('final'); // 'mid' | 'final'
  const [scheduleForm, setScheduleForm] = useState({
    date: '',
    time: '10:00',
    location: 'Depot Office',
    reviewerUid: '',
    notes: '',
    sendInviteEmail: true,
  });
  const [scheduleSaved, setScheduleSaved] = useState(null);

  const [midCheckInTarget, setMidCheckInTarget] = useState(null);
  const [midCheckInForm, setMidCheckInForm] = useState({
    completedDate: '',
    outcome: 'on_track',
    summaryNotes: '',
    supportActions: '',
    generateDocument: true,
    visibleToEmployee: true,
    sendEmail: false,
    uploadSharePoint: false,
  });
  const [midCheckInResult, setMidCheckInResult] = useState(null);

  const [outcomeTarget, setOutcomeTarget] = useState(null);
  const [outcomeForm, setOutcomeForm] = useState({
    decision: 'passed',
    decidedDate: '',
    summaryNotes: '',
    reasonForOutcome: '',
    improvementTargets: '',
    extensionMonths: 3,
    useCustomEndDate: false,
    newEndDate: '',
    lastDayOfEmployment: '',
    noticePeriodText: '1 week contractual / statutory notice',
    visibleToEmployee: true,
    sendEmail: false,
    uploadSharePoint: false,
  });
  const [outcomeResult, setOutcomeResult] = useState(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    uid: '',
    startDate: '',
    probationMonths: 6,
  });

  const [manageTarget, setManageTarget] = useState(null);
  const [manageMode, setManageMode] = useState('update_dates'); // 'update_dates' | 'exempt'
  const [manageForm, setManageForm] = useState({
    startDate: '',
    probationMonths: 6,
    midProbationDueDate: '',
    probationEndDate: '',
    reason: '',
  });

  const loadData = async () => {
    setLoading(true);
    setError('');
    setAccessDenied(false);
    try {
      const data = await fetchProbationList();
      setToday(data.today || '');
      setScope(data.scope || 'all');
      setSharePointConfigured(Boolean(data.sharePointConfigured));
      setSummary(data.summary || {});
      setRecords(Array.isArray(data.records) ? data.records : []);
      setEligibleToAdd(Array.isArray(data.eligibleToAdd) ? data.eligibleToAdd : []);
      setReviewerOptions(Array.isArray(data.reviewerOptions) ? data.reviewerOptions : []);

      const targetEmp = searchParams.get('employee');
      if (targetEmp) {
        const match = (data.records || []).find((r) => r.uid === targetEmp);
        if (match) {
          setActiveFilter('all');
          setSearchQuery(match.fullName || targetEmp);
          setExpandedDocs((prev) => ({ ...prev, [match.uid]: true }));
        }
      }
    } catch (err) {
      if (/403|access required/i.test(err.message)) {
        setAccessDenied(true);
      } else {
        setError(err.message || 'Failed to load probation records.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mergeUpdatedRecord = (updated) => {
    if (!updated?.uid) return;
    setRecords((prev) => {
      const exists = prev.some((r) => r.uid === updated.uid);
      const next = exists
        ? prev.map((r) => (r.uid === updated.uid ? updated : r))
        : [updated, ...prev];
      const openStatuses = new Set(['active', 'meeting_scheduled', 'extended']);
      setSummary({
        onProbation: next.filter((r) => openStatuses.has(r.status)).length,
        needsAttention: next.filter((r) =>
          ['overdue', 'review_overdue', 'mid_overdue', 'review_due_soon', 'mid_due_soon'].includes(r.urgency),
        ).length,
        meetingScheduled: next.filter((r) => ['scheduled', 'mid_scheduled'].includes(r.urgency)).length,
        midCheckInDue: next.filter((r) =>
          openStatuses.has(r.status) && ['overdue', 'due_soon'].includes(r.midProbationUrgency),
        ).length,
        extended: next.filter((r) => r.status === 'extended').length,
        passed: next.filter((r) => r.status === 'passed').length,
        failed: next.filter((r) => r.status === 'failed').length,
        exempt: next.filter((r) => r.status === 'exempt').length,
      });
      return next;
    });
  };

  const openScheduleModal = (item, stage = 'final') => {
    const cleanStage = stage === 'mid' ? 'mid' : 'final';
    setScheduleTarget(item);
    setScheduleStage(cleanStage);
    setScheduleSaved(null);
    if (cleanStage === 'mid') {
      setScheduleForm({
        date: item.midProbation?.date || item.midProbationDueDate || today || '',
        time: item.midProbation?.time || '10:00',
        location: item.midProbation?.location || 'Depot Office',
        reviewerUid: item.midProbation?.reviewerUid || item.lineManagerId || user?.uid || '',
        notes: item.midProbation?.notes || '',
        sendInviteEmail: true,
      });
    } else {
      setScheduleForm({
        date: item.meeting?.date || item.reviewDueDate || today || '',
        time: item.meeting?.time || '10:00',
        location: item.meeting?.location || 'Depot Office',
        reviewerUid: item.meeting?.reviewerUid || item.lineManagerId || user?.uid || '',
        notes: item.meeting?.notes || '',
        sendInviteEmail: true,
      });
    }
  };

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    setBusyAction(`schedule_${scheduleTarget.uid}`);
    setError('');
    try {
      const reviewer = reviewerOptions.find((r) => r.uid === scheduleForm.reviewerUid);
      const resp = await scheduleProbationMeeting({
        uid: scheduleTarget.uid,
        stage: scheduleStage,
        date: scheduleForm.date,
        time: scheduleForm.time,
        location: scheduleForm.location,
        reviewerUid: scheduleForm.reviewerUid,
        reviewerName: reviewer?.fullName || '',
        notes: scheduleForm.notes,
        sendInviteEmail: scheduleForm.sendInviteEmail,
      });
      if (resp.record) mergeUpdatedRecord(resp.record);
      setScheduleSaved({
        stage: scheduleStage,
        record: resp.record,
        inviteSent: resp.inviteSent,
        inviteEmailError: resp.inviteEmailError,
      });
      setBanner({
        tone: 'success',
        text: `${scheduleStage === 'mid' ? '3-month mid-probation check-in' : 'Review meeting'} scheduled for ${scheduleTarget.fullName} on ${formatUkDate(scheduleForm.date)}${resp.inviteSent ? ' (calendar invite emailed)' : ''}.`,
      });
    } catch (err) {
      setError(err.message || 'Failed to schedule review meeting.');
    } finally {
      setBusyAction('');
    }
  };

  const openMidCheckInModal = (item) => {
    setMidCheckInTarget(item);
    setMidCheckInResult(null);
    setMidCheckInForm({
      completedDate: item.midProbation?.date || today || new Date().toISOString().slice(0, 10),
      outcome: 'on_track',
      summaryNotes: '',
      supportActions: '',
      generateDocument: true,
      visibleToEmployee: true,
      sendEmail: false,
      uploadSharePoint: Boolean(sharePointConfigured),
    });
  };

  const handleMidCheckInSubmit = async (e) => {
    e.preventDefault();
    if (!midCheckInTarget) return;
    setBusyAction(`mid_${midCheckInTarget.uid}`);
    setError('');
    try {
      const resp = await recordMidProbationCheckIn({
        uid: midCheckInTarget.uid,
        completedDate: midCheckInForm.completedDate,
        outcome: midCheckInForm.outcome,
        summaryNotes: midCheckInForm.summaryNotes,
        supportActions: midCheckInForm.supportActions,
        generateDocument: midCheckInForm.generateDocument,
        visibleToEmployee: midCheckInForm.visibleToEmployee,
        sendEmail: midCheckInForm.sendEmail,
        uploadSharePoint: midCheckInForm.uploadSharePoint,
      });
      if (resp.record) {
        mergeUpdatedRecord(resp.record);
        if (resp.document) {
          setExpandedDocs((prev) => ({ ...prev, [resp.record.uid]: true }));
        }
      }
      setMidCheckInResult(resp);
      setBanner({
        tone: 'success',
        text: `3-month mid-probation check-in recorded for ${midCheckInTarget.fullName}${resp.document ? ' with summary letter' : ''}.`,
      });
    } catch (err) {
      setError(err.message || 'Failed to record mid-probation check-in.');
    } finally {
      setBusyAction('');
    }
  };

  const openOutcomeModal = (item, initialDecision = 'passed') => {
    setOutcomeTarget(item);
    setOutcomeResult(null);
    setOutcomeForm({
      decision: initialDecision,
      decidedDate: today || new Date().toISOString().slice(0, 10),
      summaryNotes: '',
      reasonForOutcome: '',
      improvementTargets: '',
      extensionMonths: 3,
      useCustomEndDate: false,
      newEndDate: addMonthsIso(item.probationEndDate, 3),
      lastDayOfEmployment: item.probationEndDate || today || '',
      noticePeriodText: '1 week contractual / statutory notice',
      visibleToEmployee: initialDecision !== 'failed',
      sendEmail: false,
      uploadSharePoint: Boolean(sharePointConfigured),
    });
  };

  const handleOutcomeDecisionSwitch = (decision) => {
    setOutcomeForm((prev) => ({
      ...prev,
      decision,
      visibleToEmployee: decision !== 'failed',
    }));
  };

  const computedExtendedEndDate = useMemo(() => {
    if (!outcomeTarget) return '';
    if (outcomeForm.useCustomEndDate && outcomeForm.newEndDate) return outcomeForm.newEndDate;
    return addMonthsIso(outcomeTarget.probationEndDate, outcomeForm.extensionMonths || 3);
  }, [outcomeTarget, outcomeForm.useCustomEndDate, outcomeForm.newEndDate, outcomeForm.extensionMonths]);

  const handleOutcomeSubmit = async (e) => {
    e.preventDefault();
    if (!outcomeTarget) return;
    setBusyAction(`outcome_${outcomeTarget.uid}`);
    setError('');
    try {
      const resp = await recordProbationOutcome({
        uid: outcomeTarget.uid,
        decision: outcomeForm.decision,
        decidedDate: outcomeForm.decidedDate,
        summaryNotes: outcomeForm.summaryNotes,
        reasonForOutcome: outcomeForm.reasonForOutcome,
        improvementTargets: outcomeForm.improvementTargets,
        extensionMonths: outcomeForm.extensionMonths,
        newEndDate: outcomeForm.useCustomEndDate ? outcomeForm.newEndDate : '',
        lastDayOfEmployment: outcomeForm.lastDayOfEmployment,
        noticePeriodText: outcomeForm.noticePeriodText,
        visibleToEmployee: outcomeForm.visibleToEmployee,
        sendEmail: outcomeForm.sendEmail,
        uploadSharePoint: outcomeForm.uploadSharePoint,
      });
      if (resp.record) {
        mergeUpdatedRecord(resp.record);
        setExpandedDocs((prev) => ({ ...prev, [resp.record.uid]: true }));
      }
      setOutcomeResult(resp);
      setBanner({
        tone: 'success',
        text: `Recorded probation outcome (${outcomeForm.decision.toUpperCase()}) for ${outcomeTarget.fullName} and generated the official letter.`,
      });
    } catch (err) {
      setError(err.message || 'Failed to record outcome.');
    } finally {
      setBusyAction('');
    }
  };

  const handleDeliverDoc = async (item, docItem, options) => {
    setBusyAction(`doc_${docItem.id}`);
    setError('');
    try {
      const resp = await deliverProbationDocument(item.uid, docItem.id, options);
      if (resp.record) mergeUpdatedRecord(resp.record);
      const msgs = [];
      if (resp.delivery?.emailed) msgs.push(`Emailed to ${resp.delivery.emailedTo}`);
      if (resp.delivery?.emailError) msgs.push(`Email warning: ${resp.delivery.emailError}`);
      if (resp.delivery?.sharePointUploaded) msgs.push('Uploaded to SharePoint');
      if (resp.delivery?.sharePointError) msgs.push(`SharePoint warning: ${resp.delivery.sharePointError}`);
      if (typeof options.visibleToEmployee === 'boolean') {
        msgs.push(options.visibleToEmployee ? 'Now visible to employee in portal' : 'Hidden from employee portal');
      }
      if (msgs.length > 0) {
        setBanner({
          tone: resp.delivery?.emailError || resp.delivery?.sharePointError ? 'warning' : 'success',
          text: msgs.join(' · '),
        });
      }
    } catch (err) {
      setError(err.message || 'Document action failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!addForm.uid) return;
    setBusyAction('add_employee');
    setError('');
    try {
      const resp = await manageProbationRecord({
        uid: addForm.uid,
        action: 'start',
        startDate: addForm.startDate,
        probationMonths: Number(addForm.probationMonths) || 6,
      });
      if (resp.record) mergeUpdatedRecord(resp.record);
      setEligibleToAdd((prev) => prev.filter((emp) => emp.uid !== addForm.uid));
      setAddModalOpen(false);
      setActiveFilter('active');
      setBanner({
        tone: 'success',
        text: `${resp.record?.fullName || 'Employee'} added to probation tracker.`,
      });
    } catch (err) {
      setError(err.message || 'Failed to add employee to probation.');
    } finally {
      setBusyAction('');
    }
  };

  const openManageModal = (item, mode) => {
    setManageTarget(item);
    setManageMode(mode);
    const start = item.startDate || today || '';
    const months = item.probationMonths || 6;
    setManageForm({
      startDate: start,
      probationMonths: months,
      midProbationDueDate: item.midProbationDueDate || computeDefaultMidDateClient(start, months),
      probationEndDate: item.probationEndDate || '',
      reason: item.exemptReason || 'Already completed probation prior to portal rollout',
    });
  };

  const handleManageSubmit = async (e) => {
    e.preventDefault();
    if (!manageTarget) return;
    setBusyAction(`manage_${manageTarget.uid}`);
    setError('');
    try {
      const payload =
        manageMode === 'exempt'
          ? { uid: manageTarget.uid, action: 'exempt', reason: manageForm.reason }
          : {
              uid: manageTarget.uid,
              action: manageMode,
              startDate: manageForm.startDate,
              probationMonths: Number(manageForm.probationMonths) || 6,
              midProbationDueDate: manageForm.midProbationDueDate,
              probationEndDate: manageForm.probationEndDate,
            };
      const resp = await manageProbationRecord(payload);
      if (resp.record) mergeUpdatedRecord(resp.record);
      setManageTarget(null);
      setBanner({
        tone: 'success',
        text:
          manageMode === 'exempt'
            ? `Marked ${manageTarget.fullName} as exempt from probation.`
            : `Updated probation schedule for ${manageTarget.fullName}.`,
      });
    } catch (err) {
      setError(err.message || 'Failed to update probation record.');
    } finally {
      setBusyAction('');
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const openStatuses = new Set(['active', 'meeting_scheduled', 'extended']);
    const closedStatuses = new Set(['passed', 'failed', 'exempt']);

    return records.filter((item) => {
      if (activeFilter === 'active' && !openStatuses.has(item.status)) return false;
      if (
        activeFilter === 'needs_attention'
        && !['overdue', 'review_overdue', 'mid_overdue', 'review_due_soon', 'mid_due_soon'].includes(item.urgency)
      ) {
        return false;
      }
      if (activeFilter === 'scheduled' && !['scheduled', 'mid_scheduled'].includes(item.urgency)) return false;
      if (activeFilter === 'extended' && item.status !== 'extended') return false;
      if (activeFilter === 'completed' && !closedStatuses.has(item.status)) return false;

      if (!q) return true;
      return (
        String(item.fullName || '').toLowerCase().includes(q)
        || String(item.jobRole || '').toLowerCase().includes(q)
        || String(item.department || '').toLowerCase().includes(q)
        || String(item.lineManagerName || '').toLowerCase().includes(q)
      );
    });
  }, [records, activeFilter, searchQuery]);

  if (accessDenied) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12">
        <div className="cl-card p-8 text-center space-y-3">
          <h1 className="text-xl font-bold text-cl-fg">Probation Tracker</h1>
          <p className="text-sm text-cl-muted">
            HR / Admin or Line Manager access is required to manage staff probation reviews.
          </p>
          <p className="text-xs text-cl-muted">
            To view your own probation status or letters, open <Link to="/dashboard/my-cases" className="text-indigo-300 underline">My Cases &amp; Documents</Link>.
          </p>
        </div>
      </div>
    );
  }

  const completedCount = (summary.passed || 0) + (summary.failed || 0) + (summary.exempt || 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-cl-fg tracking-tight">Employee Probation Tracker</h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/35">
              {scope === 'all' ? 'All Staff (HR)' : 'My Managed Team'}
            </span>
          </div>
          <p className="text-sm text-cl-muted mt-1">
            6-month probationary tracking with 3-month mid-probation check-ins, final review targets 2 weeks before probation ends, calendar invites, and Pass / Extend / Fail outcome letters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {eligibleToAdd.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const first = eligibleToAdd[0];
                setAddForm({
                  uid: first?.uid || '',
                  startDate: first?.startDate || today || '',
                  probationMonths: 6,
                });
                setAddModalOpen(true);
              }}
              className="cl-keep-white inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition-colors"
            >
              + Add Employee
            </button>
          )}
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center justify-center rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3.5 py-2 text-sm font-medium text-cl-fg transition-colors disabled:opacity-50"
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-xs underline shrink-0">Dismiss</button>
        </div>
      )}

      {banner && (
        <div
          className={`rounded-xl border p-4 text-sm flex items-center justify-between gap-3 ${
            banner.tone === 'warning'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs underline shrink-0">Dismiss</button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { key: 'active', label: 'On Probation', count: summary.onProbation || 0, accent: 'border-sky-500/35' },
          {
            key: 'needs_attention',
            label: 'Review Due / Overdue',
            count: summary.needsAttention || 0,
            accent: (summary.needsAttention || 0) > 0 ? 'border-amber-500/50 bg-amber-500/10' : 'border-cl-border',
          },
          { key: 'scheduled', label: 'Meeting Scheduled', count: summary.meetingScheduled || 0, accent: 'border-indigo-500/35' },
          { key: 'extended', label: 'Extended', count: summary.extended || 0, accent: 'border-amber-500/35' },
          { key: 'completed', label: 'Completed', count: completedCount, accent: 'border-emerald-500/35' },
        ].map((card) => {
          const selected = activeFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setActiveFilter(card.key)}
              className={`cl-card p-4 text-left transition-all border ${card.accent} ${
                selected ? 'ring-2 ring-indigo-500/60' : 'hover:border-cl-border-hover'
              }`}
            >
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-cl-muted">{card.label}</p>
              <p className="text-2xl font-bold text-cl-fg mt-1">{card.count}</p>
            </button>
          );
        })}
      </div>

      {/* Filter Bar & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'active', label: `Active (${summary.onProbation || 0})` },
            { id: 'needs_attention', label: `Due / Overdue (${summary.needsAttention || 0})` },
            { id: 'scheduled', label: `Scheduled (${summary.meetingScheduled || 0})` },
            { id: 'extended', label: `Extended (${summary.extended || 0})` },
            { id: 'completed', label: `Completed (${completedCount})` },
            { id: 'all', label: `All (${records.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                activeFilter === tab.id
                  ? 'cl-keep-white bg-indigo-600 text-white border-indigo-600'
                  : 'border-cl-border bg-cl-surface text-cl-muted hover:text-cl-fg hover:bg-cl-surface-hover'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search name, role, department, manager…"
          className="cl-input rounded-xl px-3.5 py-2 text-sm w-full md:w-72"
        />
      </div>

      {/* Main List */}
      {loading ? (
        <div className="cl-card p-8 text-center text-sm text-cl-muted">Loading probation records…</div>
      ) : filteredRecords.length === 0 ? (
        <div className="cl-card p-10 text-center space-y-2">
          <p className="text-base font-semibold text-cl-fg">No employees match this probation view.</p>
          <p className="text-sm text-cl-muted">
            Any active employee whose start date is within the last 6 months appears automatically, or you can click <strong>+ Add Employee</strong> to place someone on probation manually.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRecords.map((item) => {
            const badge = urgencyBadgeInfo(item);
            const isOpen = ['active', 'meeting_scheduled', 'extended'].includes(item.status);
            const docsOpen = Boolean(expandedDocs[item.uid]);
            const historyOpen = Boolean(expandedHistory[item.uid]);
            const docs = item.documents || [];

            return (
              <div key={item.uid} className="cl-card p-5 sm:p-6 space-y-4">
                {/* Top row: identity + status */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {canDirectory ? (
                        <Link
                          to={`/dashboard/hr/employees/${item.uid}`}
                          className="text-lg font-bold text-cl-fg hover:underline"
                        >
                          {item.fullName}
                        </Link>
                      ) : (
                        <h2 className="text-lg font-bold text-cl-fg">{item.fullName}</h2>
                      )}
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {!item.isActive && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium border border-cl-border text-cl-muted">
                          Inactive Account
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-cl-muted">
                      {[item.jobRole, item.department, item.lineManagerName ? `Manager: ${item.lineManagerName}` : '']
                        .filter(Boolean)
                        .join(' · ') || item.email}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isOpen && (
                      <>
                        {item.midProbation?.status !== 'completed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openScheduleModal(item, 'mid')}
                              className="inline-flex items-center rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3 py-2 text-xs font-semibold text-cl-fg transition-colors"
                            >
                              {item.midProbation?.date ? 'Reschedule 3m Check-In' : 'Schedule 3m Check-In'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openMidCheckInModal(item)}
                              className="inline-flex items-center rounded-xl border border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500/25 px-3 py-2 text-xs font-semibold text-indigo-300 transition-colors"
                            >
                              Record 3m Check-In
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openScheduleModal(item, 'final')}
                          className="inline-flex items-center rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3.5 py-2 text-xs font-semibold text-cl-fg transition-colors"
                        >
                          {item.meeting?.date ? 'Reschedule Final Review' : 'Schedule Final Review'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openOutcomeModal(item, 'passed')}
                          className="cl-keep-white inline-flex items-center rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                        >
                          Record Outcome
                        </button>
                      </>
                    )}

                    {docs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExpandedDocs((prev) => ({ ...prev, [item.uid]: !docsOpen }))}
                        className="inline-flex items-center rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3.5 py-2 text-xs font-medium text-cl-fg transition-colors"
                      >
                        Documents ({docs.length}) {docsOpen ? '▴' : '▾'}
                      </button>
                    )}

                    {isOpen ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openManageModal(item, 'update_dates')}
                          className="inline-flex items-center rounded-xl border border-cl-border px-3 py-2 text-xs text-cl-muted hover:text-cl-fg hover:bg-cl-surface-hover transition-colors"
                        >
                          Edit Dates
                        </button>
                        <button
                          type="button"
                          onClick={() => openManageModal(item, 'exempt')}
                          className="inline-flex items-center rounded-xl border border-cl-border px-3 py-2 text-xs text-cl-muted hover:text-cl-fg hover:bg-cl-surface-hover transition-colors"
                        >
                          Exempt
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openManageModal(item, 'start')}
                        className="inline-flex items-center rounded-xl border border-cl-border px-3 py-2 text-xs text-cl-muted hover:text-cl-fg hover:bg-cl-surface-hover transition-colors"
                      >
                        Re-open Probation
                      </button>
                    )}
                  </div>
                </div>

                {/* Dates + Progress */}
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                    <div className="rounded-xl border border-cl-border bg-cl-surface px-3.5 py-2.5">
                      <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-cl-muted">Start Date</p>
                      <p className="font-semibold text-cl-fg mt-0.5">{formatUkDate(item.startDate)}</p>
                    </div>
                    <div className="rounded-xl border border-cl-border bg-cl-surface px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-cl-muted">
                          3-Month Check-In
                        </p>
                        {item.midProbation?.status === 'completed' ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                            Done
                          </span>
                        ) : item.midProbation?.status === 'scheduled' ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/35">
                            Booked
                          </span>
                        ) : item.midProbationUrgency === 'overdue' ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/35">
                            Overdue
                          </span>
                        ) : item.midProbationUrgency === 'due_soon' ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                            Due Soon
                          </span>
                        ) : null}
                      </div>
                      <p className="font-semibold text-cl-fg mt-0.5">
                        {item.midProbation?.status === 'completed'
                          ? formatUkDate(item.midProbation.completedDate)
                          : formatUkDate(item.midProbationDueDate)}
                        {isOpen && item.midProbation?.status !== 'completed' && item.daysUntilMidProbationDue !== null && (
                          <span className="text-xs font-normal text-cl-muted ml-1.5">
                            ({item.daysUntilMidProbationDue < 0
                              ? `${Math.abs(item.daysUntilMidProbationDue)}d ago`
                              : item.daysUntilMidProbationDue === 0
                                ? 'today'
                                : `in ${item.daysUntilMidProbationDue}d`})
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="rounded-xl border border-cl-border bg-cl-surface px-3.5 py-2.5">
                      <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-cl-muted">
                        Final Review (2 Weeks Prior)
                      </p>
                      <p className="font-semibold text-cl-fg mt-0.5">
                        {formatUkDate(item.reviewDueDate)}
                        {isOpen && item.daysUntilReviewDue !== null && (
                          <span className="text-xs font-normal text-cl-muted ml-1.5">
                            ({item.daysUntilReviewDue < 0
                              ? `${Math.abs(item.daysUntilReviewDue)}d ago`
                              : item.daysUntilReviewDue === 0
                                ? 'today'
                                : `in ${item.daysUntilReviewDue}d`})
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="rounded-xl border border-cl-border bg-cl-surface px-3.5 py-2.5">
                      <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-cl-muted">
                        Probation End ({item.probationMonths || 6} Months)
                      </p>
                      <p className="font-semibold text-cl-fg mt-0.5">
                        {formatUkDate(item.probationEndDate)}
                        {isOpen && item.daysUntilEnd !== null && (
                          <span className="text-xs font-normal text-cl-muted ml-1.5">
                            ({item.daysUntilEnd < 0
                              ? `${Math.abs(item.daysUntilEnd)}d overdue`
                              : item.daysUntilEnd === 0
                                ? 'today'
                                : `${item.daysUntilEnd}d left`})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {isOpen && (
                    <div
                      className="relative w-full h-2 rounded-full bg-cl-surface border border-cl-border overflow-hidden"
                      title="Includes 3-month mid-probation checkpoint at midpoint"
                    >
                      <div
                        className={`h-full transition-all ${progressBarClass(item)}`}
                        style={{ width: `${item.progressPercent}%` }}
                      />
                      <span
                        className={`absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-0.5 ${
                          item.midProbation?.status === 'completed'
                            ? 'bg-emerald-400'
                            : item.midProbationUrgency === 'overdue'
                              ? 'bg-rose-400'
                              : 'bg-cl-muted/60'
                        }`}
                      />
                    </div>
                  )}
                </div>

                {/* Mid-Probation Check-In Strip */}
                {isOpen && item.midProbation?.status === 'scheduled' && item.midProbation.date && (
                  <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-sky-300">
                        3-Month Mid-Probation Check-In Scheduled: {formatUkDate(item.midProbation.date)} at {item.midProbation.time || '10:00'}
                      </p>
                      <p className="text-cl-fg">
                        Location: {item.midProbation.location || 'Depot Office'} · Reviewer: {item.midProbation.reviewerName || 'Manager'}
                        {item.midProbation.inviteSentAt ? ' · Calendar invite emailed' : ''}
                      </p>
                      {item.midProbation.notes && (
                        <p className="text-cl-muted italic">Notes: {item.midProbation.notes}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openMidCheckInModal(item)}
                        className="cl-keep-white rounded-lg bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1.5 font-semibold text-white"
                      >
                        Record Check-In
                      </button>
                      {item.midProbationCalendarLinks?.outlookUrl && (
                        <a
                          href={item.midProbationCalendarLinks.outlookUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-cl-border bg-cl-elevated hover:bg-cl-surface-hover px-2.5 py-1.5 font-medium text-cl-fg"
                        >
                          Outlook
                        </a>
                      )}
                      {item.midProbationCalendarLinks?.googleUrl && (
                        <a
                          href={item.midProbationCalendarLinks.googleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-cl-border bg-cl-elevated hover:bg-cl-surface-hover px-2.5 py-1.5 font-medium text-cl-fg"
                        >
                          Google
                        </a>
                      )}
                      <a
                        href={probationCalendarUrl(item.uid, 'mid')}
                        className="rounded-lg border border-cl-border bg-cl-elevated hover:bg-cl-surface-hover px-2.5 py-1.5 font-medium text-cl-fg"
                      >
                        .ics
                      </a>
                    </div>
                  </div>
                )}

                {isOpen && item.midProbation?.status === 'completed' && (
                  <div
                    className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                      item.midProbation.outcome === 'concerns'
                        ? 'border-amber-500/35 bg-amber-500/10'
                        : 'border-emerald-500/35 bg-emerald-500/10'
                    }`}
                  >
                    <p
                      className={`font-semibold ${
                        item.midProbation.outcome === 'concerns' ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      3-Month Check-In Completed on {formatUkDate(item.midProbation.completedDate)} by{' '}
                      {item.midProbation.completedByName || 'Manager'} ·{' '}
                      {item.midProbation.outcome === 'concerns' ? 'Concerns / Support Needed' : 'Progressing On Track'}
                    </p>
                    {item.midProbation.summaryNotes && (
                      <p className="text-cl-fg">{item.midProbation.summaryNotes}</p>
                    )}
                    {item.midProbation.supportActions && (
                      <p className="text-cl-muted">Support Plan: {item.midProbation.supportActions}</p>
                    )}
                  </div>
                )}

                {/* Scheduled Meeting Strip */}
                {isOpen && item.meeting?.date && (
                  <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-semibold text-indigo-300">
                        Review Meeting Scheduled: {formatUkDate(item.meeting.date)} at {item.meeting.time || '10:00'}
                      </p>
                      <p className="text-cl-fg">
                        Location: {item.meeting.location || 'Depot Office'} · Reviewer: {item.meeting.reviewerName || 'Manager'}
                        {item.meeting.inviteSentAt ? ' · Calendar invite emailed' : ''}
                      </p>
                      {item.meeting.notes && (
                        <p className="text-cl-muted italic">Notes: {item.meeting.notes}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {item.calendarLinks?.outlookUrl && (
                        <a
                          href={item.calendarLinks.outlookUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-cl-border bg-cl-elevated hover:bg-cl-surface-hover px-2.5 py-1.5 font-medium text-cl-fg"
                        >
                          Outlook Calendar
                        </a>
                      )}
                      {item.calendarLinks?.googleUrl && (
                        <a
                          href={item.calendarLinks.googleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-cl-border bg-cl-elevated hover:bg-cl-surface-hover px-2.5 py-1.5 font-medium text-cl-fg"
                        >
                          Google Calendar
                        </a>
                      )}
                      <a
                        href={probationCalendarUrl(item.uid)}
                        className="rounded-lg border border-cl-border bg-cl-elevated hover:bg-cl-surface-hover px-2.5 py-1.5 font-medium text-cl-fg"
                      >
                        .ics Invite
                      </a>
                    </div>
                  </div>
                )}

                {/* Outcome summary when decided */}
                {item.outcome?.decision && (
                  <div className="rounded-xl border border-cl-border bg-cl-surface p-3.5 text-xs space-y-1">
                    <p className="font-semibold text-cl-fg">
                      Outcome ({item.outcome.decision.toUpperCase()}) recorded on {formatUkDate(item.outcome.decidedDate)} by {item.outcome.decidedByName}
                    </p>
                    {item.outcome.reasonForOutcome && (
                      <p className="text-cl-muted">Reason: {item.outcome.reasonForOutcome}</p>
                    )}
                    {item.outcome.summaryNotes && (
                      <p className="text-cl-muted">Summary: {item.outcome.summaryNotes}</p>
                    )}
                    {item.outcome.decision === 'failed' && item.outcome.lastDayOfEmployment && (
                      <p className="text-rose-300 font-medium">
                        Final Day of Employment: {formatUkDate(item.outcome.lastDayOfEmployment)}
                      </p>
                    )}
                  </div>
                )}

                {/* Documents Panel */}
                {docsOpen && docs.length > 0 && (
                  <div className="rounded-xl border border-cl-border bg-cl-surface p-4 space-y-3">
                    <p className="text-xs font-mono uppercase tracking-[0.14em] text-cl-muted">
                      Generated Probation Letters
                    </p>
                    <div className="space-y-2.5">
                      {docs.map((docItem) => {
                        const docBusy = busyAction === `doc_${docItem.id}`;
                        return (
                          <div
                            key={docItem.id}
                            className="rounded-xl border border-cl-border bg-cl-elevated p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-semibold text-cl-fg">{docItem.title}</p>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                    docItem.visibleToEmployee
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                      : 'bg-cl-surface text-cl-muted border-cl-border'
                                  }`}
                                >
                                  {docItem.visibleToEmployee ? 'Visible in Employee Portal' : 'Hidden from Employee'}
                                </span>
                              </div>
                              <p className="text-xs text-cl-muted">
                                Issued {formatUkDate((docItem.createdAt || '').slice(0, 10))} by {docItem.createdByName || 'Manager'}
                                {docItem.emailedToEmployeeAt ? ` · Emailed to ${docItem.emailedToAddress}` : ''}
                                {docItem.sharePointFolderPath ? ` · Saved in SharePoint (${docItem.sharePointFolderPath})` : ''}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <a
                                href={probationDocumentUrl(item.uid, docItem.id, 'html')}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cl-keep-white rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white"
                              >
                                View / Print PDF
                              </a>
                              <a
                                href={probationDocumentUrl(item.uid, docItem.id, 'docx')}
                                className="rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3 py-1.5 text-xs font-medium text-cl-fg"
                              >
                                Word (.docx)
                              </a>
                              <button
                                type="button"
                                disabled={docBusy}
                                onClick={() => handleDeliverDoc(item, docItem, { sendEmail: true })}
                                className="rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3 py-1.5 text-xs font-medium text-cl-fg disabled:opacity-50"
                              >
                                {docItem.emailedToEmployeeAt ? 'Resend Email' : 'Email Employee'}
                              </button>
                              {sharePointConfigured && (
                                <button
                                  type="button"
                                  disabled={docBusy}
                                  onClick={() => handleDeliverDoc(item, docItem, { uploadSharePoint: true })}
                                  className="rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3 py-1.5 text-xs font-medium text-cl-fg disabled:opacity-50"
                                >
                                  {docItem.sharePointWebUrl ? 'Re-upload SharePoint' : 'Save to SharePoint'}
                                </button>
                              )}
                              {docItem.sharePointWebUrl && (
                                <a
                                  href={docItem.sharePointWebUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-indigo-300 underline"
                                >
                                  Open SharePoint →
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={docBusy}
                                onClick={() =>
                                  handleDeliverDoc(item, docItem, { visibleToEmployee: !docItem.visibleToEmployee })
                                }
                                className="rounded-lg border border-cl-border px-2.5 py-1.5 text-xs text-cl-muted hover:text-cl-fg"
                              >
                                {docItem.visibleToEmployee ? 'Hide from Portal' : 'Show in Portal'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* History toggle */}
                {item.history?.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedHistory((prev) => ({ ...prev, [item.uid]: !historyOpen }))}
                      className="text-xs text-cl-muted hover:text-cl-fg underline"
                    >
                      {historyOpen ? 'Hide audit trail' : `Audit trail (${item.history.length})`}
                    </button>
                    {historyOpen && (
                      <ul className="mt-2 space-y-1 text-xs text-cl-muted border-l-2 border-cl-border pl-3">
                        {item.history.map((h, i) => (
                          <li key={i}>
                            <span className="font-medium text-cl-fg">{formatUkDate((h.at || '').slice(0, 10))}</span> ·{' '}
                            <span>{h.byName}</span>: {h.summary}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Schedule Meeting Modal */}
      {scheduleTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="cl-card w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-cl-fg">
                  {scheduleStage === 'mid'
                    ? 'Schedule 3-Month Mid-Probation Check-In'
                    : 'Schedule Final Probation Review Meeting'}
                </h2>
                <p className="text-xs text-cl-muted mt-0.5">
                  {scheduleTarget.fullName} ·{' '}
                  {scheduleStage === 'mid'
                    ? `Target 3-month check-in date: ${formatUkDate(scheduleTarget.midProbationDueDate)}`
                    : `Target review date (2 weeks before end): ${formatUkDate(scheduleTarget.reviewDueDate)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScheduleTarget(null)}
                className="text-sm text-cl-muted hover:text-cl-fg px-2 py-1"
              >
                ✕
              </button>
            </div>

            {scheduleSaved ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-300 space-y-1">
                  <p className="font-semibold">
                    {scheduleSaved.stage === 'mid' ? '3-month check-in' : 'Review meeting'} scheduled for{' '}
                    {formatUkDate(
                      scheduleSaved.stage === 'mid'
                        ? scheduleSaved.record?.midProbation?.date
                        : scheduleSaved.record?.meeting?.date,
                    )}{' '}
                    at{' '}
                    {(scheduleSaved.stage === 'mid'
                      ? scheduleSaved.record?.midProbation?.time
                      : scheduleSaved.record?.meeting?.time) || '10:00'}.
                  </p>
                  {scheduleSaved.inviteSent && <p className="text-xs">Calendar invite (.ics) emailed to employee &amp; reviewer.</p>}
                  {scheduleSaved.inviteEmailError && (
                    <p className="text-xs text-amber-300">Invite email note: {scheduleSaved.inviteEmailError}</p>
                  )}
                </div>

                {(() => {
                  const cal =
                    scheduleSaved.stage === 'mid'
                      ? scheduleSaved.record?.midProbationCalendarLinks
                      : scheduleSaved.record?.calendarLinks;
                  return (
                    <div className="flex flex-wrap gap-2">
                      {cal?.outlookUrl && (
                        <a
                          href={cal.outlookUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="cl-keep-white rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white"
                        >
                          Add to Outlook Calendar
                        </a>
                      )}
                      {cal?.googleUrl && (
                        <a
                          href={cal.googleUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-4 py-2 text-xs font-medium text-cl-fg"
                        >
                          Add to Google Calendar
                        </a>
                      )}
                      <a
                        href={probationCalendarUrl(scheduleTarget.uid, scheduleSaved.stage)}
                        className="rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-4 py-2 text-xs font-medium text-cl-fg"
                      >
                        Download .ics File
                      </a>
                    </div>
                  );
                })()}

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setScheduleTarget(null)}
                    className="rounded-xl border border-cl-border px-4 py-2 text-sm font-medium text-cl-fg hover:bg-cl-surface-hover"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleScheduleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-cl-muted mb-1">Meeting Date</label>
                    <input
                      type="date"
                      required
                      value={scheduleForm.date}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, date: e.target.value })}
                      className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-cl-muted mb-1">Time</label>
                    <input
                      type="time"
                      required
                      value={scheduleForm.time}
                      onChange={(e) => setScheduleForm({ ...scheduleForm, time: e.target.value })}
                      className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">Location</label>
                  <input
                    type="text"
                    value={scheduleForm.location}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, location: e.target.value })}
                    placeholder="e.g. Depot Office / Meeting Room"
                    className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">Reviewer</label>
                  <select
                    value={scheduleForm.reviewerUid}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, reviewerUid: e.target.value })}
                    className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                  >
                    <option value={user?.uid || ''}>{user?.fullName || 'Current User'}</option>
                    {reviewerOptions
                      .filter((r) => r.uid !== user?.uid)
                      .map((r) => (
                        <option key={r.uid} value={r.uid}>
                          {r.fullName}{r.jobRole ? ` (${r.jobRole})` : ''}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">Agenda / Notes (optional)</label>
                  <textarea
                    rows={3}
                    value={scheduleForm.notes}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })}
                    placeholder="Points to cover in the probation review..."
                    className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <label className="flex items-center gap-2 text-sm text-cl-fg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scheduleForm.sendInviteEmail}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, sendInviteEmail: e.target.checked })}
                    className="checkbox checkbox-sm checkbox-primary"
                  />
                  <span>Email calendar invite (.ics) to employee &amp; reviewer</span>
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setScheduleTarget(null)}
                    className="rounded-xl border border-cl-border px-4 py-2 text-sm text-cl-muted hover:text-cl-fg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === `schedule_${scheduleTarget.uid}`}
                    className="cl-keep-white rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {busyAction === `schedule_${scheduleTarget.uid}` ? 'Saving…' : 'Save & Schedule'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Record 3-Month Mid-Probation Check-In Modal */}
      {midCheckInTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="cl-card w-full max-w-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-cl-fg">Record 3-Month Mid-Probation Check-In</h2>
                <p className="text-xs text-cl-muted mt-0.5">
                  {midCheckInTarget.fullName} · Target check-in {formatUkDate(midCheckInTarget.midProbationDueDate)} · Final probation ends{' '}
                  {formatUkDate(midCheckInTarget.probationEndDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMidCheckInTarget(null)}
                className="text-sm text-cl-muted hover:text-cl-fg px-2 py-1"
              >
                ✕
              </button>
            </div>

            {midCheckInResult ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-300 space-y-1">
                  <p className="font-semibold">
                    3-month mid-probation check-in recorded for {midCheckInTarget.fullName}.
                  </p>
                  {midCheckInResult.document && (
                    <p className="text-xs">Summary record generated: {midCheckInResult.document.title}</p>
                  )}
                  {midCheckInResult.delivery?.emailed && (
                    <p className="text-xs">Emailed to {midCheckInResult.delivery.emailedTo} with Word (.docx) attached.</p>
                  )}
                  {midCheckInResult.delivery?.emailError && (
                    <p className="text-xs text-amber-300">Email warning: {midCheckInResult.delivery.emailError}</p>
                  )}
                  {midCheckInResult.delivery?.sharePointUploaded && (
                    <p className="text-xs">Uploaded to SharePoint ({midCheckInResult.delivery.sharePointFolderPath}).</p>
                  )}
                  {midCheckInResult.delivery?.sharePointError && (
                    <p className="text-xs text-amber-300">SharePoint warning: {midCheckInResult.delivery.sharePointError}</p>
                  )}
                </div>

                {midCheckInResult.document?.id && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={probationDocumentUrl(midCheckInTarget.uid, midCheckInResult.document.id, 'html')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cl-keep-white rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white"
                    >
                      View / Print Record (PDF)
                    </a>
                    <a
                      href={probationDocumentUrl(midCheckInTarget.uid, midCheckInResult.document.id, 'docx')}
                      className="rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-4 py-2.5 text-sm font-medium text-cl-fg"
                    >
                      Download Word (.docx)
                    </a>
                    {midCheckInResult.delivery?.sharePointWebUrl && (
                      <a
                        href={midCheckInResult.delivery.sharePointWebUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl border border-cl-border px-4 py-2.5 text-sm font-medium text-indigo-300 underline"
                      >
                        Open in SharePoint →
                      </a>
                    )}
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setMidCheckInTarget(null)}
                    className="rounded-xl border border-cl-border px-4 py-2 text-sm font-medium text-cl-fg hover:bg-cl-surface-hover"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleMidCheckInSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'on_track', label: 'Progressing On Track', activeCls: 'bg-emerald-600 text-white border-emerald-600 cl-keep-white' },
                    { id: 'concerns', label: 'Concerns / Support Needed', activeCls: 'bg-amber-600 text-white border-amber-600 cl-keep-white' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMidCheckInForm((prev) => ({ ...prev, outcome: opt.id }))}
                      className={`rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
                        midCheckInForm.outcome === opt.id
                          ? opt.activeCls
                          : 'border-cl-border bg-cl-surface text-cl-fg hover:bg-cl-surface-hover'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">Check-In Date</label>
                  <input
                    type="date"
                    required
                    value={midCheckInForm.completedDate}
                    onChange={(e) => setMidCheckInForm({ ...midCheckInForm, completedDate: e.target.value })}
                    className="cl-input w-full sm:w-64 rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">
                    Discussion Summary &amp; Feedback *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={midCheckInForm.summaryNotes}
                    onChange={(e) => setMidCheckInForm({ ...midCheckInForm, summaryNotes: e.target.value })}
                    placeholder="Summarise performance, attendance, feedback, and how they are settling into the role..."
                    className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">
                    Agreed Focus Areas / Support for Months 4–6 (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={midCheckInForm.supportActions}
                    onChange={(e) => setMidCheckInForm({ ...midCheckInForm, supportActions: e.target.value })}
                    placeholder="Training, mentoring, route familiarisation, or targets before final probation review..."
                    className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                <div className="rounded-xl border border-cl-border bg-cl-surface p-3.5 space-y-2">
                  <label className="flex items-center gap-2 text-sm text-cl-fg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={midCheckInForm.generateDocument}
                      onChange={(e) => setMidCheckInForm({ ...midCheckInForm, generateDocument: e.target.checked })}
                      className="checkbox checkbox-sm checkbox-primary"
                    />
                    <span>Generate 3-Month Check-In Summary letter (.docx / PDF)</span>
                  </label>
                  {midCheckInForm.generateDocument && (
                    <>
                      <label className="flex items-center gap-2 text-sm text-cl-fg cursor-pointer pl-6">
                        <input
                          type="checkbox"
                          checked={midCheckInForm.visibleToEmployee}
                          onChange={(e) => setMidCheckInForm({ ...midCheckInForm, visibleToEmployee: e.target.checked })}
                          className="checkbox checkbox-sm checkbox-primary"
                        />
                        <span>Show summary in employee&apos;s portal (My Cases &amp; Documents)</span>
                      </label>
                      <label className="flex items-center gap-2 text-sm text-cl-fg cursor-pointer pl-6">
                        <input
                          type="checkbox"
                          checked={midCheckInForm.sendEmail}
                          onChange={(e) => setMidCheckInForm({ ...midCheckInForm, sendEmail: e.target.checked })}
                          className="checkbox checkbox-sm checkbox-primary"
                        />
                        <span>Email summary (.docx attachment) to {midCheckInTarget.contactEmail || 'employee'} now</span>
                      </label>
                      {sharePointConfigured && (
                        <label className="flex items-center gap-2 text-sm text-cl-fg cursor-pointer pl-6">
                          <input
                            type="checkbox"
                            checked={midCheckInForm.uploadSharePoint}
                            onChange={(e) => setMidCheckInForm({ ...midCheckInForm, uploadSharePoint: e.target.checked })}
                            className="checkbox checkbox-sm checkbox-primary"
                          />
                          <span>Save Word (.docx) to employee&apos;s SharePoint Probation folder</span>
                        </label>
                      )}
                    </>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setMidCheckInTarget(null)}
                    className="rounded-xl border border-cl-border px-4 py-2 text-sm text-cl-muted hover:text-cl-fg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === `mid_${midCheckInTarget.uid}`}
                    className="cl-keep-white rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {busyAction === `mid_${midCheckInTarget.uid}` ? 'Saving…' : 'Save 3-Month Check-In'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Record Outcome Modal */}
      {outcomeTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="cl-card w-full max-w-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-cl-fg">Record Probation Review Outcome</h2>
                <p className="text-xs text-cl-muted mt-0.5">
                  {outcomeTarget.fullName} · Started {formatUkDate(outcomeTarget.startDate)} · Probation End {formatUkDate(outcomeTarget.probationEndDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOutcomeTarget(null)}
                className="text-sm text-cl-muted hover:text-cl-fg px-2 py-1"
              >
                ✕
              </button>
            </div>

            {outcomeResult ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-300 space-y-1">
                  <p className="font-semibold">
                    {outcomeResult.document?.title} created for {outcomeTarget.fullName}.
                  </p>
                  {outcomeResult.delivery?.emailed && (
                    <p className="text-xs">Emailed to {outcomeResult.delivery.emailedTo} with Word (.docx) attached.</p>
                  )}
                  {outcomeResult.delivery?.emailError && (
                    <p className="text-xs text-amber-300">Email warning: {outcomeResult.delivery.emailError}</p>
                  )}
                  {outcomeResult.delivery?.sharePointUploaded && (
                    <p className="text-xs">Uploaded to SharePoint ({outcomeResult.delivery.sharePointFolderPath}).</p>
                  )}
                  {outcomeResult.delivery?.sharePointError && (
                    <p className="text-xs text-amber-300">SharePoint warning: {outcomeResult.delivery.sharePointError}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={probationDocumentUrl(outcomeTarget.uid, outcomeResult.document?.id, 'html')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cl-keep-white rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    View / Print Letter (PDF)
                  </a>
                  <a
                    href={probationDocumentUrl(outcomeTarget.uid, outcomeResult.document?.id, 'docx')}
                    className="rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-4 py-2.5 text-sm font-medium text-cl-fg"
                  >
                    Download Word (.docx)
                  </a>
                  {outcomeResult.delivery?.sharePointWebUrl && (
                    <a
                      href={outcomeResult.delivery.sharePointWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl border border-cl-border px-4 py-2.5 text-sm font-medium text-indigo-300 underline"
                    >
                      Open in SharePoint →
                    </a>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setOutcomeTarget(null)}
                    className="rounded-xl border border-cl-border px-4 py-2 text-sm font-medium text-cl-fg hover:bg-cl-surface-hover"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleOutcomeSubmit} className="space-y-4">
                {/* 3 Outcome Tabs */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'passed', label: 'Pass Probation', activeCls: 'bg-emerald-600 text-white border-emerald-600 cl-keep-white' },
                    { id: 'extended', label: 'Extend Probation', activeCls: 'bg-amber-600 text-white border-amber-600 cl-keep-white' },
                    { id: 'failed', label: 'Fail Probation', activeCls: 'bg-rose-600 text-white border-rose-600 cl-keep-white' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleOutcomeDecisionSwitch(opt.id)}
                      className={`rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
                        outcomeForm.decision === opt.id
                          ? opt.activeCls
                          : 'border-cl-border bg-cl-surface text-cl-fg hover:bg-cl-surface-hover'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-cl-muted mb-1">Letter / Decision Date</label>
                    <input
                      type="date"
                      required
                      value={outcomeForm.decidedDate}
                      onChange={(e) => setOutcomeForm({ ...outcomeForm, decidedDate: e.target.value })}
                      className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>

                  {outcomeForm.decision === 'failed' && (
                    <div>
                      <label className="block text-xs font-medium text-cl-muted mb-1">Final Day of Employment</label>
                      <input
                        type="date"
                        required
                        value={outcomeForm.lastDayOfEmployment}
                        onChange={(e) => setOutcomeForm({ ...outcomeForm, lastDayOfEmployment: e.target.value })}
                        className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                </div>

                {outcomeForm.decision === 'extended' && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-amber-300">Extend by:</span>
                      {[1, 2, 3].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setOutcomeForm({
                              ...outcomeForm,
                              useCustomEndDate: false,
                              extensionMonths: m,
                            })
                          }
                          className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                            !outcomeForm.useCustomEndDate && outcomeForm.extensionMonths === m
                              ? 'cl-keep-white bg-amber-600 text-white border-amber-600'
                              : 'border-cl-border bg-cl-elevated text-cl-fg'
                          }`}
                        >
                          +{m} month{m === 1 ? '' : 's'}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setOutcomeForm({ ...outcomeForm, useCustomEndDate: true })}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                          outcomeForm.useCustomEndDate
                            ? 'cl-keep-white bg-amber-600 text-white border-amber-600'
                            : 'border-cl-border bg-cl-elevated text-cl-fg'
                        }`}
                      >
                        Custom date
                      </button>
                    </div>

                    {outcomeForm.useCustomEndDate && (
                      <input
                        type="date"
                        required
                        value={outcomeForm.newEndDate}
                        onChange={(e) => setOutcomeForm({ ...outcomeForm, newEndDate: e.target.value })}
                        className="cl-input rounded-xl px-3 py-2 text-sm"
                      />
                    )}

                    <p className="text-xs text-cl-fg">
                      New probation end date: <strong>{formatUkDate(computedExtendedEndDate)}</strong> · Next review due (2 weeks prior):{' '}
                      <strong>{formatUkDate(addDaysIso(computedExtendedEndDate, -14))}</strong>
                    </p>
                  </div>
                )}

                {outcomeForm.decision === 'failed' && (
                  <div>
                    <label className="block text-xs font-medium text-cl-muted mb-1">Notice Period Wording</label>
                    <input
                      type="text"
                      value={outcomeForm.noticePeriodText}
                      onChange={(e) => setOutcomeForm({ ...outcomeForm, noticePeriodText: e.target.value })}
                      placeholder="e.g. 1 week contractual notice (paid in lieu)"
                      className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {(outcomeForm.decision === 'extended' || outcomeForm.decision === 'failed') && (
                  <div>
                    <label className="block text-xs font-medium text-cl-muted mb-1">
                      {outcomeForm.decision === 'extended'
                        ? 'Reason for Extension (included on letter) *'
                        : 'Reasons for Unsuccessful Probation (included on letter) *'}
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={outcomeForm.reasonForOutcome}
                      onChange={(e) => setOutcomeForm({ ...outcomeForm, reasonForOutcome: e.target.value })}
                      placeholder="State the clear, factual performance, attendance, or conduct reasons discussed in the review meeting..."
                      className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {outcomeForm.decision === 'extended' && (
                  <div>
                    <label className="block text-xs font-medium text-cl-muted mb-1">
                      Key Targets / Support Plan for Extension Period
                    </label>
                    <textarea
                      rows={3}
                      value={outcomeForm.improvementTargets}
                      onChange={(e) => setOutcomeForm({ ...outcomeForm, improvementTargets: e.target.value })}
                      placeholder="List specific improvements expected and training/support provided..."
                      className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">
                    Review Summary &amp; Feedback (optional — included on letter)
                  </label>
                  <textarea
                    rows={3}
                    value={outcomeForm.summaryNotes}
                    onChange={(e) => setOutcomeForm({ ...outcomeForm, summaryNotes: e.target.value })}
                    placeholder={
                      outcomeForm.decision === 'passed'
                        ? 'Optional positive feedback or goals for their continued role...'
                        : 'Any additional meeting summary notes...'
                    }
                    className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>

                {/* Delivery options */}
                <div className="rounded-xl border border-cl-border bg-cl-surface p-3.5 space-y-2">
                  <p className="text-xs font-mono uppercase tracking-[0.14em] text-cl-muted">
                    Letter Delivery &amp; Storage
                  </p>
                  <label className="flex items-center gap-2 text-sm text-cl-fg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={outcomeForm.visibleToEmployee}
                      onChange={(e) => setOutcomeForm({ ...outcomeForm, visibleToEmployee: e.target.checked })}
                      className="checkbox checkbox-sm checkbox-primary"
                    />
                    <span>Show letter in employee&apos;s portal (My Cases &amp; Documents)</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm text-cl-fg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={outcomeForm.sendEmail}
                      onChange={(e) => setOutcomeForm({ ...outcomeForm, sendEmail: e.target.checked })}
                      className="checkbox checkbox-sm checkbox-primary"
                    />
                    <span>Email letter (.docx attachment) to {outcomeTarget.contactEmail || 'employee'} now</span>
                  </label>
                  {sharePointConfigured && (
                    <label className="flex items-center gap-2 text-sm text-cl-fg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={outcomeForm.uploadSharePoint}
                        onChange={(e) => setOutcomeForm({ ...outcomeForm, uploadSharePoint: e.target.checked })}
                        className="checkbox checkbox-sm checkbox-primary"
                      />
                      <span>Save Word (.docx) to employee&apos;s SharePoint Probation folder</span>
                    </label>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setOutcomeTarget(null)}
                    className="rounded-xl border border-cl-border px-4 py-2 text-sm text-cl-muted hover:text-cl-fg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction === `outcome_${outcomeTarget.uid}`}
                    className={`cl-keep-white rounded-xl px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                      outcomeForm.decision === 'failed'
                        ? 'bg-rose-600 hover:bg-rose-500'
                        : outcomeForm.decision === 'extended'
                          ? 'bg-amber-600 hover:bg-amber-500'
                          : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    {busyAction === `outcome_${outcomeTarget.uid}`
                      ? 'Generating Letter…'
                      : 'Confirm & Generate Document'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Add Employee to Probation Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="cl-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-cl-fg">Add Employee to Probation</h2>
              <button type="button" onClick={() => setAddModalOpen(false)} className="text-sm text-cl-muted hover:text-cl-fg">✕</button>
            </div>
            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-cl-muted mb-1">Employee</label>
                <select
                  required
                  value={addForm.uid}
                  onChange={(e) => {
                    const emp = eligibleToAdd.find((x) => x.uid === e.target.value);
                    setAddForm({
                      ...addForm,
                      uid: e.target.value,
                      startDate: emp?.startDate || today || '',
                    });
                  }}
                  className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  {eligibleToAdd.map((emp) => (
                    <option key={emp.uid} value={emp.uid}>
                      {emp.fullName}{emp.department ? ` — ${emp.department}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={addForm.startDate}
                    onChange={(e) => setAddForm({ ...addForm, startDate: e.target.value })}
                    className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">Length (Months)</label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    required
                    value={addForm.probationMonths}
                    onChange={(e) => setAddForm({ ...addForm, probationMonths: Number(e.target.value) || 6 })}
                    className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {addForm.startDate && (
                <p className="text-xs text-cl-muted">
                  3-Month Check-In: <strong>{formatUkDate(computeDefaultMidDateClient(addForm.startDate, addForm.probationMonths))}</strong> · Ends{' '}
                  <strong>{formatUkDate(addMonthsIso(addForm.startDate, addForm.probationMonths))}</strong> · Final review due{' '}
                  <strong>{formatUkDate(addDaysIso(addMonthsIso(addForm.startDate, addForm.probationMonths), -14))}</strong>
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddModalOpen(false)} className="rounded-xl border border-cl-border px-4 py-2 text-sm text-cl-muted">Cancel</button>
                <button type="submit" disabled={busyAction === 'add_employee'} className="cl-keep-white rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white">
                  {busyAction === 'add_employee' ? 'Adding…' : 'Place on Probation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Dates / Exempt / Re-open Modal */}
      {manageTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="cl-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-cl-fg">
                {manageMode === 'exempt'
                  ? `Exempt ${manageTarget.fullName}`
                  : manageMode === 'start'
                    ? `Re-open Probation — ${manageTarget.fullName}`
                    : `Edit Probation Dates — ${manageTarget.fullName}`}
              </h2>
              <button type="button" onClick={() => setManageTarget(null)} className="text-sm text-cl-muted hover:text-cl-fg">✕</button>
            </div>
            <form onSubmit={handleManageSubmit} className="space-y-4">
              {manageMode === 'exempt' ? (
                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">Reason for Exemption</label>
                  <input
                    type="text"
                    required
                    value={manageForm.reason}
                    onChange={(e) => setManageForm({ ...manageForm, reason: e.target.value })}
                    className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-cl-muted mb-1">Start Date</label>
                      <input
                        type="date"
                        required
                        value={manageForm.startDate}
                        onChange={(e) => {
                          const s = e.target.value;
                          const m = manageForm.probationMonths || 6;
                          setManageForm({
                            ...manageForm,
                            startDate: s,
                            midProbationDueDate: computeDefaultMidDateClient(s, m),
                            probationEndDate: addMonthsIso(s, m),
                          });
                        }}
                        className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-cl-muted mb-1">Length (Months)</label>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={manageForm.probationMonths}
                        onChange={(e) => {
                          const m = Number(e.target.value) || 6;
                          setManageForm({
                            ...manageForm,
                            probationMonths: m,
                            midProbationDueDate: manageForm.startDate
                              ? computeDefaultMidDateClient(manageForm.startDate, m)
                              : manageForm.midProbationDueDate,
                            probationEndDate: manageForm.startDate ? addMonthsIso(manageForm.startDate, m) : manageForm.probationEndDate,
                          });
                        }}
                        className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-cl-muted mb-1">3-Month Mid-Probation Check-In Due</label>
                    <input
                      type="date"
                      value={manageForm.midProbationDueDate}
                      onChange={(e) => setManageForm({ ...manageForm, midProbationDueDate: e.target.value })}
                      className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-cl-muted mb-1">Probation End Date</label>
                    <input
                      type="date"
                      required
                      value={manageForm.probationEndDate}
                      onChange={(e) => setManageForm({ ...manageForm, probationEndDate: e.target.value })}
                      className="cl-input w-full rounded-xl px-3 py-2 text-sm"
                    />
                    {manageForm.probationEndDate && (
                      <p className="text-xs text-cl-muted mt-1">
                        Review meeting due (2 weeks prior): <strong>{formatUkDate(addDaysIso(manageForm.probationEndDate, -14))}</strong>
                      </p>
                    )}
                  </div>
                </>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setManageTarget(null)} className="rounded-xl border border-cl-border px-4 py-2 text-sm text-cl-muted">Cancel</button>
                <button type="submit" disabled={busyAction === `manage_${manageTarget.uid}`} className="cl-keep-white rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white">
                  {busyAction === `manage_${manageTarget.uid}` ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
