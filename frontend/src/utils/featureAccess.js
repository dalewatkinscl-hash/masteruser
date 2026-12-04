import { FEATURE_KEYS, buildFeatureAccess } from '../config/features';

export function hasFeatureAccess(user, featureKey) {
  if (!featureKey || !FEATURE_KEYS.includes(featureKey)) return false;
  if (user?.portalsAccess?.master_admin === 'admin') return true;
  return user?.featureAccess?.[featureKey] === true;
}

/** Bonus deductions / payment schedule — People Cases role OR bonus_deductions feature. */
export function canAccessBonusAdmin(user) {
  if (user?.portalsAccess?.master_admin === 'admin') return true;
  const casesRole = user?.portalsAccess?.cases_app;
  if (casesRole === 'manager' || casesRole === 'admin' || casesRole === 'hr') return true;
  return hasFeatureAccess(user, 'bonus_deductions');
}

/** Country Lion Reports finance dashboards — master admin OR finance_reports feature. */
export function canAccessFinanceReports(user) {
  return hasFeatureAccess(user, 'finance_reports');
}

/** Junior staff basic employee directory — name, job title, and department only. */
export function canAccessBasicEmployeeDirectory(user) {
  return hasFeatureAccess(user, 'basic_employee_directory');
}

/** Prompt a driver to complete a bump card — People Cases role OR prompt_bump_card feature. */
export function canPromptBumpCard(user) {
  if (user?.portalsAccess?.master_admin === 'admin') return true;
  const casesRole = user?.portalsAccess?.cases_app;
  if (casesRole === 'manager' || casesRole === 'admin' || casesRole === 'hr') return true;
  return hasFeatureAccess(user, 'prompt_bump_card');
}

export { buildFeatureAccess };
