import { Link } from 'react-router-dom';
import RollCallBanner from '../components/RollCallBanner';

export default function MyRollCallsPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-cl-fg tracking-tight">My Roll Calls</h1>
          <p className="text-sm text-cl-muted mt-1">
            Active roll calls you are included in. Review your responses or change your mind anytime while a roll call remains open.
          </p>
        </div>
        <Link
          to="/dashboard/home"
          className="shrink-0 inline-flex items-center justify-center rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-4 py-2 text-sm font-medium text-cl-fg transition-colors"
        >
          ← Back to Home
        </Link>
      </div>

      <RollCallBanner onlyUnanswered={false} showEmptyState groupByStatus />
    </div>
  );
}
