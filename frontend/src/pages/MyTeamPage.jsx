import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ManagedStaffPanel from '../components/ManagedStaffPanel';
import { canManagePortalAccess } from '../utils/portalAccess';

export default function MyTeamPage() {
  const { user } = useAuth();
  return (
    <div>
      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-6">
        <div className="cl-card p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-cl-fg">Team Probation Reviews</p>
            <p className="text-xs text-cl-muted">
              Track 6-month probation periods, schedule 2-week-prior review meetings, and issue outcome letters for your staff.
            </p>
          </div>
          <Link
            to="/dashboard/hr/probation"
            className="cl-keep-white shrink-0 inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors"
          >
            Probation Reviews →
          </Link>
        </div>
      </div>
      <ManagedStaffPanel currentUserUid={user?.uid} isAdmin={canManagePortalAccess(user)} />
    </div>
  );
}
