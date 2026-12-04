import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import EmployeeSelect from '../components/EmployeeSelect';
import { useAuth } from '../context/AuthContext';
import { readJsonResponse } from '../utils/employeeProfile';
import { canManagePeopleCases } from '../utils/peopleCasesAccess';

export default function BumpPromptPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canCases = canManagePeopleCases(user);

  const [employeeUid, setEmployeeUid] = useState('');
  const [notes, setNotes] = useState('');
  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const loadEmployees = async () => {
      try {
        setEmployeesLoading(true);
        const response = await fetch('/api/getEmployeeProfiles', { credentials: 'include' });
        const data = (await readJsonResponse(response)) || {};
        if (!response.ok) throw new Error(data.error || 'Failed to load employees.');
        setEmployees(data.employees || []);
      } catch (err) {
        setError(err.message || 'Failed to load employees.');
      } finally {
        setEmployeesLoading(false);
      }
    };
    loadEmployees();
  }, []);

  const submit = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/createBumpCardPrompt', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeUid, notes }),
      });
      const data = (await readJsonResponse(response)) || {};
      if (!response.ok) throw new Error(data.error || 'Failed to create prompt.');
      setMessage(data.message || 'Driver prompted to complete bump card.');
      setEmployeeUid('');
      setNotes('');
    } catch (err) {
      setError(err.message || 'Failed to create prompt.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 sm:px-8 py-6 border-b border-cl-border flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-cl-fg">Prompt Bump Card</h1>
          <p className="text-sm text-cl-muted mt-1">
            Create an in-portal task for a driver to complete a bump card.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(canCases ? '/dashboard/hr/cases' : '/dashboard/home')}
          className="px-3.5 py-2 text-sm border border-cl-border bg-cl-surface hover:bg-cl-surface-hover rounded-lg text-cl-fg"
        >
          Back
        </button>
      </div>

      <div className="p-4 sm:p-8 max-w-xl space-y-4">
        {error && (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg p-3 text-sm text-rose-400">
            {error}
          </div>
        )}
        {message && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3 text-sm text-emerald-400">
            {message}
          </div>
        )}
        <label className="block space-y-1.5">
          <span className="text-xs font-mono uppercase tracking-wider text-cl-muted">Driver</span>
          <EmployeeSelect
            value={employeeUid}
            onChange={setEmployeeUid}
            employees={employees}
            loading={employeesLoading}
            mode="employees"
            emptyLabel="Select an active employee"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-mono uppercase tracking-wider text-cl-muted">
            Notes (optional)
          </span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Optional context such as vehicle reg, date, or location…"
            className="cl-input w-full text-sm rounded-lg px-3 py-2"
          />
        </label>
        <button
          type="button"
          disabled={saving || !employeeUid.trim()}
          onClick={submit}
          className="cl-keep-white px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold"
        >
          {saving ? 'Sending…' : 'Send prompt'}
        </button>
      </div>
    </div>
  );
}
