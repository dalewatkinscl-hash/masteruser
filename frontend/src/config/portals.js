/** Portal definitions used across user admin screens, app switcher, and sidebar. */
export const KNOWN_PORTALS = [
  {
    key: 'master_admin',
    label: 'Master Admin',
    labelKey: 'portal.admin',
    href: null,
    iconKey: 'admin',
    category: 'Admin',
    roles: [{ value: 'admin', label: 'Admin' }],
  },
  {
    key: 'mentoring_app',
    label: 'Onboarding',
    labelKey: 'portal.mentor',
    href: 'https://mentor.countrylion.co.uk',
    iconKey: 'mentor',
    category: 'People & Training',
    roles: [
      { value: 'candidate', label: 'Candidate' },
      { value: 'new_starter', label: 'New Starter' },
      { value: 'trainee', label: 'Trainee' },
      { value: 'mentor', label: 'Mentor' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'assessment_app',
    label: 'Assessment',
    labelKey: 'portal.assessment',
    href: 'https://assessments.countrylion.co.uk',
    iconKey: 'assessment',
    category: 'People & Training',
    roles: [
      { value: 'learner', label: 'Learner' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'routes_app',
    label: 'Routes',
    labelKey: 'portal.routes',
    href: 'https://routes.countrylion.co.uk',
    iconKey: 'routes',
    category: 'Operations',
    roles: [
      { value: 'driver', label: 'Driver' },
      { value: 'manager', label: 'Manager' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'hr_app',
    label: 'Headcount',
    labelKey: 'portal.headcount',
    href: 'https://headcount.countrylion.co.uk',
    iconKey: 'headcount',
    category: 'People & Training',
    roles: [
      { value: 'staff', label: 'Staff' },
      { value: 'manager', label: 'Manager' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'cpc_app',
    label: 'CPC Training',
    labelKey: 'portal.cpc',
    href: 'https://cpc.countrylion.co.uk',
    iconKey: 'cpc',
    category: 'People & Training',
    roles: [
      { value: 'driver', label: 'Driver' },
      { value: 'trainer', label: 'Trainer' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'tyre_app',
    label: 'Tyre Tracker',
    labelKey: 'portal.tyres',
    href: 'https://tyres.countrylion.co.uk',
    iconKey: 'tyres',
    category: 'Fleet & Safety',
    roles: [
      { value: 'fitter', label: 'Fitter' },
      { value: 'manager', label: 'Manager' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'cleaning_app',
    label: 'Vehicle Cleaning',
    labelKey: 'portal.cleaning',
    href: 'https://cleaning.countrylion.co.uk',
    iconKey: 'cleaning',
    category: 'Fleet & Safety',
    roles: [
      { value: 'driver', label: 'Driver' },
      { value: 'manager', label: 'Manager' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'contracts_app',
    label: 'Contracts Portal',
    labelKey: 'portal.contracts',
    href: 'https://contracts.countrylion.co.uk',
    iconKey: 'contracts',
    category: 'Operations',
    roles: [
      { value: 'manager', label: 'Manager' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'compliance_app',
    label: 'Weekend Availability',
    labelKey: 'portal.compliance',
    href: 'https://compliance.countrylion.co.uk',
    iconKey: 'compliance',
    category: 'Operations',
    roles: [
      { value: 'user', label: 'User' },
      { value: 'manager', label: 'Manager' },
      { value: 'planner', label: 'Planner' },
      { value: 'payroll', label: 'Payroll' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'attendance_app',
    label: 'Attendance',
    labelKey: 'portal.attendance',
    href: 'https://attendance.countrylion.co.uk',
    iconKey: 'attendance',
    category: 'People & Training',
    roles: [
      { value: 'employee', label: 'Employee' },
      { value: 'manager', label: 'Manager' },
      { value: 'ops', label: 'Ops' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'training_app',
    label: 'Training',
    labelKey: 'portal.training',
    href: 'https://training.countrylion.co.uk',
    iconKey: 'training',
    category: 'People & Training',
    roles: [
      { value: 'employee', label: 'Employee' },
      { value: 'learner', label: 'Learner' },
      { value: 'manager', label: 'Manager' },
      { value: 'trainer', label: 'Trainer' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'holidays_app',
    label: 'Holidays',
    labelKey: 'portal.holidays',
    href: 'https://holidays.countrylion.co.uk',
    iconKey: 'holidays',
    category: 'People & Training',
    roles: [
      { value: 'employee', label: 'Employee' },
      { value: 'manager', label: 'Manager' },
      { value: 'hr', label: 'HR' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'events_app',
    label: 'Events Transport',
    labelKey: 'portal.events',
    href: 'https://events.countrylion.co.uk',
    iconKey: 'events',
    category: 'Operations',
    roles: [
      { value: 'driver', label: 'Driver' },
      { value: 'ops', label: 'Ops' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'vehicles_app',
    label: 'Vehicles',
    labelKey: 'portal.vehicles',
    href: 'https://vehicles.countrylion.co.uk',
    iconKey: 'vehicles',
    category: 'Fleet & Safety',
    roles: [
      { value: 'viewer', label: 'Viewer' },
      { value: 'manager', label: 'Manager' },
      { value: 'admin', label: 'Admin' },
    ],
  },
  {
    key: 'cases_app',
    label: 'People Cases',
    labelKey: 'portal.peopleCases',
    href: null,
    iconKey: 'cases',
    category: 'HR',
    roles: [
      { value: 'manager', label: 'Manager' },
      { value: 'hr', label: 'HR' },
      { value: 'admin', label: 'Admin' },
    ],
  },
];

export const PORTAL_KEYS = KNOWN_PORTALS.map((p) => p.key);

export const EXTERNAL_PORTALS = KNOWN_PORTALS.filter((p) => Boolean(p.href));

export function formatPortalRole(role) {
  if (!role) return '';
  return String(role).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Resolve sorted list of external Country Lion portals the signed-in user can access.
 */
export function getAccessibleExternalPortals(user, t = null) {
  const access = user?.portalsAccess || {};
  return EXTERNAL_PORTALS
    .map((portal) => {
      const rawRole = portal.key === 'mentoring_app'
        ? (access.mentoring_app || access.mentor)
        : access[portal.key];
      const role = typeof rawRole === 'string' ? rawRole.trim() : '';
      if (!role) return null;
      const translated = t && portal.labelKey ? t(portal.labelKey) : '';
      const label = translated && translated !== portal.labelKey ? translated : portal.label;
      return {
        key: portal.key,
        label,
        role,
        roleLabel: formatPortalRole(role),
        href: portal.href,
        iconKey: portal.iconKey,
        category: portal.category,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }));
}

export function buildPortalsAccessFromMatrixRow(row = {}) {
  const access = {};
  PORTAL_KEYS.forEach((key) => {
    const role = row[key];
    if (typeof role === 'string' && role.trim()) {
      access[key] = role.trim();
    }
  });
  return access;
}

export function matrixRowFromUser(user) {
  const row = Object.fromEntries(PORTAL_KEYS.map((key) => [key, '']));
  const existing = user?.portalsAccess || {};
  PORTAL_KEYS.forEach((key) => {
    const role = existing[key];
    if (typeof role === 'string' && role.trim()) {
      row[key] = role.trim();
    }
  });
  return row;
}

export function defaultRoleForPortal(portalKey) {
  const portal = KNOWN_PORTALS.find((p) => p.key === portalKey);
  return portal?.roles?.[0]?.value || '';
}
