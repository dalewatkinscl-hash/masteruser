/** Portal definitions used across user admin screens, app switcher, and sidebar. */
export const KNOWN_PORTALS = [
  {
    key: 'master_admin',
    label: 'Master Admin',
    labelKey: 'portal.admin',
    href: null,
    iconKey: 'admin',
    category: 'Admin',
    roles: [
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full administrator across Employee Portal, Portal Access Matrix, user accounts, HR records, and all connected portals.',
      },
    ],
  },
  {
    key: 'mentoring_app',
    label: 'Onboarding',
    labelKey: 'portal.mentor',
    href: 'https://mentor.countrylion.co.uk',
    iconKey: 'mentor',
    category: 'Training & Development',
    roles: [
      {
        value: 'candidate',
        label: 'Candidate',
        description: 'Pre-employment onboarding view for job applicants completing initial starter steps.',
      },
      {
        value: 'new_starter',
        label: 'New Starter',
        description: 'Access to personal new-starter checklist, induction steps, and assigned mentor details.',
      },
      {
        value: 'trainee',
        label: 'Trainee',
        description: 'Access to trainee driving/role onboarding checklists, progress tracking, and mentor feedback.',
      },
      {
        value: 'mentor',
        label: 'Mentor',
        description: 'View assigned trainees and sign off onboarding tasks, assessments, and mentoring logs.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Onboarding portal control: manage all starters, mentor pairings, checklists, and templates.',
      },
    ],
  },
  {
    key: 'assessment_app',
    label: 'Assessment',
    labelKey: 'portal.assessment',
    href: 'https://assessments.countrylion.co.uk',
    iconKey: 'assessment',
    category: 'Training & Development',
    roles: [
      {
        value: 'learner',
        label: 'Learner',
        description: 'Complete assigned driving/safety assessments and view personal assessment results.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Manage assessment questions, review all staff scores, and administer assessment records.',
      },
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
      {
        value: 'driver',
        label: 'Driver',
        description: 'View assigned route details, stops, schedules, and run sheets in the Routes portal.',
      },
      {
        value: 'manager',
        label: 'Manager',
        description: 'Create and edit routes, manage allocations, and view operational run displays.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Routes admin: manage all routes, depot displays, PSVAIR settings, and organisations.',
      },
    ],
  },
  {
    key: 'hr_app',
    label: 'Headcount',
    labelKey: 'portal.headcount',
    href: 'https://headcount.countrylion.co.uk/driver-vehicle-count',
    iconKey: 'headcount',
    category: 'People & HR',
    roles: [
      {
        value: 'staff',
        label: 'Staff',
        description: 'Read-only access to the external Headcount / Driver-Vehicle Count portal (does not grant Employee Portal HR directory).',
      },
      {
        value: 'manager',
        label: 'Manager',
        description: 'Access Headcount portal AND view/edit all employee profiles, milestones, roll calls, probation & appraisals in Employee Portal.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full HR Dashboard & Employee Portal HR access: full directory, milestones, roll calls, probation & appraisals.',
      },
    ],
  },
  {
    key: 'cpc_app',
    label: 'CPC Training',
    labelKey: 'portal.cpc',
    href: 'https://cpc.countrylion.co.uk',
    iconKey: 'cpc',
    category: 'Training & Development',
    roles: [
      {
        value: 'driver',
        label: 'Driver',
        description: 'View personal Driver CPC periodic training hours, upcoming courses, and completion history.',
      },
      {
        value: 'trainer',
        label: 'Trainer',
        description: 'Run CPC training courses, take registers, and record driver CPC attendance.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full CPC management: configure courses, manage trainers, track all driver compliance, and export reports.',
      },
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
      {
        value: 'fitter',
        label: 'Fitter',
        description: 'Log tyre inspections, tread depths, pressure checks, and tyre fitments/replacements on vehicles.',
      },
      {
        value: 'manager',
        label: 'Manager',
        description: 'Manage fleet tyre stock, review inspection logs, and action tyre defects or replacements.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Tyre Tracker administration across vehicles, stock, fitters, and compliance reports.',
      },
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
      {
        value: 'driver',
        label: 'Driver',
        description: 'Log completed vehicle cleans and view your own cleaning check history.',
      },
      {
        value: 'manager',
        label: 'Manager',
        description: 'Monitor fleet cleaning schedules, inspect overdue vehicles, and review staff cleaning logs.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Vehicle Cleaning admin: configure cleaning schedules, vehicles, and compliance exports.',
      },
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
      {
        value: 'manager',
        label: 'Manager',
        description: 'View and manage customer/school transport contracts, variations, and printable contract packs.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Contracts Portal administration including contract setup, pricing records, and settings.',
      },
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
      {
        value: 'user',
        label: 'User',
        description: 'Submit weekend availability and view your own weekend work schedule.',
      },
      {
        value: 'manager',
        label: 'Manager',
        description: 'Review staff weekend availability and manage weekend rota approvals.',
      },
      {
        value: 'planner',
        label: 'Planner',
        description: 'Allocate drivers to weekend work and build operational weekend schedules.',
      },
      {
        value: 'payroll',
        label: 'Payroll',
        description: 'Access weekend work logs and hours reports for payroll processing.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Weekend Availability control across users, rotas, planning, and payroll settings.',
      },
    ],
  },
  {
    key: 'attendance_app',
    label: 'Attendance',
    labelKey: 'portal.attendance',
    href: 'https://attendance.countrylion.co.uk',
    iconKey: 'attendance',
    category: 'People & HR',
    roles: [
      {
        value: 'employee',
        label: 'Employee',
        description: 'Clock/view personal attendance, lateness, and absence records.',
      },
      {
        value: 'manager',
        label: 'Manager',
        description: 'View and verify attendance records for your team and flag exceptions.',
      },
      {
        value: 'ops',
        label: 'Ops',
        description: 'Operations-wide view of daily attendance, driver sign-in status, and shift coverage.',
      },
      {
        value: 'finance',
        label: 'Finance',
        description: 'Read-only access to all attendance reports, irregularities, overtime approvals, presence, and pegboard without ability to authorise or dismiss.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Attendance portal administration: edit any record, manage rules, and export reports.',
      },
    ],
  },
  {
    key: 'training_app',
    label: 'Training',
    labelKey: 'portal.training',
    href: 'https://training.countrylion.co.uk',
    iconKey: 'training',
    category: 'Training & Development',
    roles: [
      {
        value: 'employee',
        label: 'Employee',
        description: 'View personal training records, certificates, and required refresher courses.',
      },
      {
        value: 'learner',
        label: 'Learner',
        description: 'Access assigned e-learning modules, inductions, and compliance courses.',
      },
      {
        value: 'manager',
        label: 'Manager',
        description: 'Track training completion and expiry alerts for managed staff.',
      },
      {
        value: 'trainer',
        label: 'Trainer',
        description: 'Deliver training sessions, verify practical sign-offs, and record completions.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Training portal administration: create courses, assign modules, and manage all records.',
      },
    ],
  },
  {
    key: 'holidays_app',
    label: 'Holidays',
    labelKey: 'portal.holidays',
    href: 'https://holidays.countrylion.co.uk',
    iconKey: 'holidays',
    category: 'People & HR',
    roles: [
      {
        value: 'employee',
        label: 'Employee',
        description: 'Request annual leave, view remaining holiday allowance, and check request status.',
      },
      {
        value: 'manager',
        label: 'Manager',
        description: 'Approve or decline leave requests for direct reports and view team leave calendar.',
      },
      {
        value: 'hr',
        label: 'HR',
        description: 'Oversee company-wide leave balances, accruals, cover conflicts, and HR holiday exports.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Holidays portal control: allowances, company blackout dates, BrightPay sync, and approvals.',
      },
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
      {
        value: 'driver',
        label: 'Driver',
        description: 'View allocated event shuttles, live pickup details, and route maps.',
      },
      {
        value: 'ops',
        label: 'Ops',
        description: 'Manage event jobs, assign vehicles/drivers, and monitor live event operations.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Events Transport administration: manage clients, event setups, drivers, and ops.',
      },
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
      {
        value: 'viewer',
        label: 'Viewer',
        description: 'Read-only access to fleet vehicle list, MOT/tax dates, and VOR status.',
      },
      {
        value: 'manager',
        label: 'Manager',
        description: 'Update vehicle records, defect/VOR status, inspections, and accident logs.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full Vehicles portal administration: add/retire fleet assets and manage compliance settings.',
      },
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
      {
        value: 'manager',
        label: 'Manager',
        description: 'Open and manage disciplinary, grievance, RTW, Samsara coaching & probation cases, plus accident & bonus access.',
      },
      {
        value: 'hr',
        label: 'HR',
        description: 'Full People Cases oversight (including HR-only records), appraisals, bonus deductions, and outcome letters.',
      },
      {
        value: 'admin',
        label: 'Admin',
        description: 'Full People Cases & HR administration including case deletion, active measures, appraisals, and templates.',
      },
    ],
  },
];

export const PORTAL_KEYS = KNOWN_PORTALS.map((p) => p.key);

export const EXTERNAL_PORTALS = KNOWN_PORTALS.filter((p) => Boolean(p.href));

export const EXTERNAL_PORTAL_CATEGORIES = [
  'People & HR',
  'Training & Development',
  'Operations',
  'Fleet & Safety',
];

export function groupExternalPortalsByCategory(portals = []) {
  const buckets = new Map();
  portals.forEach((portal) => {
    const cat = portal?.category || 'Other';
    if (!buckets.has(cat)) buckets.set(cat, []);
    buckets.get(cat).push(portal);
  });

  const ordered = [];
  EXTERNAL_PORTAL_CATEGORIES.forEach((cat) => {
    const items = buckets.get(cat);
    if (items?.length) {
      ordered.push({ category: cat, portals: items });
      buckets.delete(cat);
    }
  });

  Array.from(buckets.keys())
    .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
    .forEach((cat) => {
      ordered.push({ category: cat, portals: buckets.get(cat) });
    });

  return ordered;
}

export function formatPortalRole(role) {
  if (!role) return '';
  return String(role).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function hasAttendanceAdminPreview(user) {
  const access = user?.portalsAccess || {};
  const attendanceRole = typeof access.attendance_app === 'string'
    ? access.attendance_app.trim().toLowerCase()
    : '';
  return access.master_admin === 'admin'
    || Boolean(attendanceRole && attendanceRole !== 'none');
}

/**
 * Resolve sorted list of external Country Lion portals the signed-in user can access.
 */
export function getAccessibleExternalPortals(user, t = null) {
  const access = user?.portalsAccess || {};
  return EXTERNAL_PORTALS
    .map((portal) => {
      let role = '';
      if (portal.key === 'attendance_app') {
        if (!hasAttendanceAdminPreview(user)) return null;
        const explicitRole = typeof access.attendance_app === 'string' ? access.attendance_app.trim() : '';
        role = explicitRole || 'admin';
      } else {
        const rawRole = portal.key === 'mentoring_app'
          ? (access.mentoring_app || access.mentor)
          : access[portal.key];
        role = typeof rawRole === 'string' ? rawRole.trim() : '';
      }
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
