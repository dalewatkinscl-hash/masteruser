/**
 * Per-user feature grants (separate from portal roles).
 * Stored on users/{uid}.featureAccess as { [featureKey]: true }.
 */

const KNOWN_FEATURE_KEYS = Object.freeze([
  'bonus_deductions',
  'finance_reports',
  'basic_employee_directory',
  'prompt_bump_card',
]);

function sanitizeFeatureAccess(featureAccess) {
  if (!featureAccess || typeof featureAccess !== 'object' || Array.isArray(featureAccess)) {
    return {};
  }
  const out = {};
  for (const key of KNOWN_FEATURE_KEYS) {
    if (featureAccess[key] === true) out[key] = true;
  }
  return out;
}

function hasFeatureAccess(profile, featureKey) {
  if (!featureKey || !KNOWN_FEATURE_KEYS.includes(featureKey)) return false;
  if (profile?.portalsAccess?.master_admin === 'admin') return true;
  return profile?.featureAccess?.[featureKey] === true;
}

function canAccessFinanceReports(profile) {
  return hasFeatureAccess(profile, 'finance_reports');
}

function canPromptBumpCardFeature(profile) {
  return hasFeatureAccess(profile, 'prompt_bump_card');
}

function canViewBasicEmployeeDirectory(profile, getEffectivePortalRole) {
  if (hasFeatureAccess(profile, 'basic_employee_directory')) return true;
  if (typeof getEffectivePortalRole === 'function') {
    const hrRole = getEffectivePortalRole(profile, 'hr_app');
    return hrRole === 'manager' || hrRole === 'admin';
  }
  const hrRole = profile?.portalsAccess?.hr_app;
  return hrRole === 'manager' || hrRole === 'admin';
}

module.exports = {
  KNOWN_FEATURE_KEYS,
  sanitizeFeatureAccess,
  hasFeatureAccess,
  canAccessFinanceReports,
  canPromptBumpCardFeature,
  canViewBasicEmployeeDirectory,
};
