import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import EmployeeProfileCard from '../components/EmployeeProfileCard';
import { useLanguage } from '../context/LanguageContext';
import { readJsonResponse } from '../utils/employeeProfile';

const LEGACY_TAB_ROUTES = {
  cases: '/dashboard/my-cases',
  'managed-staff': '/dashboard/team',
  fun: '/dashboard/fun/daily',
  multiplayer: '/dashboard/fun/multiplayer',
  coachdepot: '/dashboard/fun/daily',
  coachcapitalist: '/dashboard/fun/coach-capitalist',
  countryholes: '/dashboard/fun/country-holes',
  polls: '/dashboard/hub/polls',
  suggestions: '/dashboard/hub/suggestions',
  kudos: '/dashboard/hub/kudos',
};

function KeyIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="8" cy="15" r="5" stroke="currentColor" strokeWidth="1.5" />
      <path d="m12.5 10.5 8 8M16 11l2 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function CheckCircleIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
      <path d="m9 12 2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Profile() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const location = useLocation();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState(null);
  const [passwordError, setPasswordError] = useState('');

  const legacyTab = location.state?.profileTab;
  if (legacyTab && legacyTab !== 'profile' && LEGACY_TAB_ROUTES[legacyTab]) {
    return (
      <Navigate
        to={LEGACY_TAB_ROUTES[legacyTab]}
        state={location.state?.message ? { message: location.state.message } : undefined}
        replace
      />
    );
  }

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');

    if (newPassword.length < 6) {
      setPasswordStatus('error');
      setPasswordError(t('profile.passwordTooShort'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordStatus('error');
      setPasswordError(t('profile.passwordMismatch'));
      return;
    }

    setPasswordStatus('saving');

    try {
      const response = await fetch('/api/changeMyPassword', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword }),
      });

      const data = (await readJsonResponse(response)) || {};

      if (!response.ok) {
        throw new Error(data.error || t('profile.passwordFailed'));
      }

      setPasswordStatus('saved');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      setPasswordStatus('error');
      setPasswordError(error.message || t('profile.passwordFailed'));
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-cl-fg tracking-tight">{t('profile.heading')}</h1>
        <p className="text-sm text-cl-muted mt-1">
          Personal details, contact preferences, and account password.
        </p>
      </div>

      {user?.uid && <EmployeeProfileCard uid={user.uid} />}

      <div className="cl-card overflow-hidden">
        <div className="px-6 py-6">
          <h2 className="text-sm font-semibold text-cl-muted uppercase tracking-widest mb-1">
            {t('profile.password')}
          </h2>
          <p className="text-xs text-cl-muted mb-4">
            {t('profile.passwordHint')}
          </p>

          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label htmlFor="newPassword" className="block text-xs text-cl-muted mb-1">
                {t('profile.newPassword')}
              </label>
              <input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="cl-input text-sm rounded-lg px-4 py-2.5"
                required
                minLength={6}
              />
            </div>
            <div>
              <label htmlFor="confirmPassword" className="block text-xs text-cl-muted mb-1">
                {t('profile.confirmPassword')}
              </label>
              <input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="cl-input text-sm rounded-lg px-4 py-2.5"
                required
                minLength={6}
              />
            </div>

            <button
              type="submit"
              disabled={passwordStatus === 'saving'}
              className="cl-keep-white flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors"
            >
              <KeyIcon className="w-4 h-4" />
              {passwordStatus === 'saving' ? t('profile.saving') : t('profile.changePassword')}
            </button>

            {passwordStatus === 'saved' && (
              <div className="flex items-center gap-2 text-emerald-300 text-sm">
                <CheckCircleIcon className="w-4 h-4" />
                {t('profile.passwordUpdated')}
              </div>
            )}

            {passwordStatus === 'error' && (
              <p className="mt-1 text-xs text-rose-300">{passwordError}</p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
