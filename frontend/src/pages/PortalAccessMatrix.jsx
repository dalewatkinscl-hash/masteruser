import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  KNOWN_PORTALS,
  PORTAL_KEYS,
  buildPortalsAccessFromMatrixRow,
  defaultRoleForPortal,
  matrixRowFromUser,
} from '../config/portals';
import { KNOWN_FEATURES, buildFeatureAccess, sanitizeFeatureAccessClient } from '../config/features';
import { getComplianceProfileId } from '../utils/portalAccess';

function Spinner({ className }) {
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

async function readJsonResponse(res) {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function rowsEqual(a, b) {
  return PORTAL_KEYS.every((key) => (a[key] || '') === (b[key] || ''));
}

function featuresEqual(a = {}, b = {}) {
  return KNOWN_FEATURES.every(({ key }) => Boolean(a[key]) === Boolean(b[key]));
}

function deriveInitialsFromName(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) {
    return parts[0].replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase();
  }
  const letters = parts
    .map((part) => part.replace(/[^a-zA-Z]/g, '')[0] || '')
    .join('')
    .toUpperCase();
  return letters.slice(0, 3);
}

function normalizeInitials(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

function getRolePillClass(roleValue) {
  if (!roleValue) return 'cl-matrix-pill-off';
  const r = String(roleValue).toLowerCase();
  if (r === 'admin') return 'cl-matrix-pill-admin';
  if (['manager', 'hr', 'ops', 'trainer', 'planner', 'payroll', 'mentor'].includes(r)) {
    return 'cl-matrix-pill-manager';
  }
  return 'cl-matrix-pill-staff';
}

const PORTAL_BY_KEY = Object.fromEntries(KNOWN_PORTALS.map((p) => [p.key, p]));

const SHORT_FEATURE_LABELS = {
  basic_employee_directory: 'Basic List',
  bonus_deductions: 'Bonus',
  finance_reports: 'Reports',
  prompt_bump_card: 'Bump Prompt',
};

const SHORT_PORTAL_LABELS = {
  master_admin: 'Master',
  hr_app: 'Headcount',
  cases_app: 'Cases',
  attendance_app: 'Attend.',
  holidays_app: 'Holidays',
  mentoring_app: 'Onboard',
  assessment_app: 'Assess.',
  cpc_app: 'CPC',
  training_app: 'Training',
  routes_app: 'Routes',
  contracts_app: 'Contracts',
  compliance_app: 'Wknd Avail',
  events_app: 'Events',
  tyre_app: 'Tyres',
  cleaning_app: 'Cleaning',
  vehicles_app: 'Vehicles',
};

const MATRIX_GROUPS = [
  {
    id: 'features',
    label: 'Features',
    accentBorder: 'border-t-2 border-t-emerald-500',
    headerText: 'text-emerald-600',
    items: KNOWN_FEATURES.map((f) => ({ kind: 'feature', feature: f })),
  },
  {
    id: 'admin_hr',
    label: 'Admin & People / HR',
    accentBorder: 'border-t-2 border-t-indigo-500',
    headerText: 'text-indigo-500',
    portalKeys: ['master_admin', 'hr_app', 'cases_app', 'attendance_app', 'holidays_app'],
  },
  {
    id: 'training',
    label: 'Training & Development',
    accentBorder: 'border-t-2 border-t-sky-500',
    headerText: 'text-sky-500',
    portalKeys: ['mentoring_app', 'assessment_app', 'cpc_app', 'training_app'],
  },
  {
    id: 'operations',
    label: 'Operations',
    accentBorder: 'border-t-2 border-t-violet-500',
    headerText: 'text-violet-500',
    portalKeys: ['routes_app', 'contracts_app', 'compliance_app', 'events_app'],
    includeWaInitialsAfter: 'compliance_app',
  },
  {
    id: 'fleet',
    label: 'Fleet & Safety',
    accentBorder: 'border-t-2 border-t-teal-500',
    headerText: 'text-teal-500',
    portalKeys: ['tyre_app', 'cleaning_app', 'vehicles_app'],
  },
];

function buildResolvedGroups(activeGroupFilter) {
  const assignedPortalKeys = new Set();
  const resolved = MATRIX_GROUPS.map((group) => {
    if (group.items) {
      return { ...group, columns: group.items };
    }
    const columns = [];
    (group.portalKeys || []).forEach((key) => {
      const portal = PORTAL_BY_KEY[key];
      if (!portal) return;
      assignedPortalKeys.add(key);
      columns.push({ kind: 'portal', portal });
      if (group.includeWaInitialsAfter === key) {
        columns.push({ kind: 'wa_initials' });
      }
    });
    return { ...group, columns };
  });

  // Safety net: ensure any future portal added to KNOWN_PORTALS still displays cleanly.
  const ungrouped = KNOWN_PORTALS.filter((p) => !assignedPortalKeys.has(p.key));
  if (ungrouped.length > 0) {
    resolved.push({
      id: 'other',
      label: 'Other Portals',
      accentBorder: 'border-t-2 border-t-slate-400',
      headerText: 'text-cl-muted',
      columns: ungrouped.map((portal) => ({ kind: 'portal', portal })),
    });
  }

  return resolved.filter(
    (g) => g.columns.length > 0 && (activeGroupFilter === 'all' || g.id === activeGroupFilter),
  );
}

export default function PortalAccessMatrix() {
  const [users, setUsers] = useState([]);
  const [accessByUid, setAccessByUid] = useState({});
  const [initialByUid, setInitialByUid] = useState({});
  const [featureByUid, setFeatureByUid] = useState({});
  const [initialFeatureByUid, setInitialFeatureByUid] = useState({});
  const [complianceInitialsByUid, setComplianceInitialsByUid] = useState({});
  const [initialComplianceInitialsByUid, setInitialComplianceInitialsByUid] = useState({});
  const [columnDefaults, setColumnDefaults] = useState(() =>
    Object.fromEntries(PORTAL_KEYS.map((key) => [key, defaultRoleForPortal(key)])),
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [activeOnly, setActiveOnly] = useState(true);
  const [modifiedOnly, setModifiedOnly] = useState(false);
  const [sortAsc, setSortAsc] = useState(true);
  const [groupFilter, setGroupFilter] = useState('all');
  const [waMenuOpen, setWaMenuOpen] = useState(false);
  const [activePicker, setActivePicker] = useState(null);
  const scrollContainerRef = useRef(null);

  useEffect(() => {
    if (!activePicker) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setActivePicker(null);
    };
    const onResize = () => setActivePicker(null);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [activePicker]);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError('');
        const response = await fetch('/api/getUsers', { credentials: 'include' });
        const data = (await readJsonResponse(response)) || {};
        if (!response.ok) throw new Error(data.error || 'Failed to load users.');
        const list = data.users ?? [];
        const matrix = {};
        const features = {};
        const initials = {};
        list.forEach((user) => {
          matrix[user.uid] = matrixRowFromUser(user);
          features[user.uid] = buildFeatureAccess(user.featureAccess || {});
          initials[user.uid] = getComplianceProfileId(user.portalMappings || {});
        });
        setUsers(list);
        setAccessByUid(matrix);
        setInitialByUid(matrix);
        setFeatureByUid(features);
        setInitialFeatureByUid(features);
        setComplianceInitialsByUid(initials);
        setInitialComplianceInitialsByUid(initials);
      } catch (err) {
        setError(err.message || 'Failed to load users.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const departments = useMemo(() => {
    const set = new Set();
    users.forEach((u) => {
      const dept = String(u.employeeProfile?.department || '').trim();
      if (dept) set.add(dept);
    });
    return [...set].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  }, [users]);

  const dirtySet = useMemo(() => {
    const uids = new Set([
      ...Object.keys(accessByUid),
      ...Object.keys(featureByUid),
      ...Object.keys(complianceInitialsByUid),
    ]);
    const dirty = new Set();
    uids.forEach((uid) => {
      const accessDirty =
        initialByUid[uid] && !rowsEqual(accessByUid[uid] || {}, initialByUid[uid] || {});
      const featureDirty = !featuresEqual(
        featureByUid[uid] || {},
        initialFeatureByUid[uid] || {},
      );
      const initialsDirty =
        (complianceInitialsByUid[uid] || '') !== (initialComplianceInitialsByUid[uid] || '');
      if (accessDirty || featureDirty || initialsDirty) dirty.add(uid);
    });
    return dirty;
  }, [
    accessByUid,
    initialByUid,
    featureByUid,
    initialFeatureByUid,
    complianceInitialsByUid,
    initialComplianceInitialsByUid,
  ]);

  const dirtyUids = useMemo(() => [...dirtySet], [dirtySet]);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...users]
      .filter((user) => !activeOnly || user.isActive !== false)
      .filter((user) => !departmentFilter || (user.employeeProfile?.department || '') === departmentFilter)
      .filter((user) => !modifiedOnly || dirtySet.has(user.uid))
      .filter((user) => {
        if (!term) return true;
        const name = (user.fullName || '').toLowerCase();
        const email = (user.email || '').toLowerCase();
        const dept = (user.employeeProfile?.department || '').toLowerCase();
        const role = (user.employeeProfile?.jobRole || '').toLowerCase();
        const initials = (complianceInitialsByUid[user.uid] || '').toLowerCase();
        return (
          name.includes(term)
          || email.includes(term)
          || dept.includes(term)
          || role.includes(term)
          || initials.includes(term)
        );
      })
      .sort((a, b) => {
        const cmp = (a.fullName || a.email || '').localeCompare(b.fullName || b.email || '', undefined, {
          sensitivity: 'base',
        });
        return sortAsc ? cmp : -cmp;
      });
  }, [users, activeOnly, departmentFilter, modifiedOnly, dirtySet, search, complianceInitialsByUid, sortAsc]);

  const visibleGroups = useMemo(() => buildResolvedGroups(groupFilter), [groupFilter]);
  const flatColumns = useMemo(
    () => visibleGroups.flatMap((group) => group.columns),
    [visibleGroups],
  );

  // Per-column counts across currently visible users
  const columnCounts = useMemo(() => {
    const counts = {};
    KNOWN_FEATURES.forEach((f) => {
      counts[`feature:${f.key}`] = filteredUsers.filter(
        (u) => Boolean(featureByUid[u.uid]?.[f.key]),
      ).length;
    });
    KNOWN_PORTALS.forEach((p) => {
      counts[`portal:${p.key}`] = filteredUsers.filter(
        (u) => Boolean(accessByUid[u.uid]?.[p.key]),
      ).length;
    });
    counts.wa_initials = filteredUsers.filter(
      (u) => Boolean((complianceInitialsByUid[u.uid] || '').trim()),
    ).length;
    return counts;
  }, [filteredUsers, featureByUid, accessByUid, complianceInitialsByUid]);

  function setUserFeature(uid, featureKey, enabled) {
    setFeatureByUid((prev) => ({
      ...prev,
      [uid]: {
        ...(prev[uid] || buildFeatureAccess()),
        [featureKey]: Boolean(enabled),
      },
    }));
  }

  function setUserPortalRole(uid, portalKey, role) {
    setAccessByUid((prev) => ({
      ...prev,
      [uid]: {
        ...prev[uid],
        [portalKey]: role || '',
      },
    }));
  }

  function setComplianceInitials(uid, value) {
    setComplianceInitialsByUid((prev) => ({
      ...prev,
      [uid]: normalizeInitials(value),
    }));
  }

  function selectAllColumn(portalKey) {
    setAccessByUid((prev) => {
      const next = { ...prev };
      const role = columnDefaults[portalKey] || defaultRoleForPortal(portalKey);
      filteredUsers.forEach((user) => {
        if (!next[user.uid]) return;
        next[user.uid] = { ...next[user.uid], [portalKey]: role };
      });
      return next;
    });
  }

  function clearAllColumn(portalKey) {
    setAccessByUid((prev) => {
      const next = { ...prev };
      filteredUsers.forEach((user) => {
        if (!next[user.uid]) return;
        next[user.uid] = { ...next[user.uid], [portalKey]: '' };
      });
      return next;
    });
  }

  function selectAllFeature(featureKey, enabled) {
    setFeatureByUid((prev) => {
      const next = { ...prev };
      filteredUsers.forEach((user) => {
        next[user.uid] = {
          ...(next[user.uid] || buildFeatureAccess()),
          [featureKey]: enabled,
        };
      });
      return next;
    });
  }

  function autoFillComplianceInitials({ overwrite = false } = {}) {
    setComplianceInitialsByUid((prev) => {
      const next = { ...prev };
      const used = new Set(
        Object.values(next)
          .map((value) => normalizeInitials(value))
          .filter(Boolean),
      );

      filteredUsers.forEach((user) => {
        const current = normalizeInitials(next[user.uid]);
        if (current && !overwrite) return;

        if (current && overwrite) {
          used.delete(current);
        }

        let candidate = deriveInitialsFromName(user.fullName || user.email || '');
        if (!candidate) return;

        if (used.has(candidate)) {
          const base = candidate;
          let suffix = 2;
          while (used.has(`${base}${suffix}`.slice(0, 6)) && suffix < 50) {
            suffix += 1;
          }
          candidate = `${base}${suffix}`.slice(0, 6);
        }

        next[user.uid] = candidate;
        used.add(candidate);
      });

      return next;
    });
    setWaMenuOpen(false);
  }

  function clearVisibleComplianceInitials() {
    setComplianceInitialsByUid((prev) => {
      const next = { ...prev };
      filteredUsers.forEach((user) => {
        next[user.uid] = '';
      });
      return next;
    });
    setWaMenuOpen(false);
  }

  function resetChanges() {
    setAccessByUid(initialByUid);
    setFeatureByUid(initialFeatureByUid);
    setComplianceInitialsByUid(initialComplianceInitialsByUid);
    setModifiedOnly(false);
    setSuccess('');
    setError('');
  }

  async function handleSave() {
    if (dirtyUids.length === 0) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updates = dirtyUids.map((uid) => {
        const portalsAccess = buildPortalsAccessFromMatrixRow(
          accessByUid[uid] || initialByUid[uid] || {},
        );
        const featureAccess = sanitizeFeatureAccessClient(
          featureByUid[uid] || initialFeatureByUid[uid] || {},
        );
        const initials = normalizeInitials(complianceInitialsByUid[uid]);
        const update = { uid, portalsAccess, featureAccess };
        if (initials || initialComplianceInitialsByUid[uid]) {
          update.portalMappings = {
            compliance_app: { profileId: initials },
          };
        }
        return update;
      });

      const response = await fetch('/api/adminBulkUpdatePortals', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ updates }),
      });
      const data = (await readJsonResponse(response)) || {};
      if (!response.ok) throw new Error(data.error || 'Failed to save portal access.');

      const nextInitialAccess = { ...initialByUid };
      const nextInitialFeatures = { ...initialFeatureByUid };
      const nextInitialInitials = { ...initialComplianceInitialsByUid };
      dirtyUids.forEach((uid) => {
        nextInitialAccess[uid] = { ...(accessByUid[uid] || {}) };
        nextInitialFeatures[uid] = { ...(featureByUid[uid] || buildFeatureAccess()) };
        nextInitialInitials[uid] = normalizeInitials(complianceInitialsByUid[uid]);
      });
      setInitialByUid(nextInitialAccess);
      setInitialFeatureByUid(nextInitialFeatures);
      setInitialComplianceInitialsByUid(nextInitialInitials);
      setComplianceInitialsByUid((prev) => ({ ...prev, ...nextInitialInitials }));
      setModifiedOnly(false);
      setSuccess(`Saved portal access for ${data.updatedCount ?? dirtyUids.length} user(s).`);
    } catch (err) {
      setError(err.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-4.25rem)] flex flex-col overflow-hidden">
      {/* Compact Top Header + Controls (stays fixed above frozen table viewport) */}
      <div className="shrink-0 px-4 sm:px-6 pt-4 pb-3 border-b border-cl-border bg-cl-elevated space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-cl-fg tracking-tight">
                Portal Access Matrix
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-cl-surface border border-cl-border text-cl-muted">
                {filteredUsers.length} of {users.length} users
              </span>
            </div>
            <p className="text-xs sm:text-sm text-cl-muted mt-0.5">
              All features and portal access levels per employee. Frozen headers and User column stay pinned while scrolling.
            </p>
          </div>

          {/* Inline colour legend */}
          <div className="hidden lg:flex items-center gap-2 text-[11px] font-semibold">
            <span className="px-2 py-0.5 rounded-md border cl-matrix-pill-admin">Admin</span>
            <span className="px-2 py-0.5 rounded-md border cl-matrix-pill-manager">Manager / HR / Ops</span>
            <span className="px-2 py-0.5 rounded-md border cl-matrix-pill-staff">Staff / Driver</span>
            <span className="px-2 py-0.5 rounded-md border cl-matrix-pill-feature-on">Feature On</span>
          </div>
        </div>

        {(error || success) && (
          <div className="flex flex-col gap-2">
            {error && (
              <div className="px-3.5 py-2 bg-rose-500/10 border border-rose-500/30 rounded-lg flex items-center justify-between gap-2">
                <p className="text-rose-400 text-xs sm:text-sm">{error}</p>
                <button type="button" onClick={() => setError('')} className="text-xs text-cl-muted underline">
                  Dismiss
                </button>
              </div>
            )}
            {success && (
              <div className="px-3.5 py-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg flex items-center justify-between gap-2">
                <p className="text-emerald-400 text-xs sm:text-sm">{success}</p>
                <button type="button" onClick={() => setSuccess('')} className="text-xs text-cl-muted underline">
                  Dismiss
                </button>
              </div>
            )}
          </div>
        )}

        {/* Filter Toolbar + Section Focus Pills */}
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, role, dept, initials…"
            className="cl-input w-full sm:w-56 rounded-lg px-3 py-1.5 text-sm min-h-9"
          />

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
            className="cl-input w-auto min-w-[150px] rounded-lg px-2.5 py-1.5 text-sm min-h-9"
          >
            <option value="">All departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-cl-fg cursor-pointer px-1.5">
            <input
              type="checkbox"
              checked={activeOnly}
              onChange={(e) => setActiveOnly(e.target.checked)}
              className="checkbox checkbox-xs checkbox-primary"
            />
            Active only
          </label>

          {dirtyUids.length > 0 && (
            <label className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-amber-500 cursor-pointer px-1.5">
              <input
                type="checkbox"
                checked={modifiedOnly}
                onChange={(e) => setModifiedOnly(e.target.checked)}
                className="checkbox checkbox-xs checkbox-warning"
              />
              Modified ({dirtyUids.length})
            </label>
          )}

          {/* Section / Group jump pills */}
          <div className="flex flex-wrap items-center gap-1 lg:ml-auto">
            {[
              { id: 'all', label: 'All Columns' },
              { id: 'features', label: 'Features' },
              { id: 'admin_hr', label: 'Admin & HR' },
              { id: 'training', label: 'Training' },
              { id: 'operations', label: 'Operations' },
              { id: 'fleet', label: 'Fleet & Safety' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupFilter(tab.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                  groupFilter === tab.id
                    ? 'cl-keep-white bg-indigo-600 text-white border-indigo-600'
                    : 'border-cl-border bg-cl-surface text-cl-muted hover:text-cl-fg hover:bg-cl-surface-hover'
                }`}
              >
                {tab.label}
              </button>
            ))}

            {/* Compact WA Initials tool menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setWaMenuOpen((prev) => !prev)}
                className="px-2.5 py-1 rounded-full text-xs font-medium border border-cl-border bg-cl-surface text-cl-fg hover:bg-cl-surface-hover"
                title="Weekend Availability initials batch tools"
              >
                WA Initials Tools ▾
              </button>
              {waMenuOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Close WA Initials menu"
                    onClick={() => setWaMenuOpen(false)}
                    className="fixed inset-0 z-40 cursor-default"
                  />
                  <div className="absolute right-0 top-full mt-1.5 z-50 w-56 rounded-xl border border-[#1a2540] bg-[var(--cl-card-bg)] shadow-xl p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => autoFillComplianceInitials({ overwrite: false })}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-cl-fg hover:bg-cl-surface"
                    >
                      Auto-fill empty initials
                    </button>
                    <button
                      type="button"
                      onClick={() => autoFillComplianceInitials({ overwrite: true })}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-cl-fg hover:bg-cl-surface"
                    >
                      Re-fill all visible initials
                    </button>
                    <button
                      type="button"
                      onClick={clearVisibleComplianceInitials}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs text-rose-400 hover:bg-cl-surface"
                    >
                      Clear visible initials
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dual Frozen-Pane Scroll Viewport */}
      <div
        ref={scrollContainerRef}
        onScroll={() => {
          if (activePicker) setActivePicker(null);
        }}
        className="flex-1 min-h-0 overflow-auto relative scrollbar-thin px-2 sm:px-4 py-2"
      >
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Spinner className="animate-spin h-8 w-8 text-indigo-500" />
          </div>
        ) : (
          <div className="inline-block min-w-full align-middle rounded-xl border border-[#1a2540] overflow-visible bg-[var(--cl-card-bg)] shadow-cl-card">
            <table className="w-max min-w-full border-separate border-spacing-0 table-fixed">
              <thead>
                {/* Row 1: Category Group Headers (sticky top-0) */}
                <tr className="h-7">
                  <th
                    rowSpan={2}
                    className="sticky left-0 top-0 z-50 cl-matrix-sticky-head cl-matrix-sticky-col border-b border-r border-[#1a2540] px-2.5 py-2 text-left align-bottom w-[158px] min-w-[148px] max-w-[172px]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => setSortAsc((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-cl-fg hover:text-indigo-400"
                        title="Toggle alphabetical sort"
                      >
                        <span>Employee</span>
                        <span className="text-[10px] font-mono text-cl-muted">
                          {sortAsc ? '↑ A–Z' : '↓ Z–A'}
                        </span>
                      </button>
                      <span className="text-[10px] font-mono text-cl-muted">
                        {filteredUsers.length}
                      </span>
                    </div>
                  </th>

                  {visibleGroups.map((group) => (
                    <th
                      key={group.id}
                      colSpan={group.columns.length}
                      className={`sticky top-0 z-30 h-7 whitespace-nowrap cl-matrix-sticky-head border-b border-r border-[#1a2540] px-2 py-0.5 text-left text-[10px] font-bold uppercase tracking-[0.1em] ${group.accentBorder} ${group.headerText}`}
                    >
                      {group.label}
                    </th>
                  ))}
                </tr>

                {/* Row 2: Feature, Portal & WA Initials Columns (sticky top-7) */}
                <tr>
                  {flatColumns.map((col) => {
                    if (col.kind === 'feature') {
                      const f = col.feature;
                      const shortLabel = SHORT_FEATURE_LABELS[f.key] || f.label;
                      const count = columnCounts[`feature:${f.key}`] || 0;
                      return (
                        <th
                          key={`feat-${f.key}`}
                          title={`${f.label} — ${f.description}`}
                          className="sticky top-7 z-30 cl-matrix-sticky-subhead border-b border-r border-[#1a2540] px-0.5 py-1.5 text-center align-top w-[58px] min-w-[56px] max-w-[64px]"
                        >
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-[10px] font-semibold text-cl-fg leading-tight truncate max-w-[54px]">
                              {shortLabel}
                            </span>
                            <span className="px-1 rounded text-[9px] font-mono bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                              {count}
                            </span>
                            <div className="flex items-center justify-center gap-1 pt-0.5">
                              <button
                                type="button"
                                onClick={() => selectAllFeature(f.key, true)}
                                className="text-[9px] font-medium text-emerald-500 hover:underline"
                                title={`Enable ${f.label} for all visible users`}
                              >
                                All
                              </button>
                              <button
                                type="button"
                                onClick={() => selectAllFeature(f.key, false)}
                                className="text-[9px] text-cl-muted hover:underline"
                                title={`Disable ${f.label} for all visible users`}
                              >
                                Off
                              </button>
                            </div>
                          </div>
                        </th>
                      );
                    }

                    if (col.kind === 'wa_initials') {
                      const count = columnCounts.wa_initials || 0;
                      return (
                        <th
                          key="wa-initials"
                          className="sticky top-7 z-30 cl-matrix-sticky-subhead border-b border-r border-[#1a2540] px-0.5 py-1.5 text-center align-top w-[48px] min-w-[46px] max-w-[52px]"
                          title="Weekend Availability driver/user initials mapping"
                        >
                          <div className="flex flex-col items-center gap-0.5">
                            <span className="text-[10px] font-semibold text-cl-fg leading-tight truncate max-w-[44px]">
                              WA Init.
                            </span>
                            <span className="px-1 rounded text-[9px] font-mono bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                              {count}
                            </span>
                            <span className="text-[9px] font-normal text-cl-muted">ID</span>
                          </div>
                        </th>
                      );
                    }

                    const portal = col.portal;
                    const shortLabel = SHORT_PORTAL_LABELS[portal.key] || portal.label;
                    const count = columnCounts[`portal:${portal.key}`] || 0;
                    const singleRole = portal.roles.length === 1;
                    return (
                      <th
                        key={`portal-${portal.key}`}
                        title={`${portal.label} (${count} active in view)`}
                        className="sticky top-7 z-30 cl-matrix-sticky-subhead border-b border-r border-[#1a2540] px-0.5 py-1.5 text-center align-top w-[58px] min-w-[56px] max-w-[64px]"
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          <div className="flex items-center justify-center gap-0.5 max-w-[56px]">
                            <span className="text-[10px] font-semibold text-cl-fg leading-tight truncate">
                              {shortLabel}
                            </span>
                            <span className="text-[9px] font-mono text-cl-muted shrink-0">
                              {count}
                            </span>
                          </div>
                          {!singleRole ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setActivePicker((prev) =>
                                  prev?.mode === 'column_default' && prev?.portal?.key === portal.key
                                    ? null
                                    : {
                                        mode: 'column_default',
                                        portal,
                                        currentRole: columnDefaults[portal.key] || '',
                                        anchorRect: rect,
                                      },
                                );
                              }}
                              aria-label={`Default bulk role for ${portal.label}`}
                              title={`Click to pick default role for "${portal.label}" (hover roles to see what they grant)`}
                              className="h-5 w-[52px] px-1 rounded border border-[#1a2540] bg-[var(--cl-input-bg)] text-cl-muted hover:text-cl-fg text-[9px] font-medium truncate"
                            >
                              {portal.roles.find((r) => r.value === columnDefaults[portal.key])?.label || 'Pick'} ▾
                            </button>
                          ) : (
                            <span className="h-5 leading-5 text-[9px] font-normal text-cl-muted">
                              {portal.roles[0]?.label}
                            </span>
                          )}
                          <div className="flex items-center justify-center gap-1 pt-0.5">
                            <button
                              type="button"
                              title={`Grant ${columnDefaults[portal.key] || defaultRoleForPortal(portal.key)} on ${portal.label} to all visible users`}
                              onClick={() => selectAllColumn(portal.key)}
                              className="text-[9px] font-medium text-indigo-400 hover:underline"
                            >
                              All
                            </button>
                            <button
                              type="button"
                              title={`Clear ${portal.label} access for all visible users`}
                              onClick={() => clearAllColumn(portal.key)}
                              className="text-[9px] text-cl-muted hover:underline"
                            >
                              Off
                            </button>
                          </div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={1 + flatColumns.length}
                      className="px-6 py-12 text-center text-sm text-cl-muted"
                    >
                      No users match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const row = accessByUid[user.uid] || matrixRowFromUser(user);
                    const initialRow = initialByUid[user.uid] || {};
                    const features = featureByUid[user.uid] || buildFeatureAccess();
                    const initialFeatures = initialFeatureByUid[user.uid] || {};
                    const isDirty = dirtySet.has(user.uid);
                    const isMasterAdmin = row.master_admin === 'admin';

                    const activePortalCount = PORTAL_KEYS.filter((k) => Boolean(row[k])).length;
                    const activeFeatureCount = KNOWN_FEATURES.filter((f) =>
                      Boolean(features[f.key]),
                    ).length;

                    const roleDept = [
                      user.employeeProfile?.jobRole,
                      user.employeeProfile?.department,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    const rowSummaryTitle = `${user.fullName || user.email || ''}${roleDept ? ` (${roleDept})` : ''} — ${activePortalCount} portal${activePortalCount === 1 ? '' : 's'}, ${activeFeatureCount} feature${activeFeatureCount === 1 ? '' : 's'}`;

                    return (
                      <tr
                        key={user.uid}
                        className={`cl-matrix-row ${isDirty ? 'cl-matrix-row--dirty' : ''}`}
                      >
                        {/* Frozen Left User Column */}
                        <td
                          title={rowSummaryTitle}
                          className="sticky left-0 z-20 cl-matrix-sticky-col border-b border-r border-[#1a2540] px-2.5 py-1 align-middle w-[158px] min-w-[148px] max-w-[172px]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              {isDirty && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                                  title="Unsaved changes"
                                />
                              )}
                              <Link
                                to={`/dashboard/hr/employees/${user.uid}`}
                                className="text-xs font-semibold text-cl-fg hover:text-indigo-400 hover:underline truncate"
                              >
                                {user.fullName || '—'}
                              </Link>
                              {user.isActive === false && (
                                <span className="ml-auto shrink-0 px-1 rounded text-[9px] font-medium bg-amber-500/15 text-amber-500 border border-amber-500/30">
                                  Off
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-cl-muted truncate">
                              {roleDept || user.email || '—'}
                            </p>
                          </div>
                        </td>

                        {/* Access Level & Feature Cells */}
                        {flatColumns.map((col) => {
                          if (col.kind === 'feature') {
                            const f = col.feature;
                            const enabled = Boolean(features[f.key]);
                            const inherited = !enabled && isMasterAdmin;
                            const cellDirty = enabled !== Boolean(initialFeatures[f.key]);

                            return (
                              <td
                                key={`cell-feat-${user.uid}-${f.key}`}
                                className="border-b border-r border-[#1a2540] px-0.5 py-1 text-center align-middle w-[58px] min-w-[56px] max-w-[64px]"
                              >
                                <button
                                  type="button"
                                  onClick={() => setUserFeature(user.uid, f.key, !enabled)}
                                  title={
                                    inherited
                                      ? `${user.fullName} · ${f.label}: Inherited from Master Admin (click to save explicitly)`
                                      : `${user.fullName} · ${f.label}: ${enabled ? 'Enabled' : 'Disabled'}`
                                  }
                                  className={`h-6 w-[50px] px-1 rounded-md border text-[10px] font-semibold transition-all truncate ${
                                    enabled
                                      ? 'cl-matrix-pill-feature-on'
                                      : inherited
                                        ? 'cl-matrix-pill-inherited'
                                        : 'cl-matrix-pill-off hover:border-cl-border-hover'
                                  } ${cellDirty ? 'ring-2 ring-amber-400/80' : ''}`}
                                >
                                  {enabled ? '✓ On' : inherited ? 'Adm*' : '—'}
                                </button>
                              </td>
                            );
                          }

                          if (col.kind === 'wa_initials') {
                            const initialsDirty =
                              (complianceInitialsByUid[user.uid] || '')
                              !== (initialComplianceInitialsByUid[user.uid] || '');
                            return (
                              <td
                                key={`cell-wa-${user.uid}`}
                                className="border-b border-r border-[#1a2540] px-0.5 py-1 text-center align-middle w-[48px] min-w-[46px] max-w-[52px]"
                              >
                                <input
                                  value={complianceInitialsByUid[user.uid] || ''}
                                  onChange={(e) => setComplianceInitials(user.uid, e.target.value)}
                                  placeholder="—"
                                  maxLength={6}
                                  aria-label={`${user.fullName} Weekend Availability initials`}
                                  className={`cl-input w-[40px] h-6 text-center text-[10px] font-semibold rounded-md px-0.5 uppercase ${
                                    initialsDirty ? 'ring-2 ring-amber-400/80' : ''
                                  }`}
                                />
                              </td>
                            );
                          }

                          const portal = col.portal;
                          const roleVal = row[portal.key] || '';
                          const initialRoleVal = initialRow[portal.key] || '';
                          const cellDirty = roleVal !== initialRoleVal;
                          const roleLabel =
                            portal.roles.find((r) => r.value === roleVal)?.label || '—';
                          const isPickerOpen =
                            activePicker?.mode === 'cell'
                            && activePicker?.uid === user.uid
                            && activePicker?.portal?.key === portal.key;

                          return (
                            <td
                              key={`cell-portal-${user.uid}-${portal.key}`}
                              className="border-b border-r border-[#1a2540] px-0.5 py-1 text-center align-middle w-[58px] min-w-[56px] max-w-[64px]"
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  setActivePicker((prev) =>
                                    prev?.mode === 'cell'
                                    && prev?.uid === user.uid
                                    && prev?.portal?.key === portal.key
                                      ? null
                                      : {
                                          mode: 'cell',
                                          uid: user.uid,
                                          userName: user.fullName || user.email || 'User',
                                          portal,
                                          currentRole: roleVal,
                                          anchorRect: rect,
                                        },
                                  );
                                }}
                                aria-label={`${user.fullName} ${portal.label}`}
                                aria-expanded={isPickerOpen}
                                title={`${user.fullName} · ${portal.label}: ${roleVal ? roleLabel : 'No access'} (click to choose role)`}
                                className={`h-6 w-[52px] px-1 rounded-md border text-[11px] font-semibold transition-all truncate ${getRolePillClass(roleVal)} ${
                                  cellDirty
                                    ? 'ring-2 ring-amber-400/80'
                                    : isPickerOpen
                                      ? 'ring-2 ring-indigo-500/80'
                                      : ''
                                }`}
                              >
                                {roleVal ? roleLabel : '—'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pinned Bottom Save Bar */}
      <div className="shrink-0 px-4 sm:px-6 py-3 border-t border-[#1a2540] bg-cl-elevated flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs sm:text-sm">
          <span className={dirtyUids.length > 0 ? 'font-semibold text-amber-500' : 'text-cl-muted'}>
            {dirtyUids.length === 0
              ? 'All changes saved'
              : `${dirtyUids.length} user(s) with unsaved changes`}
          </span>
          <span className="hidden sm:inline text-xs text-cl-muted">
            * Master Admins inherit all features automatically
          </span>
        </div>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={resetChanges}
            disabled={dirtyUids.length === 0 || saving}
            className="px-3.5 py-2 rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover text-cl-fg text-sm font-medium disabled:opacity-40"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={dirtyUids.length === 0 || saving}
            className="cl-keep-white px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold disabled:opacity-40"
          >
            {saving ? 'Saving…' : `Save changes${dirtyUids.length > 0 ? ` (${dirtyUids.length})` : ''}`}
          </button>
        </div>
      </div>

      {activePicker && (
        <RolePickerPopover
          picker={activePicker}
          onSelect={(nextRole) => {
            if (activePicker.mode === 'column_default') {
              setColumnDefaults((prev) => ({
                ...prev,
                [activePicker.portal.key]: nextRole,
              }));
            } else {
              setUserPortalRole(activePicker.uid, activePicker.portal.key, nextRole);
            }
            setActivePicker(null);
          }}
          onClose={() => setActivePicker(null)}
        />
      )}
    </div>
  );
}

function RolePickerPopover({ picker, onSelect, onClose }) {
  const { mode, userName, portal, currentRole, anchorRect } = picker;
  const [hovered, setHovered] = useState(null);

  const options = useMemo(() => {
    const roleItems = (portal?.roles || []).map((r) => ({
      value: r.value,
      label: r.label,
      description: r.description || `${r.label} access in ${portal.label}.`,
    }));
    if (mode === 'column_default') return roleItems;
    return [
      {
        value: '',
        label: 'No access',
        description: `Removes ${portal.label} access for this user.`,
      },
      ...roleItems,
    ];
  }, [portal, mode]);

  const menuWidth = 198;
  const estimatedHeight = 46 + options.length * 34;
  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;

  const openBelow = anchorRect.bottom + 6 + estimatedHeight <= viewportH - 12;
  const menuTop = openBelow
    ? anchorRect.bottom + 6
    : Math.max(12, anchorRect.top - estimatedHeight - 6);
  const menuLeft = Math.max(
    12,
    Math.min(anchorRect.left + anchorRect.width / 2 - menuWidth / 2, viewportW - menuWidth - 12),
  );

  // Position the hover explanation popup beside the hovered role row (right if room, else left)
  const popupWidth = 264;
  const popupHeightEstimate = 112;
  let popupLeft = menuLeft + menuWidth + 8;
  if (popupLeft + popupWidth > viewportW - 12) {
    popupLeft = Math.max(12, menuLeft - popupWidth - 8);
  }
  const popupTop = hovered
    ? Math.max(12, Math.min(hovered.top - 6, viewportH - popupHeightEstimate - 12))
    : menuTop;

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[85]"
        onMouseDown={onClose}
        aria-hidden="true"
      />

      <div
        role="listbox"
        aria-label={`${portal.label} roles`}
        style={{ top: menuTop, left: menuLeft, width: menuWidth }}
        className="fixed z-[90] rounded-xl border border-[var(--cl-panel-border)] bg-[var(--cl-card-bg)] shadow-2xl overflow-hidden"
        onMouseLeave={() => setHovered(null)}
      >
        <div className="px-3 py-2 border-b border-[var(--cl-panel-border)] bg-[var(--cl-card-bg-soft)]">
          <p className="text-[11px] font-bold text-cl-fg truncate">{portal.label}</p>
          <p className="text-[10px] text-cl-muted truncate">
            {mode === 'column_default' ? 'Default role for "All"' : userName}
          </p>
        </div>

        <div className="p-1.5 space-y-0.5">
          {options.map((opt) => {
            const selected = (currentRole || '') === opt.value;
            const isHovered = hovered?.option?.value === opt.value;
            return (
              <button
                key={opt.value || '__none__'}
                type="button"
                role="option"
                aria-selected={selected}
                onMouseEnter={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setHovered({ option: opt, top: r.top });
                }}
                onFocus={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setHovered({ option: opt, top: r.top });
                }}
                onClick={() => onSelect(opt.value)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs font-medium transition-colors ${
                  isHovered
                    ? 'bg-cl-surface-hover text-cl-fg'
                    : selected
                      ? 'bg-cl-surface text-cl-fg'
                      : 'text-cl-fg hover:bg-cl-surface'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`inline-block w-2 h-2 rounded-full border shrink-0 ${getRolePillClass(opt.value)}`}
                  />
                  <span className="truncate">{opt.label}</span>
                </span>
                {selected && (
                  <span className="text-[11px] font-bold text-indigo-500 shrink-0">✓</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {hovered?.option && (
        <div
          role="tooltip"
          style={{ top: popupTop, left: popupLeft, width: popupWidth }}
          className="fixed z-[95] pointer-events-none rounded-xl border border-[var(--cl-panel-border)] bg-[var(--cl-card-bg)] shadow-2xl p-3 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-cl-muted truncate">
              {portal.label}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${getRolePillClass(hovered.option.value)}`}
            >
              {hovered.option.label}
            </span>
          </div>
          <p className="text-xs text-cl-fg leading-relaxed">
            {hovered.option.description}
          </p>
          <p className="text-[10px] text-cl-muted pt-0.5">
            {(currentRole || '') === hovered.option.value
              ? 'Currently assigned'
              : mode === 'column_default'
                ? 'Click to set as column default'
                : 'Click to assign this role'}
          </p>
        </div>
      )}
    </>,
    document.body,
  );
}
