import { Link, useLocation } from 'react-router-dom';
import { useState } from 'react';
import EmployeeCaseActionsPanel from '../components/EmployeeCaseActionsPanel';
import MyProbationCard from '../components/MyProbationCard';

export default function MyCasesPage() {
  const location = useLocation();
  const [flashMessage, setFlashMessage] = useState(() => location.state?.message || '');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-cl-fg tracking-tight">My Cases &amp; Documents</h1>
          <p className="text-sm text-cl-muted mt-1">
            Review return to work forms, file notes, outcome letters, and vehicle bump cards.
          </p>
        </div>
        <Link
          to="/dashboard/bump-card"
          className="cl-keep-white shrink-0 inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          + Submit bump card
        </Link>
      </div>

      {flashMessage ? (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-sm text-emerald-300">{flashMessage}</p>
          <button
            type="button"
            onClick={() => setFlashMessage('')}
            className="text-xs text-cl-muted hover:text-cl-fg"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <EmployeeCaseActionsPanel />
      <MyProbationCard />
    </div>
  );
}
