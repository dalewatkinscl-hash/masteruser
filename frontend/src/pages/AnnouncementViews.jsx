import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  ANNOUNCEMENT_ID,
  ANNOUNCEMENT_TITLE,
  isAnnouncementTrackingOwner,
} from '../components/PortalAnnouncementModal';
import PageSpinner from '../components/PageSpinner';

function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function csvCell(value) {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

export default function AnnouncementViews() {
  const { user, realUser } = useAuth();
  const isOwner = isAnnouncementTrackingOwner(realUser || user);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('seen');
  const [search, setSearch] = useState('');

  const loadViews = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(
        `/api/getAnnouncementViews?announcementId=${encodeURIComponent(ANNOUNCEMENT_ID)}`,
        { credentials: 'include' },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to load announcement views.');
      }
      setData(payload);
    } catch (err) {
      setError(err.message || 'Failed to load announcement views.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOwner) return;
    loadViews();
  }, [isOwner, loadViews]);

  const query = search.trim().toLowerCase();

  const filteredSeen = useMemo(() => {
    const list = data?.seen || [];
    if (!query) return list;
    return list.filter((item) =>
      [item.fullName, item.department, item.jobTitle, item.email]
        .some((field) => String(field || '').toLowerCase().includes(query)),
    );
  }, [data, query]);

  const filteredNotSeen = useMemo(() => {
    const list = data?.notSeen || [];
    if (!query) return list;
    return list.filter((item) =>
      [item.fullName, item.department, item.jobTitle, item.email]
        .some((field) => String(field || '').toLowerCase().includes(query)),
    );
  }, [data, query]);

  const handleExportCsv = useCallback(() => {
    if (!data) return;
    const headers = [
      'Status',
      'Full Name',
      'Department',
      'Job Title',
      'Email',
      'First Seen',
      'Last Seen',
      'View Count',
      "Don't Show Again",
    ];
    const rows = [
      ...(data.seen || []).map((item) => [
        'Seen',
        item.fullName,
        item.department || '',
        item.jobTitle || '',
        item.email || '',
        item.firstSeenAt || '',
        item.lastSeenAt || '',
        item.viewCount ?? 0,
        item.dontShowAgain ? 'Yes' : 'No',
      ]),
      ...(data.notSeen || []).map((item) => [
        'Not Seen',
        item.fullName,
        item.department || '',
        item.jobTitle || '',
        item.email || '',
        '',
        '',
        0,
        'No',
      ]),
    ];

    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${ANNOUNCEMENT_ID}-views.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [data]);

  if (!isOwner) {
    return <Navigate to="/dashboard/home" replace />;
  }

  const summary = data?.summary || {
    totalActiveUsers: 0,
    seenCount: 0,
    dismissedCount: 0,
    notSeenCount: 0,
    seenPercent: 0,
  };

  return (
    <div className="p-4 sm:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-cl-fg">Announcement Views</h1>
            <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Private — Dale Watkins only
            </span>
          </div>
          <p className="text-sm text-cl-muted">{ANNOUNCEMENT_TITLE}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadViews}
            disabled={loading}
            className="btn btn-sm border border-cl-border bg-cl-elevated hover:bg-cl-surface text-cl-fg"
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!data || loading}
            className="btn btn-primary btn-sm text-white cl-keep-white"
          >
            Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-error/40 bg-error/10 p-4 text-sm text-error">
          {error}
        </div>
      )}

      {loading && !data ? (
        <PageSpinner label="Loading announcement tracking…" />
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-cl-border bg-cl-elevated p-4">
              <p className="text-xs font-medium text-cl-muted">Seen</p>
              <p className="mt-1 text-2xl font-bold text-cl-fg">{summary.seenCount}</p>
            </div>
            <div className="rounded-2xl border border-cl-border bg-cl-elevated p-4">
              <p className="text-xs font-medium text-cl-muted">Don&apos;t Show Again</p>
              <p className="mt-1 text-2xl font-bold text-cl-fg">{summary.dismissedCount}</p>
            </div>
            <div className="rounded-2xl border border-cl-border bg-cl-elevated p-4">
              <p className="text-xs font-medium text-cl-muted">Not Yet Seen</p>
              <p className="mt-1 text-2xl font-bold text-cl-fg">{summary.notSeenCount}</p>
            </div>
            <div className="rounded-2xl border border-cl-border bg-cl-elevated p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-medium text-cl-muted">Portal Reach</p>
                <span className="text-xs text-cl-muted">
                  of {summary.totalActiveUsers} active
                </span>
              </div>
              <p className="mt-1 text-2xl font-bold text-cl-fg">{summary.seenPercent}%</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-cl-surface">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, summary.seenPercent))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Search & Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-cl-border bg-cl-surface p-1">
              <button
                type="button"
                onClick={() => setActiveTab('seen')}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === 'seen'
                    ? 'bg-cl-elevated text-cl-fg shadow-sm'
                    : 'text-cl-muted hover:text-cl-fg'
                }`}
              >
                Seen ({filteredSeen.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('notSeen')}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === 'notSeen'
                    ? 'bg-cl-elevated text-cl-fg shadow-sm'
                    : 'text-cl-muted hover:text-cl-fg'
                }`}
              >
                Not Yet Seen ({filteredNotSeen.length})
              </button>
            </div>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, department, role, email…"
              className="input input-sm w-full sm:w-72 border-cl-border bg-cl-elevated text-cl-fg placeholder:text-cl-muted"
            />
          </div>

          {/* Tables */}
          <div className="overflow-hidden rounded-2xl border border-cl-border bg-cl-elevated">
            {activeTab === 'seen' ? (
              filteredSeen.length === 0 ? (
                <div className="p-8 text-center text-sm text-cl-muted">
                  {query ? 'No matching staff members have seen this announcement yet.' : 'No views recorded yet.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table table-sm w-full">
                    <thead>
                      <tr className="border-b border-cl-border bg-cl-surface/60 text-xs text-cl-muted">
                        <th>Name</th>
                        <th>Department / Role</th>
                        <th>First Seen</th>
                        <th>Last Seen</th>
                        <th className="text-right">Views</th>
                        <th>Don&apos;t Show Again</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSeen.map((item) => (
                        <tr key={item.uid} className="border-b border-cl-border/60 last:border-b-0">
                          <td>
                            <div className="font-medium text-cl-fg">{item.fullName}</div>
                            {item.email && (
                              <div className="text-xs text-cl-muted">{item.email}</div>
                            )}
                          </td>
                          <td>
                            <div className="text-cl-fg">{item.department || '—'}</div>
                            {item.jobTitle && (
                              <div className="text-xs text-cl-muted">{item.jobTitle}</div>
                            )}
                          </td>
                          <td className="text-xs text-cl-muted whitespace-nowrap">
                            {formatDateTime(item.firstSeenAt)}
                          </td>
                          <td className="text-xs text-cl-muted whitespace-nowrap">
                            {formatDateTime(item.lastSeenAt)}
                          </td>
                          <td className="text-right font-mono text-xs text-cl-fg">
                            {item.viewCount}
                          </td>
                          <td>
                            {item.dontShowAgain ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                Yes
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-cl-surface px-2 py-0.5 text-xs font-medium text-cl-muted">
                                No
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : filteredNotSeen.length === 0 ? (
              <div className="p-8 text-center text-sm text-cl-muted">
                {query ? 'No matching staff members in Not Yet Seen.' : 'All active portal users have seen this announcement.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table table-sm w-full">
                  <thead>
                    <tr className="border-b border-cl-border bg-cl-surface/60 text-xs text-cl-muted">
                      <th>Name</th>
                      <th>Department / Role</th>
                      <th>Email</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredNotSeen.map((item) => (
                      <tr key={item.uid} className="border-b border-cl-border/60 last:border-b-0">
                        <td className="font-medium text-cl-fg">{item.fullName}</td>
                        <td>
                          <div className="text-cl-fg">{item.department || '—'}</div>
                          {item.jobTitle && (
                            <div className="text-xs text-cl-muted">{item.jobTitle}</div>
                          )}
                        </td>
                        <td className="text-xs text-cl-muted">{item.email || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
