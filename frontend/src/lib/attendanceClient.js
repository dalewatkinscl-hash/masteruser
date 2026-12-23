import { getApps, initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

const ATTENDANCE_APP_NAME = 'attendance-cl';

const ATTENDANCE_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCjNqeBOXPNWAuqKrBUhwxX70Uvyl4Y9JM',
  authDomain: 'attendance-cl.firebaseapp.com',
  projectId: 'attendance-cl',
  storageBucket: 'attendance-cl.firebasestorage.app',
  messagingSenderId: '498359194347',
  appId: '1:498359194347:web:63bb2a7b898a8a674be4ae',
};

const LATE_AFTER_MS = 60 * 1000;
const EARLY_OUT_TOLERANCE_MS = 5 * 60 * 1000;
const OVERTIME_AFTER_MS = 15 * 60 * 1000;
const QR_TTL_MS = 120 * 1000;
const QR_SKEW_TOLERANCE_MS = 60 * 1000;

async function getFirestoreServerNowMs(db, uid) {
  try {
    const syncRef = doc(db, 'clock_sync', uid || 'anon');
    await setDoc(syncRef, { at: serverTimestamp() });
    const snap = await getDoc(syncRef);
    return snap.data()?.at?.toDate?.()?.getTime?.() || Date.now();
  } catch {
    return Date.now();
  }
}

let authReadyPromise = null;

function getAttendanceApp() {
  const existing = getApps().find((a) => a.name === ATTENDANCE_APP_NAME);
  return existing || initializeApp(ATTENDANCE_FIREBASE_CONFIG, ATTENDANCE_APP_NAME);
}

function localDateKey(date = new Date()) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function expectedClockType(eventType) {
  if (eventType === 'shift_start' || eventType === 'lunch_in') return 'in';
  if (eventType === 'lunch_out' || eventType === 'shift_end') return 'out';
  return null;
}

export function ensureAttendanceAuth() {
  const app = getAttendanceApp();
  const auth = getAuth(app);
  const db = getFirestore(app);

  if (auth.currentUser) {
    return Promise.resolve({ auth, db });
  }

  if (!authReadyPromise) {
    authReadyPromise = signInAnonymously(auth)
      .then(() => ({ auth, db }))
      .catch((err) => {
        authReadyPromise = null;
        throw err;
      });
  }

  return authReadyPromise;
}

async function ensureIrregularity(
  db,
  {
    uid,
    expectedEventId,
    kind,
    displayName,
    expectedAt = null,
    actualAt = null,
    eventType = '',
    clockingId = '',
    overtimeMinutes = 0,
  },
) {
  const existing = await getDocs(
    query(collection(db, 'irregularities'), where('expectedEventId', '==', expectedEventId)),
  );
  if (!existing.empty) {
    const d = existing.docs[0];
    const data = d.data();
    const patch = { updatedAt: new Date() };
    if (data.kind !== kind && kind === 'missed') {
      patch.kind = 'missed';
      patch.escalatedAt = new Date();
    } else if (kind === 'early_out') {
      patch.kind = 'early_out';
    } else if (kind === 'overtime') {
      patch.kind = 'overtime';
      if (overtimeMinutes > 0) patch.overtimeMinutes = overtimeMinutes;
    }
    if (!data.expectedAt && expectedAt) patch.expectedAt = expectedAt;
    if (actualAt) patch.actualAt = actualAt;
    if (eventType) patch.eventType = eventType;
    if (clockingId) patch.clockingId = clockingId;
    await updateDoc(d.ref, patch);
    return d.id;
  }

  const ref = await addDoc(collection(db, 'irregularities'), {
    uid,
    displayName: displayName || '',
    expectedEventId,
    kind,
    status: 'open',
    employeeComment: '',
    managerNote: '',
    expectedAt: expectedAt || null,
    actualAt: actualAt || null,
    eventType: eventType || '',
    clockingId: clockingId || '',
    ...(overtimeMinutes > 0 ? { overtimeMinutes } : {}),
    escalatedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  return ref.id;
}

export async function submitAttendanceClock({ token, type, user }) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return { ok: false, status: 400, error: 'QR token required.' };
  if (!user?.uid) return { ok: false, status: 401, error: 'Not authenticated.' };

  const { db } = await ensureAttendanceAuth();

  const tokenSnap = await getDocs(
    query(collection(db, 'qr_tokens'), where('token', '==', cleanToken)),
  );
  if (tokenSnap.empty) {
    return { ok: false, status: 400, error: 'Invalid QR code.' };
  }

  const tokenDoc = tokenSnap.docs[0];
  const tokenData = tokenDoc.data();
  const now = await getFirestoreServerNowMs(db, user.uid);
  const mintedAtMs = tokenData.mintedAt?.toDate?.()?.getTime?.() || 0;
  if (mintedAtMs) {
    const ageMs = now - mintedAtMs;
    if (ageMs < -30 * 1000 || ageMs > QR_TTL_MS) {
      return { ok: false, status: 400, error: 'QR code expired. Wait for the next code.' };
    }
  } else {
    const validFrom = tokenData.validFrom?.toDate?.()?.getTime?.() || 0;
    const validUntil = tokenData.validUntil?.toDate?.()?.getTime?.() || 0;
    if (now < validFrom - QR_SKEW_TOLERANCE_MS || now > validUntil + QR_SKEW_TOLERANCE_MS) {
      return { ok: false, status: 400, error: 'QR code expired. Wait for the next code.' };
    }
  }

  const punchType = type === 'out' ? 'out' : 'in';
  const uid = user.uid;
  const displayName = user.fullName || user.email || uid;
  const at = Timestamp.fromMillis(now);

  const clockingRef = await addDoc(collection(db, 'clockings'), {
    uid,
    displayName,
    type: punchType,
    at,
    date: localDateKey(new Date(now)),
    qrTokenId: tokenDoc.id,
    source: 'qr',
    createdAt: new Date(),
  });

  const windowStart = Timestamp.fromMillis(now - 4 * 60 * 60 * 1000);
  const windowEnd = Timestamp.fromMillis(now + 30 * 60 * 1000);
  const eventsSnap = await getDocs(
    query(
      collection(db, 'expected_events'),
      where('uid', '==', uid),
      where('expectedAt', '>=', windowStart),
      where('expectedAt', '<=', windowEnd),
    ),
  );

  let best = null;
  eventsSnap.forEach((d) => {
    const event = d.data();
    if (event.matchedClockingId) return;
    if (expectedClockType(event.type) !== punchType) return;
    if (!['pending', 'late'].includes(event.status)) return;
    const expectedAt = event.expectedAt.toDate().getTime();
    const delta = Math.abs(expectedAt - now);
    if (!best || delta < best.delta) {
      best = { id: d.id, ref: d.ref, event, expectedAt, delta };
    }
  });

  let matched = null;
  let earlyOut = false;
  let wasLate = false;
  let overtimeMinutes = 0;
  let irregularityId = null;
  let expectedAtIso = null;
  let lateMinutes = 0;

  if (best) {
    expectedAtIso = new Date(best.expectedAt).toISOString();
    const isClockOut =
      punchType === 'out' &&
      (best.event.type === 'shift_end' || best.event.type === 'lunch_out');
    const isShiftEnd = isClockOut && best.event.type === 'shift_end';

    if (isClockOut) {
      overtimeMinutes =
        isShiftEnd && now >= best.expectedAt + OVERTIME_AFTER_MS
          ? Math.max(1, Math.round((now - best.expectedAt) / 60000))
          : 0;
      await updateDoc(best.ref, {
        status: 'ok',
        matchedClockingId: clockingRef.id,
        matchedAt: at,
        ...(isShiftEnd ? { overtimeMinutes } : {}),
        updatedAt: new Date(),
      });
      matched = {
        id: best.id,
        type: best.event.type,
        status: 'ok',
        ...(isShiftEnd ? { overtimeMinutes } : {}),
      };

      if (overtimeMinutes > 0) {
        irregularityId = await ensureIrregularity(db, {
          uid,
          expectedEventId: best.id,
          kind: 'overtime',
          displayName,
          expectedAt: best.event.expectedAt,
          actualAt: at,
          eventType: best.event.type,
          clockingId: clockingRef.id,
          overtimeMinutes,
        });
      }

      if (now + EARLY_OUT_TOLERANCE_MS < best.expectedAt) {
        earlyOut = true;
        irregularityId = await ensureIrregularity(db, {
          uid,
          expectedEventId: best.id,
          kind: 'early_out',
          displayName,
          expectedAt: best.event.expectedAt,
          actualAt: at,
          eventType: best.event.type,
          clockingId: clockingRef.id,
        });
      }
    } else {
      wasLate = best.expectedAt + LATE_AFTER_MS <= now;
      lateMinutes = wasLate ? Math.max(1, Math.round((now - best.expectedAt) / 60000)) : 0;
      const status = wasLate ? 'late' : 'ok';
      await updateDoc(best.ref, {
        status,
        matchedClockingId: clockingRef.id,
        matchedAt: at,
        updatedAt: new Date(),
      });
      matched = { id: best.id, type: best.event.type, status };

      if (wasLate) {
        irregularityId = await ensureIrregularity(db, {
          uid,
          expectedEventId: best.id,
          kind: 'late',
          displayName,
          expectedAt: best.event.expectedAt,
          actualAt: at,
          eventType: best.event.type,
          clockingId: clockingRef.id,
        });
      }
    }
  }

  return {
    ok: true,
    status: 200,
    clockingId: clockingRef.id,
    type: punchType,
    at: new Date(now).toISOString(),
    matched,
    earlyOut,
    wasLate,
    overtimeMinutes,
    irregularityId,
    expectedAt: expectedAtIso,
    lateMinutes,
  };
}

export async function saveAttendanceLateReason({
  irregularityId,
  expectedEventId,
  reason,
  fallbackMeta = null,
}) {
  const trimmed = String(reason || '').trim();
  if (!trimmed) {
    throw new Error('Please enter a reason for the late clock-in.');
  }

  const { db } = await ensureAttendanceAuth();
  let targetId = irregularityId || '';
  if (!targetId && expectedEventId) {
    const snap = await getDocs(
      query(collection(db, 'irregularities'), where('expectedEventId', '==', expectedEventId)),
    );
    if (!snap.empty) {
      targetId = snap.docs[0].id;
    }
  }
  if (!targetId && fallbackMeta?.uid) {
    const fallbackEventId =
      expectedEventId || `manual_${fallbackMeta.clockingId || Date.now()}`;
    targetId = await ensureIrregularity(db, {
      uid: fallbackMeta.uid,
      expectedEventId: fallbackEventId,
      kind: 'late',
      displayName: fallbackMeta.displayName || '',
      expectedAt: fallbackMeta.expectedAt
        ? Timestamp.fromDate(new Date(fallbackMeta.expectedAt))
        : null,
      actualAt: fallbackMeta.actualAt
        ? Timestamp.fromDate(new Date(fallbackMeta.actualAt))
        : null,
      eventType: fallbackMeta.eventType || '',
      clockingId: fallbackMeta.clockingId || '',
    });
  }
  if (!targetId) {
    throw new Error('Could not locate the irregularity record yet.');
  }
  await updateDoc(doc(db, 'irregularities', targetId), {
    employeeComment: trimmed,
    updatedAt: new Date(),
  });
  return { id: targetId, employeeComment: trimmed };
}
