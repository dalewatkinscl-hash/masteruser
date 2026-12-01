import { useAuth } from '../context/AuthContext';
import ManagedStaffPanel from '../components/ManagedStaffPanel';
import { canManagePortalAccess } from '../utils/portalAccess';

export default function MyTeamPage() {
  const { user } = useAuth();
  return <ManagedStaffPanel currentUserUid={user?.uid} isAdmin={canManagePortalAccess(user)} />;
}
