'use strict';

const FERDIA_TOKEN_URL =
  process.env.FERDIA_TOKEN_URL || 'https://auth.api.ferdia.app/oauth2/token';
const FERDIA_API_BASE = (
  process.env.FERDIA_API_BASE_URL || 'https://api.ferdia.app/v1/publicapi'
).replace(/\/+$/, '');
const FERDIA_TIMEZONE = 'Europe/London';

const TOKEN_SAFETY_MARGIN_MS = 120 * 1000;
const CUSTOMERS_CACHE_TTL_MS = 15 * 60 * 1000;

let tokenCache = {
  accessToken: '',
  expiresAtMs: 0,
  clientId: '',
};

let customersCache = {
  fetchedAtMs: 0,
  byId: null,
};

const londonPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: FERDIA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const londonTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: FERDIA_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const londonDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: FERDIA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function getCredentials() {
  const clientId = String(process.env.FERDIA_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.FERDIA_CLIENT_SECRET || '').trim();
  const domain = String(process.env.FERDIA_DOMAIN || 'countrylion').trim();
  return { clientId, clientSecret, domain };
}

function isFerdiaApiConfigured() {
  const { clientId, clientSecret } = getCredentials();
  return Boolean(clientId && clientSecret);
}

function londonDateIso(date = new Date()) {
  const parts = londonDateFormatter.formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function getLondonOffsetMs(utcMs) {
  const parts = londonPartsFormatter.formatToParts(new Date(utcMs));
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const asUtcMs = Date.UTC(
    map.year,
    (map.month || 1) - 1,
    map.day || 1,
    map.hour || 0,
    map.minute || 0,
    map.second || 0,
  );
  return asUtcMs - utcMs;
}

/**
 * Parse a Ferdia timestamp (either ISO with offset/Z or Europe/London wall-clock
 * "YYYY-MM-DD HH:mm:ss" / "YYYY-MM-DDTHH:mm:ss") into a UTC Date object.
 */
function parseLondonLocalDateTime(raw) {
  if (!raw) return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  const str = String(raw).trim();
  if (!str) return null;

  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
    const dt = new Date(str);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) {
    const fallback = new Date(str);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }

  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const hour = Number(m[4] || 0);
  const minute = Number(m[5] || 0);
  const second = Number(m[6] || 0);

  const wallUtcMs = Date.UTC(year, month, day, hour, minute, second);
  const firstOffset = getLondonOffsetMs(wallUtcMs);
  let candidateMs = wallUtcMs - firstOffset;
  const secondOffset = getLondonOffsetMs(candidateMs);
  if (secondOffset !== firstOffset) {
    candidateMs = wallUtcMs - secondOffset;
  }
  return new Date(candidateMs);
}

function formatTimeUk(value) {
  if (!value) return '';
  const dt = parseLondonLocalDateTime(value);
  if (!dt) return '';
  return londonTimeFormatter.format(dt);
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const workerCount = Math.min(Math.max(1, concurrency), items.length);
  async function worker() {
    while (nextIdx < items.length) {
      const i = nextIdx++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getAccessToken({ forceRefresh = false } = {}) {
  const { clientId, clientSecret } = getCredentials();
  if (!clientId || !clientSecret) {
    throw new Error('Ferdia API credentials (FERDIA_CLIENT_ID / FERDIA_CLIENT_SECRET) are not configured.');
  }

  if (
    !forceRefresh
    && tokenCache.accessToken
    && tokenCache.clientId === clientId
    && Date.now() < tokenCache.expiresAtMs - TOKEN_SAFETY_MARGIN_MS
  ) {
    return tokenCache.accessToken;
  }

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetchWithTimeout(
    FERDIA_TOKEN_URL,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ grant_type: 'client_credentials' }),
    },
    12000,
  );

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Ferdia OAuth token request failed (${res.status}): ${body.slice(0, 200)}`);
  }

  const json = await res.json();
  if (!json?.access_token) {
    throw new Error('Ferdia OAuth token response missing access_token.');
  }

  const expiresInSec = Number(json.expires_in) || 3600;
  tokenCache = {
    accessToken: json.access_token,
    expiresAtMs: Date.now() + expiresInSec * 1000,
    clientId,
  };
  return tokenCache.accessToken;
}

async function ferdiaGet(pathOrUrl, { timeoutMs = 15000, retryOn401 = true } = {}) {
  const { domain } = getCredentials();
  const isAbs = /^https?:\/\//i.test(String(pathOrUrl || ''));
  const url = isAbs
    ? String(pathOrUrl)
    : `${FERDIA_API_BASE}${String(pathOrUrl || '').startsWith('/') ? '' : '/'}${pathOrUrl}`;

  const token = await getAccessToken();
  const res = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        domain,
        'Time-Zone': FERDIA_TIMEZONE,
        Accept: 'application/json',
      },
    },
    timeoutMs,
  );

  if (res.status === 401 && retryOn401) {
    await getAccessToken({ forceRefresh: true });
    return ferdiaGet(pathOrUrl, { timeoutMs, retryOn401: false });
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`Ferdia API GET ${pathOrUrl} failed (${res.status}): ${body.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }

  return res.json();
}

function unwrapPaginated(payload) {
  const env = Array.isArray(payload) ? payload[0] : payload;
  if (!env || typeof env !== 'object') {
    return { results: Array.isArray(payload) ? payload : [], next: null };
  }
  if (Array.isArray(env.results)) {
    return { results: env.results, next: env.next || null };
  }
  if (Array.isArray(payload)) {
    return { results: payload, next: null };
  }
  return { results: [], next: null };
}

async function fetchAllNormalTripsForDate(dateIso) {
  const all = [];
  let nextTarget = `/trips/trips?fromDate=${encodeURIComponent(dateIso)}&toDate=${encodeURIComponent(dateIso)}`;
  let pages = 0;

  while (nextTarget && pages < 10) {
    pages += 1;
    const raw = await ferdiaGet(nextTarget, { timeoutMs: 20000 });
    const { results, next } = unwrapPaginated(raw);
    all.push(...results);
    nextTarget = next || null;
  }

  return all;
}

async function fetchCustomersMap({ forceRefresh = false } = {}) {
  if (
    !forceRefresh
    && customersCache.byId
    && Date.now() - customersCache.fetchedAtMs < CUSTOMERS_CACHE_TTL_MS
  ) {
    return customersCache.byId;
  }

  const byId = new Map();
  let nextTarget = '/sales/customers';
  let pages = 0;

  while (nextTarget && pages < 20) {
    pages += 1;
    const raw = await ferdiaGet(nextTarget, { timeoutMs: 15000 });
    const { results, next } = unwrapPaginated(raw);
    for (const c of results) {
      if (c && c.id !== undefined && c.id !== null) {
        byId.set(String(c.id), {
          id: c.id,
          number: c.number || '',
          name: String(c.name || '').trim(),
          category: c.category || '',
        });
      }
    }
    nextTarget = next || null;
  }

  customersCache = { fetchedAtMs: Date.now(), byId };
  return byId;
}

function formatLocationLabel(loc) {
  if (!loc) return '';
  if (typeof loc === 'string') return loc.trim();
  const formatted = String(loc.googleFormattedAddress || '').trim();
  if (formatted) return formatted;
  const addr = loc.address || {};
  return [addr.address1, addr.city, addr.postcode].filter(Boolean).join(', ').trim();
}

function normalizeTripStatus(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isCanceledOrDraftStatus(status) {
  const s = normalizeTripStatus(status);
  return ['canceled', 'cancelled', 'lost', 'draft', 'sent'].includes(s);
}

function extractExecutionTimes(detail) {
  const exec = Array.isArray(detail?.tripExecution) ? detail.tripExecution : [];
  let aPlanned = null;
  let bPlanned = null;
  let cPlanned = null;
  let dPlanned = null;

  for (const step of exec) {
    const action = String(step?.action || '').toLowerCase();
    const planned = step?.plannedTime || null;
    if (!planned) continue;
    if (action.includes('(a)') || action.includes('withdrawal')) {
      if (!aPlanned) aPlanned = planned;
    } else if (action.includes('(b') || action.includes('pickup')) {
      if (!bPlanned) bPlanned = planned;
    } else if (action.includes('(c') || action.includes('drop') || action.includes('deliver customer')) {
      cPlanned = planned;
    } else if (action.includes('(d)') || action.includes('deliver garage')) {
      dPlanned = planned;
    }
  }

  return { aPlanned, bPlanned, cPlanned, dPlanned };
}

/**
 * Fetch a full operational snapshot for a YYYY-MM-DD date from the live Ferdia API,
 * combining:
 *   - GET /core/vehicles
 *   - GET /core/employees
 *   - GET /trips/trips (Normal / private hire trips + metadata)
 *   - GET /core/employees/calendar/{id} (Fixed + Normal trips, Shifts, Absences)
 *   - Optional GET /core/garages and GET /sales/customers
 *   - Optional GET /trips/trips/{id} for unassigned Normal trips (up to 25)
 */
async function fetchFerdiaDaySnapshot(
  dateIso,
  {
    concurrency = 16,
    includeUnassignedDetails = false,
    includeCustomers = false,
  } = {},
) {
  const [vehiclesPayload, employeesPayload, normalTripsRaw, garagesPayload, customersById] =
    await Promise.all([
      ferdiaGet('/core/vehicles', { timeoutMs: 15000 }),
      ferdiaGet('/core/employees', { timeoutMs: 15000 }),
      fetchAllNormalTripsForDate(dateIso),
      ferdiaGet('/core/garages', { timeoutMs: 10000 }).catch(() => []),
      includeCustomers ? fetchCustomersMap().catch(() => new Map()) : Promise.resolve(new Map()),
    ]);

  const vehicles = Array.isArray(vehiclesPayload)
    ? vehiclesPayload
    : Array.isArray(vehiclesPayload?.vehicles)
      ? vehiclesPayload.vehicles
      : [];
  const employees = Array.isArray(employeesPayload) ? employeesPayload : [];
  const garages = Array.isArray(garagesPayload) ? garagesPayload : [];

  const vehicleById = new Map();
  for (const v of vehicles) {
    if (v && v.id !== undefined && v.id !== null) {
      vehicleById.set(String(v.id), v);
    }
  }

  const employeeById = new Map();
  for (const e of employees) {
    if (e && e.id !== undefined && e.id !== null) {
      employeeById.set(String(e.id), e);
    }
  }

  const garageById = new Map();
  for (const g of garages) {
    if (g && g.id !== undefined && g.id !== null) {
      garageById.set(String(g.id), g);
    }
  }

  const normalTripById = new Map();
  for (const nt of normalTripsRaw) {
    const tid = String(nt?.tripID || nt?.id || '').trim();
    if (tid) normalTripById.set(tid, nt);
  }

  const activeEmployees = employees.filter((e) => e && e.active !== false && e.id !== undefined && e.id !== null);

  let calendarErrors = 0;
  const calendarResults = await runPool(activeEmployees, concurrency, async (emp) => {
    const path = `/core/employees/calendar/${encodeURIComponent(String(emp.id))}?start=${encodeURIComponent(dateIso)}&end=${encodeURIComponent(dateIso)}`;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const items = await ferdiaGet(path, { timeoutMs: 12000 });
        return { emp, items: Array.isArray(items) ? items : [] };
      } catch (err) {
        if (attempt === 1) {
          calendarErrors += 1;
          console.warn(`[ferdiaApiClient] Calendar fetch failed for emp ${emp.id}: ${err.message}`);
          return { emp, items: [] };
        }
      }
    }
    return { emp, items: [] };
  });

  const trips = [];
  const absencesByEmpId = new Map();
  const shiftsByEmpId = new Map();
  const seenNormalTripIds = new Set();

  for (const { emp, items } of calendarResults) {
    const driverId = String(emp.id);
    const driverName = `${String(emp.first_name || '').trim()} ${String(emp.last_name || '').trim()}`
      .replace(/\s+/g, ' ')
      .trim();

    for (const entry of items) {
      const entryType = String(entry?.entryType || '').trim();

      if (entryType === 'Absence') {
        if (!absencesByEmpId.has(driverId)) absencesByEmpId.set(driverId, []);
        absencesByEmpId.get(driverId).push(entry);
        continue;
      }

      if (entryType === 'Activity') {
        if (!shiftsByEmpId.has(driverId)) shiftsByEmpId.set(driverId, []);
        shiftsByEmpId.get(driverId).push(entry);
        continue;
      }

      if (entryType !== 'Fixed Trip' && entryType !== 'Normal Trip') continue;

      const tripName = String(entry?.tripName || '').trim();
      const matchedNormal = entryType === 'Normal Trip' && tripName ? normalTripById.get(tripName) : null;
      if (matchedNormal && isCanceledOrDraftStatus(matchedNormal.status)) {
        seenNormalTripIds.add(tripName);
        continue;
      }
      if (entryType === 'Normal Trip' && tripName) {
        seenNormalTripIds.add(tripName);
      }

      const rawVehicleId = entry?.vehicleId ?? matchedNormal?.vehicleID ?? null;
      const veh = rawVehicleId !== null && rawVehicleId !== undefined
        ? vehicleById.get(String(rawVehicleId)) || null
        : null;
      const licensePlate = String(entry?.vehicleLicense || veh?.licenseplate || '').trim();
      const vehicleName = String(entry?.vehicleName || veh?.vehicleName || '').trim();

      const startDt = parseLondonLocalDateTime(entry?.startDateTime);
      const endDt = parseLondonLocalDateTime(entry?.endDateTime);
      const garageObj = matchedNormal?.garage || (veh?.garageId ? garageById.get(String(veh.garageId)) : null);
      const garageName = String(
        garageObj?.name || garageObj?.address?.city || '',
      ).trim();

      const isFixed = entryType === 'Fixed Trip';
      trips.push({
        id: isFixed ? `fixed-${entry?.id || `${driverId}-${tripName}`}` : tripName || String(entry?.id || ''),
        kind: isFixed ? 'fixed' : 'normal',
        tripType: isFixed ? 'Fixed' : 'Normal',
        tripCode: tripName || String(entry?.id || ''),
        description: isFixed
          ? tripName
          : String(
              matchedNormal?.commentsFromHQ
                || formatLocationLabel(matchedNormal?.travelTo)
                || tripName,
            ).trim(),
        status: normalizeTripStatus(matchedNormal?.status || entry?.approvalStatus || 'confirmed'),
        driverId,
        driverName,
        driverNumber: emp.employeeNumber ?? '',
        vehicleId: rawVehicleId !== null && rawVehicleId !== undefined ? String(rawVehicleId) : '',
        vehicleName,
        licensePlate,
        vehicleSeats: Number(veh?.numberOfSeats) || null,
        vehicleCategory: veh?.vehicleCategory || '',
        pax: matchedNormal?.pax ?? null,
        customerId: matchedNormal?.customerId ? String(matchedNormal.customerId) : '',
        customerName: matchedNormal?.customerId
          ? customersById.get(String(matchedNormal.customerId))?.name || ''
          : '',
        customerNumber: matchedNormal?.customerId
          ? customersById.get(String(matchedNormal.customerId))?.number || ''
          : '',
        customerCategory: matchedNormal?.customerId
          ? customersById.get(String(matchedNormal.customerId))?.category || ''
          : '',
        contactPerson: matchedNormal?.contactPerson || '',
        garageName,
        aLocationName: formatLocationLabel(matchedNormal?.withdrawal || matchedNormal?.garage),
        bLocationName: formatLocationLabel(matchedNormal?.travelFrom),
        cLocationName: formatLocationLabel(matchedNormal?.travelTo),
        dLocationName: formatLocationLabel(matchedNormal?.deliver),
        viaPoints: Array.isArray(matchedNormal?.viaPoints) ? matchedNormal.viaPoints : [],
        commentsFromHQ: matchedNormal?.commentsFromHQ || '',
        commentsToDriver: matchedNormal?.commentsToDriver || '',
        startIso: startDt ? startDt.toISOString() : null,
        startMs: startDt ? startDt.getTime() : null,
        startUk: startDt ? formatTimeUk(startDt) : '',
        pickupIso: startDt ? startDt.toISOString() : null,
        pickupUk: startDt ? formatTimeUk(startDt) : '',
        endIso: endDt ? endDt.toISOString() : null,
        endMs: endDt ? endDt.getTime() : null,
        endUk: endDt ? formatTimeUk(endDt) : '',
        departSource: isFixed ? 'calendar' : 'yard_depart',
      });
    }
  }

  // Remaining Normal trips from /trips/trips not present on any employee calendar
  const unassignedNormals = [];
  for (const nt of normalTripsRaw) {
    const tid = String(nt?.tripID || nt?.id || '').trim();
    if (!tid || seenNormalTripIds.has(tid)) continue;
    if (isCanceledOrDraftStatus(nt?.status)) continue;
    unassignedNormals.push(nt);
  }

  const detailByTripId = new Map();
  if (includeUnassignedDetails && unassignedNormals.length > 0) {
    const toFetch = unassignedNormals.slice(0, 25);
    await runPool(toFetch, Math.min(concurrency, 8), async (nt) => {
      const tid = String(nt?.tripID || nt?.id || '').trim();
      if (!tid) return;
      try {
        const detail = await ferdiaGet(`/trips/trips/${encodeURIComponent(tid)}`, { timeoutMs: 10000 });
        if (detail) detailByTripId.set(tid, detail);
      } catch {
        // Non-fatal: still include trip without execution times.
      }
    });
  }

  for (const nt of unassignedNormals) {
    const tid = String(nt?.tripID || nt?.id || '').trim();
    const detail = detailByTripId.get(tid) || null;
    const { aPlanned, bPlanned, cPlanned, dPlanned } = extractExecutionTimes(detail);

    const aDt = parseLondonLocalDateTime(aPlanned);
    const bDt = parseLondonLocalDateTime(bPlanned);
    const cDt = parseLondonLocalDateTime(cPlanned);
    const dDt = parseLondonLocalDateTime(dPlanned);

    const startDt = aDt || bDt || null;
    const pickupDt = bDt || aDt || null;
    const endDt = dDt || cDt || bDt || aDt || null;

    const rawVehId = nt?.vehicleID ?? null;
    const veh = rawVehId !== null && rawVehId !== undefined ? vehicleById.get(String(rawVehId)) || null : null;
    const rawDrvId = nt?.driverID ?? null;
    const drv = rawDrvId !== null && rawDrvId !== undefined ? employeeById.get(String(rawDrvId)) || null : null;
    const driverName = drv
      ? `${String(drv.first_name || '').trim()} ${String(drv.last_name || '').trim()}`.replace(/\s+/g, ' ').trim()
      : '';
    const cust = nt?.customerId ? customersById.get(String(nt.customerId)) || null : null;

    trips.push({
      id: tid,
      kind: 'normal',
      tripType: 'Normal',
      tripCode: tid,
      description: String(nt?.commentsFromHQ || formatLocationLabel(nt?.travelTo) || tid).trim(),
      status: normalizeTripStatus(nt?.status || 'planning'),
      driverId: rawDrvId !== null && rawDrvId !== undefined ? String(rawDrvId) : '',
      driverName,
      driverNumber: drv?.employeeNumber ?? '',
      vehicleId: rawVehId !== null && rawVehId !== undefined ? String(rawVehId) : '',
      vehicleName: String(veh?.vehicleName || '').trim(),
      licensePlate: String(veh?.licenseplate || '').trim(),
      vehicleSeats: Number(veh?.numberOfSeats) || null,
      vehicleCategory: veh?.vehicleCategory || '',
      pax: nt?.pax ?? null,
      customerId: nt?.customerId ? String(nt.customerId) : '',
      customerName: cust?.name || '',
      customerNumber: cust?.number || '',
      customerCategory: cust?.category || '',
      contactPerson: nt?.contactPerson || '',
      garageName: String(nt?.garage?.name || '').trim(),
      aLocationName: formatLocationLabel(nt?.withdrawal || nt?.garage),
      bLocationName: formatLocationLabel(nt?.travelFrom),
      cLocationName: formatLocationLabel(nt?.travelTo),
      dLocationName: formatLocationLabel(nt?.deliver),
      viaPoints: Array.isArray(nt?.viaPoints) ? nt.viaPoints : [],
      commentsFromHQ: nt?.commentsFromHQ || '',
      commentsToDriver: nt?.commentsToDriver || '',
      startIso: startDt ? startDt.toISOString() : null,
      startMs: startDt ? startDt.getTime() : null,
      startUk: startDt ? formatTimeUk(startDt) : '',
      pickupIso: pickupDt ? pickupDt.toISOString() : null,
      pickupUk: pickupDt ? formatTimeUk(pickupDt) : '',
      endIso: endDt ? endDt.toISOString() : null,
      endMs: endDt ? endDt.getTime() : null,
      endUk: endDt ? formatTimeUk(endDt) : '',
      departSource: aDt ? 'yard_depart' : 'pickup',
    });
  }

  return {
    date: dateIso,
    fetchedAt: new Date().toISOString(),
    calendarErrors,
    vehicles,
    employees,
    garages,
    customersById,
    absencesByEmpId,
    shiftsByEmpId,
    trips,
  };
}

module.exports = {
  FERDIA_API_BASE,
  FERDIA_TOKEN_URL,
  FERDIA_TIMEZONE,
  isFerdiaApiConfigured,
  londonDateIso,
  parseLondonLocalDateTime,
  formatTimeUk,
  getAccessToken,
  ferdiaGet,
  fetchAllNormalTripsForDate,
  fetchCustomersMap,
  fetchFerdiaDaySnapshot,
};
