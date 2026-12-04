import { readJsonResponse } from './employeeProfile';

async function apiJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = (await readJsonResponse(response)) || {};
  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

export function fetchProbationList() {
  return apiJson('/api/probation/list');
}

export function fetchMyProbation() {
  return apiJson('/api/probation/my');
}

export function fetchEmployeeProbation(uid) {
  return apiJson(`/api/probation/employee/${encodeURIComponent(uid)}`);
}

export function scheduleProbationMeeting(body) {
  return apiJson('/api/probation/schedule', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function recordMidProbationCheckIn(body) {
  return apiJson('/api/probation/mid-checkin', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function recordProbationOutcome(body) {
  return apiJson('/api/probation/outcome', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function deliverProbationDocument(uid, docId, body) {
  return apiJson(`/api/probation/document/${encodeURIComponent(uid)}/${encodeURIComponent(docId)}/deliver`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function manageProbationRecord(body) {
  return apiJson('/api/probation/manage', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function probationDocumentUrl(uid, docId, format = 'html') {
  return `/api/probation/document/${encodeURIComponent(uid)}/${encodeURIComponent(docId)}?format=${encodeURIComponent(format)}`;
}

export function probationCalendarUrl(uid, stage = 'final') {
  const base = `/api/probation/calendar/${encodeURIComponent(uid)}`;
  return stage === 'mid' ? `${base}?stage=mid` : base;
}

export function formatUkDate(iso) {
  const clean = String(iso || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return iso || '—';
  const [y, m, d] = clean.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, d)));
  } catch {
    return clean;
  }
}

export function addMonthsIso(iso, months) {
  const clean = String(iso || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '';
  const [y, m, d] = clean.split('-').map(Number);
  const firstOfTarget = new Date(Date.UTC(y, m - 1 + Number(months || 0), 1));
  const lastDay = new Date(
    Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const clamped = Math.min(d, lastDay);
  const dt = new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth(), clamped));
  return dt.toISOString().slice(0, 10);
}

export function addDaysIso(iso, days) {
  const clean = String(iso || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '';
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Number(days || 0)));
  return dt.toISOString().slice(0, 10);
}
