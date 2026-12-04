import { useEffect, useState } from 'react';
import {
  fetchMyProbation,
  formatUkDate,
  probationDocumentUrl,
} from '../utils/probation';

function statusBadge(status) {
  switch (status) {
    case 'passed':
      return {
        label: 'Probation Passed',
        cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      };
    case 'extended':
      return {
        label: 'Probation Extended',
        cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      };
    case 'failed':
      return {
        label: 'Outcome Issued',
        cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
      };
    case 'meeting_scheduled':
      return {
        label: 'Review Meeting Scheduled',
        cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
      };
    default:
      return {
        label: 'Active Probation',
        cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      };
  }
}

export default function MyProbationCard() {
  const [loading, setLoading] = useState(true);
  const [probation, setProbation] = useState(null);
  const [documents, setDocuments] = useState([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchMyProbation();
        if (!cancelled) {
          setProbation(data.probation || null);
          setDocuments(Array.isArray(data.documents) ? data.documents : []);
        }
      } catch {
        // Silent if unavailable
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading || !probation) return null;
  if (probation.status === 'exempt' && documents.length === 0) return null;

  const badge = statusBadge(probation.status);
  const isOpen = ['active', 'meeting_scheduled', 'extended'].includes(probation.status);
  if (!isOpen && documents.length === 0) return null;

  return (
    <section className="cl-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-cl-muted">
            Employment Probation
          </p>
          <h2 className="text-lg font-semibold text-cl-fg mt-0.5">
            6-Month Probation &amp; Outcome Letters
          </h2>
        </div>
        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${badge.cls}`}>
          {badge.label}
        </span>
      </div>

      {isOpen && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
          <div className="rounded-xl border border-cl-border bg-cl-surface p-3">
            <p className="text-[11px] font-mono uppercase tracking-wider text-cl-muted">Started</p>
            <p className="font-semibold text-cl-fg mt-0.5">{formatUkDate(probation.startDate)}</p>
          </div>
          <div className="rounded-xl border border-cl-border bg-cl-surface p-3">
            <p className="text-[11px] font-mono uppercase tracking-wider text-cl-muted">
              {probation.midProbation?.status === 'completed'
                ? '3-Month Check-In (Done)'
                : probation.midProbation?.status === 'scheduled'
                  ? '3-Month Check-In'
                  : '3-Month Check-In Due'}
            </p>
            <p className="font-semibold text-cl-fg mt-0.5">
              {probation.midProbation?.status === 'completed'
                ? formatUkDate(probation.midProbation.completedDate)
                : probation.midProbation?.status === 'scheduled' && probation.midProbation.date
                  ? `${formatUkDate(probation.midProbation.date)}${probation.midProbation.time ? ` · ${probation.midProbation.time}` : ''}`
                  : formatUkDate(probation.midProbationDueDate)}
            </p>
            {probation.midProbation?.status === 'scheduled' && probation.midProbation?.location && (
              <p className="text-xs text-cl-muted mt-0.5">{probation.midProbation.location}</p>
            )}
            {probation.midProbation?.status === 'completed' && probation.midProbation?.outcome && (
              <p className="text-xs text-cl-muted mt-0.5">
                {probation.midProbation.outcome === 'concerns' ? 'Support actions agreed' : 'Progressing on track'}
              </p>
            )}
          </div>
          <div className="rounded-xl border border-cl-border bg-cl-surface p-3">
            <p className="text-[11px] font-mono uppercase tracking-wider text-cl-muted">
              {probation.meeting?.date ? 'Final Review Meeting' : 'Final Review Target'}
            </p>
            <p className="font-semibold text-cl-fg mt-0.5">
              {probation.meeting?.date
                ? `${formatUkDate(probation.meeting.date)}${probation.meeting.time ? ` · ${probation.meeting.time}` : ''}`
                : formatUkDate(probation.reviewDueDate)}
            </p>
            {probation.meeting?.location && (
              <p className="text-xs text-cl-muted mt-0.5">{probation.meeting.location}</p>
            )}
          </div>
          <div className="rounded-xl border border-cl-border bg-cl-surface p-3">
            <p className="text-[11px] font-mono uppercase tracking-wider text-cl-muted">Probation Ends</p>
            <p className="font-semibold text-cl-fg mt-0.5">{formatUkDate(probation.probationEndDate)}</p>
          </div>
        </div>
      )}

      {documents.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-cl-border">
          <p className="text-xs font-mono uppercase tracking-[0.14em] text-cl-muted">
            Your Probation Letters
          </p>
          <div className="space-y-2">
            {documents.map((docItem) => (
              <div
                key={docItem.id}
                className="rounded-xl border border-cl-border bg-cl-surface p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-cl-fg">{docItem.title}</p>
                  <p className="text-xs text-cl-muted mt-0.5">
                    Issued {formatUkDate((docItem.createdAt || '').slice(0, 10))}
                    {docItem.createdByName ? ` · by ${docItem.createdByName}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={probationDocumentUrl(probation.uid, docItem.id, 'html')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cl-keep-white inline-flex items-center rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                  >
                    View / Print PDF
                  </a>
                  <a
                    href={probationDocumentUrl(probation.uid, docItem.id, 'docx')}
                    className="inline-flex items-center rounded-lg border border-cl-border bg-cl-elevated hover:bg-cl-surface-hover px-3 py-1.5 text-xs font-medium text-cl-fg transition-colors"
                  >
                    Download Word (.docx)
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
