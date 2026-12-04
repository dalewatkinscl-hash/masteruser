import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { canAccessHrDirectory, canViewBasicEmployeeDirectory } from '../utils/employeeProfile';
import { canAccessAppraisals } from '../utils/appraisals';
import { canAccessHrCases, canAccessHrPortal } from '../utils/peopleCasesAccess';
import { canAccessBonusAdmin } from '../utils/featureAccess';

/**
 * Contextual group sub-nav for /dashboard/hr/* pages.
 * Renders only sibling routes within the active sidebar group (Employees, Cases & Safety, Performance & Pay).
 */
export default function HrPortalNav() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const canDirectory = canAccessHrDirectory(user);
  const canBasicDirectory = canViewBasicEmployeeDirectory(user);
  const canAppraisals = canAccessAppraisals(user);
  const canCases = canAccessHrCases(user);
  const canBonus = canAccessBonusAdmin(user);
  const isAdmin = user?.portalsAccess?.master_admin === 'admin';

  let groupLabel = '';
  let items = [];

  if (pathname.startsWith('/dashboard/hr/employees') || pathname.startsWith('/dashboard/hr/probation')) {
    groupLabel = 'Employees sections';
    items = [
      canBasicDirectory && {
        id: 'employees',
        label: 'Directory',
        to: '/dashboard/hr/employees',
        active:
          pathname === '/dashboard/hr/employees'
          || (
            pathname.startsWith('/dashboard/hr/employees/')
            && !pathname.includes('/milestones')
            && !pathname.includes('/duplicates')
          ),
      },
      (canDirectory || canCases) && {
        id: 'probation',
        label: 'Probation',
        to: '/dashboard/hr/probation',
        active: pathname.startsWith('/dashboard/hr/probation'),
      },
      canDirectory && {
        id: 'milestones',
        label: 'Birthdays & anniversaries',
        to: '/dashboard/hr/employees/milestones',
        active: pathname.includes('/employees/milestones'),
      },
      isAdmin && {
        id: 'duplicates',
        label: 'Duplicates',
        to: '/dashboard/hr/employees/duplicates',
        active: pathname.includes('/employees/duplicates'),
      },
    ].filter(Boolean);
  } else if (
    pathname.startsWith('/dashboard/hr/cases')
    || pathname.startsWith('/dashboard/hr/vehicle-accidents')
    || pathname.startsWith('/dashboard/hr/active-disciplinary-measures')
  ) {
    groupLabel = 'Cases and safety sections';
    items = [
      canCases && {
        id: 'cases',
        label: 'People Cases',
        to: '/dashboard/hr/cases',
        active: pathname.startsWith('/dashboard/hr/cases'),
      },
      canCases && {
        id: 'vehicle-accidents',
        label: 'Vehicle Accidents',
        to: '/dashboard/hr/vehicle-accidents',
        active: pathname.startsWith('/dashboard/hr/vehicle-accidents'),
      },
      canCases && {
        id: 'measures',
        label: 'Active Measures',
        to: '/dashboard/hr/active-disciplinary-measures',
        active: pathname.startsWith('/dashboard/hr/active-disciplinary-measures'),
      },
    ].filter(Boolean);
  } else if (
    pathname.startsWith('/dashboard/hr/appraisals')
    || pathname.startsWith('/dashboard/hr/bonus-deductions')
    || pathname.startsWith('/dashboard/hr/bonus-payments')
  ) {
    groupLabel = 'Performance and pay sections';
    items = [
      canAppraisals && {
        id: 'appraisals',
        label: 'Appraisals',
        to: '/dashboard/hr/appraisals',
        active: pathname.startsWith('/dashboard/hr/appraisals'),
      },
      canBonus && {
        id: 'bonus',
        label: 'Bonus Deductions',
        to: '/dashboard/hr/bonus-deductions',
        active: pathname.startsWith('/dashboard/hr/bonus-deductions'),
      },
      canBonus && {
        id: 'bonus-payments',
        label: 'Bonus Payments',
        to: '/dashboard/hr/bonus-payments',
        active: pathname.startsWith('/dashboard/hr/bonus-payments'),
      },
    ].filter(Boolean);
  }

  if (items.length <= 1) return null;

  return (
    <div className="px-4 sm:px-8 border-b border-cl-border bg-cl-elevated/40">
      <nav role="tablist" aria-label={groupLabel} className="flex gap-1 overflow-x-auto scrollbar-thin">
        {items.map((item) => (
          <Link
            key={item.id}
            to={item.to}
            role="tab"
            aria-selected={item.active}
            aria-current={item.active ? 'page' : undefined}
            className={`relative flex-shrink-0 px-4 py-3 text-sm font-medium transition-colors ${
              item.active ? 'text-cl-fg' : 'text-cl-muted hover:text-cl-fg'
            }`}
          >
            {item.label}
            {item.active ? (
              <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-cl-accent" />
            ) : null}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Landing redirect for /dashboard/hr based on access. */
export function HrPortalLanding() {
  const { user } = useAuth();
  if (!canAccessHrPortal(user)) {
    return <Navigate to="/dashboard/home" replace />;
  }
  if (canViewBasicEmployeeDirectory(user)) {
    return <Navigate to="/dashboard/hr/employees" replace />;
  }
  if (canAccessHrCases(user)) {
    return <Navigate to="/dashboard/hr/cases" replace />;
  }
  if (canAccessBonusAdmin(user)) {
    return <Navigate to="/dashboard/hr/bonus-deductions" replace />;
  }
  if (canAccessAppraisals(user)) {
    return <Navigate to="/dashboard/hr/appraisals" replace />;
  }
  return <Navigate to="/dashboard/home" replace />;
}
