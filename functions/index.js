const admin = require('firebase-admin');
const cors = require('cors');
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const { defineSecret, defineString } = require('firebase-functions/params');
const { onRequest } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { runHrMilestoneAlerts } = require('./hrMilestoneAlerts');
const {
  isSharePointConfigured,
  listEmployeeFolderContents,
  resolveEmployeeSharePointPaths,
  suggestEmployeeFolders,
  uploadDisciplinaryDocument,
  uploadProbationDocument,
  validateEmployeeFolder,
  deleteDriveItem,
} = require('./sharepoint');
const {
  buildContactEmailFields,
  buildEmployeeProfileResponse,
  canEditAllEmployeeFields,
  canIssueKudos,
  canManagePortalAccess,
  canViewAllEmployeeProfiles,
  employeeNameSimilarity,
  hasPortalAccount,
  mapHrSpreadsheetRow,
  mergeEmployeeProfiles,
  mergeEmployeeProfilesFillGaps,
  normalizeBusinessCommsEmail,
  normalizeThemePreference,
  isEmptyProfileValue,
  pickNonEmptyString,
  pickSelfEditablePatch,
  resolveBusinessContactEmail,
} = require('./employeeProfile');
const {
  COIN_AMOUNTS,
  MAX_EXTERNAL_AMOUNT,
  MIN_EXTERNAL_AMOUNT,
  awardCoins,
  spendCoins,
  toCoinAward,
  collectCoinAwards,
  getWallet,
  listRecentLedger,
  getCompletedEarnIds,
  clawbackFunWinAwards,
  listCoinWallets,
  maybeAwardFunAttempt,
  maybeAwardDailyLogin,
  settlePodiumCoinsForDay,
  previousLondonDayKey,
  sanitizeIdempotencyKey,
  getLondonWeekKey,
} = require('./coins');
const { createPeopleCasesApi } = require('./peopleCasesApi');
const { createRollCallListsApi } = require('./rollCallLists');
const { createMultiplayerHandlers } = require('./multiplayer');
const { createAppraisalsApi } = require('./appraisals');
const { createProbationApi, runProbationReminders } = require('./probation');
const { createChessApi } = require('./chess');
const { createHrDashboardSummaryApi } = require('./hrDashboardSummary');
const { canManageCases } = require('./peopleCases');
const {
  getMyManagedStaffData,
  setManagerCoverRecord,
  cancelManagerCoverRecord,
  getActiveCoverForManager,
} = require('./lineManager');
const {
  getLondonDayKey,
  getQuestionForDay,
  resolveBankQuestion,
  publicQuestion,
  hiddenQuestion,
  formatTriviaElapsed,
} = require('./trivia');
const {
  listBadgeTypes,
  isValidBadgeType,
  normalizeMessage,
  normalizeRecipientUids,
  decodeGifPayload,
  serializeKudos,
  loadKudosForRecipient,
  loadKudosSentBy,
  loadKudosHistoryForRecipient,
  countKudosSentToday,
  loadKudosGifLibrary,
  findKudosGifByUrl,
  saveKudosGifToLibrary,
  MAX_MESSAGE_LENGTH,
  MAX_KUDOS_PER_DAY,
  MAX_KUDOS_RECIPIENTS_PER_SEND,
} = require('./kudos');
const {
  getLondonDayKey: getWordleDayKey,
  getAnswerForDay,
  getTrapAnswerForDay,
  isValidGuess,
  evaluateGuess,
  normalizeWord,
  MAX_GUESSES,
} = require('./wordle');
const {
  getLondonDayKey: getNonogramDayKey,
  getPuzzleForDay,
  resolveDailyPuzzle,
  listPuzzleCatalog,
  listStoredCatalog,
  createStoredPuzzle,
  deleteStoredPuzzle,
  scheduleStoredPuzzle,
  publicPuzzle,
  normalizeMarks,
  flattenMarks,
  isSolved,
  findWrongFills,
  serializeNonogramGame,
  formatDuration,
  SIZE: NONOGRAM_SIZE,
  MAX_LIVES: NONOGRAM_MAX_LIVES,
  MIN_SIZE: NONOGRAM_MIN_SIZE,
  MAX_SIZE: NONOGRAM_MAX_SIZE,
  PIXEL_PALETTE: NONOGRAM_PIXEL_PALETTE,
} = require('./nonogram');
const {
  getLondonDayKey: getSokobanDayKey,
  getPuzzleForDay: getSokobanPuzzleForDay,
  listUpcomingPuzzles: listUpcomingSokobanPuzzles,
  publicPuzzle: publicSokobanPuzzle,
  puzzleEngine,
  applyMove: applySokobanMove,
  replayMoves: replaySokobanMoves,
  normalizeDirection: normalizeSokobanDirection,
  isSolved: isSokobanSolved,
  serializeSokobanGame,
  createInitialGame: createInitialSokobanGame,
} = require('./sokoban');
const {
  getLondonDayKey: getBoggleDayKey,
  publicPuzzle: publicBogglePuzzle,
  evaluateWords: evaluateBoggleWords,
  serializeBoggleGame,
  ensureWordSet: ensureBoggleWordSet,
  getDictionaryUrl: getBoggleDictionaryUrl,
  ROUND_SECONDS: BOGGLE_ROUND_SECONDS,
} = require('./boggle');
const {
  getLondonDayKey: getConnectionsDayKey,
  getPuzzleForDay: getConnectionsPuzzleForDay,
  publicPuzzle: publicConnectionsPuzzle,
  evaluateGuesses: evaluateConnectionsGuesses,
  serializeConnectionsGame,
  MAX_MISTAKES: CONNECTIONS_MAX_MISTAKES,
  DIFFICULTIES: CONNECTIONS_DIFFICULTIES,
} = require('./connections');
const {
  getEncloseDayKey,
  resolveEnclosePuzzle,
  publicEnclosePuzzle,
  evaluateEncloseSubmission,
  serializeEncloseGame,
  ENCLOSE_LIVE_FROM,
} = require('./enclose');
const {
  getLondonDayKey: getLetterboxDayKey,
  getPuzzleForDay: getLetterboxPuzzleForDay,
  publicPuzzle: publicLetterboxPuzzle,
  evaluateChain: evaluateLetterboxChain,
  serializeLetterboxGame,
  compareLetterboxRows,
  resultLabel: letterboxResultLabel,
  LETTERBOX_LIVE_FROM,
} = require('./letterbox');
const {
  getLondonDayKey: getPipesDayKey,
  getPuzzleForDay: getPipesPuzzleForDay,
  publicPuzzle: publicPipesPuzzle,
  evaluateRotations: evaluatePipesRotations,
  serializePipesGame,
  comparePipesRows,
  pipesResultLabel,
  PIPES_LIVE_FROM,
} = require('./pipes');
const {
  getLondonDayKey: getToolboxKickDayKey,
  serializeToolboxKickGame,
  isToolboxKickRoundFullyDone,
  compareToolboxKickRows,
  toolboxKickResultLabel,
  collectToolboxKickRecords,
  collectToolboxKickAllTimeTop,
  markToolboxKickCaughtCheating,
  markToolboxKickExtraRun,
  buildToolboxKickForfeitPayload,
  clampDistance: clampToolboxKickDistance,
  normalizeMode: normalizeToolboxKickMode,
  getSuperRageStatus,
  SUPER_RAGE_COLLECTION,
  TOOLBOX_COSMETICS_COLLECTION,
  TOOLBOX_KICK_LIVE_FROM,
  getDailyYardForecast,
  getDailyBounties,
  TOOLBOX_SKINS_CATALOG,
  TOOLBOX_TRAILS_CATALOG,
  sanitizeToolboxHighlights,
  normalizeToolboxCosmetics,
} = require('./toolboxKick');
const {
  getLondonDayKey: getWantedDayKey,
  serializeWantedGame,
  compareWantedRows,
  wantedResultLabel,
  clampTimeMs: clampWantedTimeMs,
  clampPenalties: clampWantedPenalties,
  normalizeChallenge: normalizeWantedChallenge,
  gradeForTimeMs: wantedGradeForTimeMs,
  gradeForCombinedTimeMs: wantedGradeForCombinedTimeMs,
  WANTED_LIVE_FROM,
  PENALTY_MS: WANTED_PENALTY_MS,
} = require('./wanted');
const {
  getLondonDayKey: getStackWalkDayKey,
  serializeStackWalkGame,
  compareStackWalkRows,
  stackWalkResultLabel,
  clampDistance: clampStackWalkDistance,
  STACK_WALK_LIVE_FROM,
  STACK_WALK_PREVIEW_FROM,
} = require('./stackWalk');
const {
  serializeCountryHolesGame,
  compareCountryHolesRows,
  countryHolesResultLabel,
  clampStrokes: clampCountryHolesStrokes,
  clampPar: clampCountryHolesPar,
  clampToPar: clampCountryHolesToPar,
} = require('./countryHoles');
const {
  MAX_BUMPS: COACH_PARK_MAX_BUMPS,
  MAX_DAILY_TRIES: COACH_PARK_MAX_DAILY_TRIES,
  MIN_DURATION_MS: COACH_PARK_MIN_DURATION_MS,
  MAX_DURATION_MS: COACH_PARK_MAX_DURATION_MS,
  clampDurationMs: clampCoachParkDurationMs,
  clampBumps: clampCoachParkBumps,
  clampAttempts: clampCoachParkAttempts,
  clampTriesUsed: clampCoachParkTriesUsed,
  computeScoreMs: computeCoachParkScoreMs,
  normalizeAttemptHistory: normalizeCoachParkAttemptHistory,
  serializeCoachParkGame,
  compareCoachParkRows,
  coachParkResultLabel,
} = require('./coachPark');
const {
  DEFAULT_DAILY_PLAY_MS: COACH_CAP_DAILY_PLAY_MS,
  TIME_BOOST_COST: COACH_CAP_TIME_BOOST_COST,
  COACH_CAP_BLOCKED_UIDS,
  isCoachCapitalistBlocked,
  normalizeSeasonConfig: normalizeCoachCapSeasonConfig,
  loadPlayStatus: loadCoachCapPlayStatus,
  creditPlayHeartbeat: creditCoachCapPlayHeartbeat,
  purchasePlayTimeBoost: purchaseCoachCapPlayTimeBoost,
  startCoachCapitalistSeason,
  maybeRunScheduledSeasonLaunch,
  emptyStarterState: emptyCoachCapitalistStarterState,
  getLondonDayKey: getCoachCapPlayDayKey,
  getLondonWeekKey: getCoachCapWeekKey,
  listAdminPlayStatuses: listCoachCapAdminPlayStatuses,
  adminAdjustPlayTime: adminAdjustCoachCapPlayTime,
} = require('./coachCapitalistPlay');
const {
  getOrCreateSyndicateContract,
  advanceSyndicateContract,
  getSyndicateMultiplier,
  isSyndicateDirector,
} = require('./coachCapitalistSyndicate');
const {
  awardSyndicateTenderChips,
  maybeResolveGoldenTender,
  getTrafficOfficeState,
  assignDispatchRoute,
  placeGoldenTenderBid,
  claimGoldenTenderReward,
} = require('./coachCapitalistTrafficOffice');
const {
  listCardTrades,
  forgeShinyCard,
  createCardTrade,
  cancelCardTrade,
  acceptCardTrade,
} = require('./coachCapitalistCardExchange');
const {
  JOB_TYPES: COACH_DEPOT_JOB_TYPES,
  emptyDepot: emptyCoachDepot,
  normalizeDepot: normalizeCoachDepot,
  maxBays: coachDepotMaxBays,
  computeJobReward: computeCoachDepotJobReward,
  computeJobDurationMs: computeCoachDepotJobDurationMs,
  serializeJob: serializeCoachDepotJob,
  serializeDepot: serializeCoachDepot,
  jobLockedReason: coachDepotJobLockedReason,
  jobDispatchReadyReason: coachDepotJobDispatchReadyReason,
  pickDispatchAssets: coachDepotPickDispatchAssets,
  applyPurchase: coachDepotApplyPurchase,
  applyInspectionAfterClaim: coachDepotApplyInspectionAfterClaim,
  applyStaffContractAfterClaim: coachDepotApplyStaffContractAfterClaim,
  loadMapConfig: loadCoachDepotMapConfig,
  saveMapConfig: saveCoachDepotMapConfig,
  serializeMapConfig: serializeCoachDepotMapConfig,
  defaultMapConfig: defaultCoachDepotMapConfig,
  loadSpriteAnchors: loadCoachDepotSpriteAnchors,
  saveSpriteAnchors: saveCoachDepotSpriteAnchors,
  normalizeSpriteAnchors: normalizeCoachDepotSpriteAnchors,
  loadAssetMap: loadCoachDepotAssetMap,
  saveAssetMap: saveCoachDepotAssetMap,
  normalizeAssetMap: normalizeCoachDepotAssetMap,
} = require('./coachDepot');
const {
  recordFunStreakWin: recordFunStreakWinBase,
  recordFunStreakFail: recordFunStreakFailBase,
  loadFunStreaks,
  serializeAchievements,
} = require('./funStreaks');
const {
  getFunRotationForDay,
  assertFunGamePlayable,
  FUN_GAME_ROSTER,
  ROTATION_START_DAY_KEY,
  loadFunRotationSettings,
  saveFunRotationSettings,
  getDefaultRotationSettings,
} = require('./funRotation');
const {
  listFunContent,
  saveFunContent,
  deleteFunContent,
  validateTriviaPayload,
  validateConnectionsPayload,
  validateSokobanPayload,
  findPublishedForDay,
  triviaFromContent,
  connectionsFromContent,
  sokobanFromContent,
} = require('./funContent');
const {
  syncDayMedals,
  loadUserMedals,
  backfillAllMedals,
  collectDayKeysFromCollection,
} = require('./funMedals');
const { assignJointRanks, ordinal } = require('./funLeaderboard');
const {
  WORLD_CUP_COLLECTION,
  aggregatePollResults,
  applyMatchWinnerToBracket,
  buildInitialMatches,
  canManagePolls,
  displayAnswer,
  getLondonTimeParts,
  getNextConfirmationDayKey,
  getWorldCupMatchPollId,
  isMatchConfirmationDue,
  isWorldCupOwner,
  loadWorldCupMatchVotes,
  normalizeAnswerKey,
  revertWorldCupStep,
  sanitizeContenderItem,
  serializeWorldCup,
  syncWorldCupProgress,
} = require('./polls');
const {
  COLLECTION: EMERGENCY_PHONE_COLLECTION,
  EMERGENCY_PHONE_NUMBER,
  EMERGENCY_PHONE_TEL,
  parseDateKey,
  findCurrentShift,
  weeksSinceLastCover,
  serializeShift,
  canManageEmergencyPhone,
  formatDateLabel,
} = require('./emergencyPhone');

admin.initializeApp({
  storageBucket: process.env.GCLOUD_STORAGE_BUCKET || 'master-user-management.firebasestorage.app',
});

const db = admin.firestore();
const auth = admin.auth();

const gmailUser = defineSecret('GMAIL_USER');
const gmailPass = defineSecret('GMAIL_PASS');
const redshiftHost = defineSecret('REDSHIFT_HOST');
const redshiftPort = defineSecret('REDSHIFT_PORT');
const redshiftDatabase = defineSecret('REDSHIFT_DATABASE');
const redshiftUser = defineSecret('REDSHIFT_USER');
const redshiftPassword = defineSecret('REDSHIFT_PASSWORD');
const redshiftCustomer = defineSecret('REDSHIFT_CUSTOMER');
const ferdiaClientId = defineSecret('FERDIA_CLIENT_ID');
const ferdiaClientSecret = defineSecret('FERDIA_CLIENT_SECRET');
const hrNotificationEmail = defineString('HR_NOTIFICATION_EMAIL', {
  default: 'hradmin@countrylion.co.uk',
});
const FINANCE_REPORTS_SECRETS = [
  redshiftHost,
  redshiftPort,
  redshiftDatabase,
  redshiftUser,
  redshiftPassword,
  redshiftCustomer,
  ferdiaClientId,
  ferdiaClientSecret,
];

function applyRedshiftSecretsToEnv() {
  // Firebase secrets are only available when the function declares them.
  // Prefer secret values; fall back to plain process.env for local emulator.
  const pairs = [
    ['REDSHIFT_HOST', redshiftHost],
    ['REDSHIFT_PORT', redshiftPort],
    ['REDSHIFT_DATABASE', redshiftDatabase],
    ['REDSHIFT_USER', redshiftUser],
    ['REDSHIFT_PASSWORD', redshiftPassword],
    ['REDSHIFT_CUSTOMER', redshiftCustomer],
    ['FERDIA_CLIENT_ID', ferdiaClientId],
    ['FERDIA_CLIENT_SECRET', ferdiaClientSecret],
  ];
  for (const [key, secret] of pairs) {
    try {
      const value = secret.value();
      if (value) process.env[key] = value;
    } catch {
      // Secret not bound in this runtime (e.g. local without secrets).
    }
  }
}

const SESSION_COOKIE_NAME = '__session';
const SESSION_EXPIRES_IN_MS = 5 * 24 * 60 * 60 * 1000;
const MASTER_ADMIN_ROLE = 'admin';
const ALLOWED_ORIGINS = [
  /^https:\/\/([a-z0-9-]+\.)?countrylion\.co\.uk$/,
  /^https:\/\/master-user-management\.web\.app$/,
  /^https:\/\/master-user-management\.firebaseapp\.com$/,
  'http://localhost:5173',
];

const corsMiddleware = cors({
  origin: ALLOWED_ORIGINS,
  credentials: true,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'x-provision-secret'],
});

/** Per-request coin awards (Fun streaks etc.) auto-attached onto JSON responses. */
const coinAwardStore = new AsyncLocalStorage();

function pushRequestCoinAwards(awards) {
  const store = coinAwardStore.getStore();
  if (!store || !Array.isArray(awards) || !awards.length) return;
  for (const row of awards) {
    if (row && row.amount > 0 && row.reason) store.awards.push(row);
  }
}

function takeStreakCoinAwards(streak) {
  if (!streak || typeof streak !== 'object') return [];
  const awards = Array.isArray(streak.coinsAwarded) ? [...streak.coinsAwarded] : [];
  if (Object.prototype.hasOwnProperty.call(streak, 'coinsAwarded')) {
    delete streak.coinsAwarded;
  }
  return awards;
}

async function recordFunStreakWin(db, opts) {
  const streak = await recordFunStreakWinBase(db, opts);
  pushRequestCoinAwards(takeStreakCoinAwards(streak));
  return streak;
}

async function recordFunStreakFail(db, opts) {
  const streak = await recordFunStreakFailBase(db, opts);
  pushRequestCoinAwards(takeStreakCoinAwards(streak));
  return streak;
}

// Wraps an async onRequest handler with CORS and global error catching.
function withCors(handler) {
  return (req, res) => {
    corsMiddleware(req, res, (corsErr) => {
      if (corsErr) {
        res.status(500).json({ error: 'CORS error.' });
        return;
      }

      if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
      }

      coinAwardStore.run({ awards: [] }, () => {
        const originalJson = res.json.bind(res);
        res.json = (body) => {
          const store = coinAwardStore.getStore();
          const pending = store?.awards?.length ? store.awards.splice(0, store.awards.length) : [];
          if (
            pending.length
            && body
            && typeof body === 'object'
            && !Array.isArray(body)
            && body.error === undefined
          ) {
            const existing = Array.isArray(body.coinsAwarded) ? body.coinsAwarded : [];
            body = { ...body, coinsAwarded: existing.concat(pending) };
          }
          return originalJson(body);
        };

        handler(req, res).catch((error) => {
          console.error('Unhandled function error', error);
          if (!res.headersSent) {
            res.status(500).json({ error: 'Internal server error.' });
          }
        });
      });
    });
  };
}

function getCookieValue(cookieHeader, cookieName) {
  if (!cookieHeader) return null;

  const matches = cookieHeader
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p.startsWith(`${cookieName}=`))
    .map((p) => decodeURIComponent(p.slice(cookieName.length + 1)).trim())
    .filter((v) => v.length > 0)
    .sort((a, b) => b.length - a.length);

  return matches.length > 0 ? matches[0] : null;
}

function getCookieValues(cookieHeader, cookieName) {
  if (!cookieHeader) return [];

  const values = cookieHeader
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p.startsWith(`${cookieName}=`))
    .map((p) => decodeURIComponent(p.slice(cookieName.length + 1)).trim())
    .filter((v) => v.length > 0);

  return [...new Set(values)];
}

async function verifyAnySessionCookie(cookieHeader) {
  const candidates = getCookieValues(cookieHeader, SESSION_COOKIE_NAME);
  if (candidates.length === 0) return null;

  for (const candidate of candidates) {
    try {
      const decodedClaims = await auth.verifySessionCookie(candidate, true);
      return { decodedClaims, sessionCookie: candidate };
    } catch {
      // Try next candidate in case duplicate cookies contain stale tokens.
    }
  }

  return null;
}

function setSharedSessionCookie(res, sessionCookie) {
  const baseOptions = {
    httpOnly: true,
    maxAge: SESSION_EXPIRES_IN_MS,
    sameSite: 'none',
    secure: true,
    path: '/',
  };

  // Cross-subdomain cookie used by all portals.
  res.cookie(SESSION_COOKIE_NAME, sessionCookie, {
    ...baseOptions,
    domain: '.countrylion.co.uk',
  });

  // Host-only mirror prevents stale host cookies from diverging on employee portal.
  res.cookie(SESSION_COOKIE_NAME, sessionCookie, baseOptions);
}

function clearSharedSessionCookie(res) {
  const baseOptions = {
    httpOnly: true,
    maxAge: 0,
    sameSite: 'none',
    secure: true,
    path: '/',
  };

  res.cookie(SESSION_COOKIE_NAME, '', {
    ...baseOptions,
    domain: '.countrylion.co.uk',
  });

  res.cookie(SESSION_COOKIE_NAME, '', baseOptions);
}

const THEME_COOKIE_NAME = 'cl_theme';
const THEME_COOKIE_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

function setSharedThemeCookie(res, theme) {
  const normalized = normalizeThemePreference(theme);
  if (!normalized) return;

  const baseOptions = {
    httpOnly: false,
    maxAge: THEME_COOKIE_MAX_AGE_MS,
    sameSite: 'lax',
    secure: true,
    path: '/',
  };

  res.cookie(THEME_COOKIE_NAME, normalized, {
    ...baseOptions,
    domain: '.countrylion.co.uk',
  });

  res.cookie(THEME_COOKIE_NAME, normalized, baseOptions);
}

async function getUserProfile(uid) {
  const snapshot = await db.collection('users').doc(uid).get();
  return snapshot.exists ? { uid, ...snapshot.data() } : null;
}

function normalizeContactEmail(value) {
  if (value === undefined || value === null) return '';
  return String(value).trim().toLowerCase();
}

function slugEmailPart(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function buildCountryLionEmailBase(fullName) {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .map(slugEmailPart)
    .filter(Boolean);

  if (!parts.length) return '';
  if (parts.length === 1) return parts[0];
  return `${parts[0]}${parts[parts.length - 1]}`;
}

async function isEmailTakenByAnotherUser(email, excludeUid = '') {
  const normalizedEmail = normalizeContactEmail(email);
  if (!normalizedEmail) return false;

  try {
    const authUser = await auth.getUserByEmail(normalizedEmail);
    if (authUser && authUser.uid !== excludeUid) return true;
  } catch (error) {
    const code = error?.code || error?.errorInfo?.code || '';
    if (code && code !== 'auth/user-not-found') {
      throw error;
    }
  }

  const snapshot = await db.collection('users').where('email', '==', normalizedEmail).limit(5).get();
  return snapshot.docs.some((doc) => doc.id !== excludeUid);
}

async function generateCountryLionEmailForName(fullName, excludeUid = '') {
  const base = buildCountryLionEmailBase(fullName);
  if (!base) return '';

  for (let suffix = 0; suffix < 1000; suffix += 1) {
    const local = suffix === 0 ? base : `${base}${suffix}`;
    const candidate = `${local}@countrylion.co.uk`;
    // eslint-disable-next-line no-await-in-loop
    const taken = await isEmailTakenByAnotherUser(candidate, excludeUid);
    if (!taken) return candidate;
  }

  throw new Error('Unable to generate a unique @countrylion.co.uk email for this employee.');
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function applyBusinessContactEmailFields(profile = {}, overrides = {}) {
  const merged = { ...profile, ...overrides };
  return buildContactEmailFields(merged);
}

function isAuthorizedPortalProvisionRequest(req) {
  const headerSecret = req.headers['x-provision-secret'];
  if (!headerSecret) return false;

  const secrets = [
    process.env.ASSESSMENT_PROVISION_SECRET,
    process.env.MENTOR_PROVISION_SECRET,
    process.env.CPC_PROVISION_SECRET,
    process.env.COMPLIANCE_PROVISION_SECRET,
    process.env.TRAINING_PROVISION_SECRET,
    process.env.HOLIDAYS_PROVISION_SECRET,
  ].filter(Boolean);

  return secrets.includes(headerSecret);
}

/**
 * Award Fun attempt coins only. Idempotent; ignores practice.
 * Podium (1st/2nd/3rd) coins settle at London midnight — never on live win.
 * @returns {Promise<Array<{amount:number, reason:string}>>}
 */
async function awardFunGameCoins({
  uid,
  fullName = '',
  gameKey,
  dayKey,
  practice = false,
}) {
  if (practice || !uid || !gameKey || !dayKey) return [];
  const FieldValue = admin.firestore.FieldValue;
  const coinsAwarded = [];
  try {
    const attemptResult = await maybeAwardFunAttempt(db, {
      uid,
      gameKey,
      dayKey,
      FieldValue,
      fullName,
      practice: false,
    });
    const attemptAward = toCoinAward({ ...attemptResult, reason: attemptResult.reason || 'fun_attempt' });
    if (attemptAward) coinsAwarded.push(attemptAward);
  } catch (error) {
    console.warn('awardFunGameCoins failed', gameKey, error?.message || error);
  }
  pushRequestCoinAwards(coinsAwarded);
  return coinsAwarded;
}

/**
 * Profile completeness coins — once per employee forever, and only when that
 * employee saves their own profile. Managers filling in someone else's details
 * must not award (or toast) coins for either party.
 * coin_ledger keys (profile:{reason}:{uid}) block farming via clear/re-fill.
 * @returns {Promise<Array<{amount:number, reason:string}>>}
 */
async function awardProfileCompletionCoins({
  uid,
  fullName = '',
  afterProfile = {},
  isOwnProfile = false,
}) {
  if (!uid || !isOwnProfile) return [];
  const FieldValue = admin.firestore.FieldValue;
  const coinsAwarded = [];
  const awards = [
    {
      field: 'nextOfKin',
      reason: 'next_of_kin',
      amount: COIN_AMOUNTS.next_of_kin,
      key: `profile:next_of_kin:${uid}`,
      // Name + phone required so a half-filled NOK does not pay out.
      isComplete: (p) => {
        const nok = p?.nextOfKin || {};
        return Boolean(String(nok.name || '').trim() && String(nok.phoneNumber || '').trim());
      },
    },
    {
      field: 'phoneNumber',
      reason: 'phone_number',
      amount: COIN_AMOUNTS.phone_number,
      key: `profile:phone_number:${uid}`,
      isComplete: (p) => Boolean(String(p?.phoneNumber || '').trim()),
    },
    {
      field: 'address',
      reason: 'home_address',
      amount: COIN_AMOUNTS.home_address,
      key: `profile:home_address:${uid}`,
      isComplete: (p) => {
        const a = p?.address || {};
        return Boolean(String(a.line1 || '').trim() && String(a.postcode || '').trim());
      },
    },
    {
      field: 'personalEmail',
      reason: 'personal_email',
      amount: COIN_AMOUNTS.personal_email,
      key: `profile:personal_email:${uid}`,
      isComplete: (p) => Boolean(String(p?.personalEmail || '').trim()),
    },
  ];

  for (const row of awards) {
    try {
      if (!row.isComplete(afterProfile)) continue;
      const result = await awardCoins(db, {
        uid,
        amount: row.amount,
        reason: row.reason,
        idempotencyKey: row.key,
        FieldValue,
        fullName,
        meta: { refType: 'profile', refId: row.field },
      });
      const award = toCoinAward(result);
      if (award) coinsAwarded.push(award);
    } catch (error) {
      console.warn('awardProfileCompletionCoins failed', row.reason, error?.message || error);
    }
  }
  pushRequestCoinAwards(coinsAwarded);
  return coinsAwarded;
}

function withCoinAwards(payload, ...awardLists) {
  const coinsAwarded = awardLists
    .flat()
    .filter((row) => row && row.amount > 0 && row.reason);
  if (coinsAwarded.length) {
    return { ...payload, coinsAwarded };
  }
  return payload;
}

function canLookupBusinessContactEmail(caller, portal) {
  if (!caller || caller.isActive === false) return false;
  if (caller.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) return true;
  if (canEditAllEmployeeFields(caller, getEffectivePortalRole)) return true;
  if (!portal) return false;

  const role = getEffectivePortalRole(caller, portal);
  return role === 'admin' || role === 'manager';
}

async function resolveUserProfileForContactLookup({ uid, email }) {
  if (uid) {
    const profile = await getUserProfile(String(uid).trim());
    if (profile) return profile;
  }

  const normalizedEmail = normalizeContactEmail(email);
  if (!normalizedEmail) return null;

  const snapshot = await db.collection('users').where('email', '==', normalizedEmail).limit(1).get();
  if (snapshot.empty) return null;

  const doc = snapshot.docs[0];
  return { uid: doc.id, ...doc.data() };
}

// Verifies the __session cookie and returns the admin profile, or null if invalid.
async function getVerifiedAdminFromRequest(req) {
  const verified = await verifyAnySessionCookie(req.headers.cookie);
  if (!verified) return null;

  try {
    const profile = await getUserProfile(verified.decodedClaims.uid);
    if (!profile || !profile.isActive) return null;
    if (profile.portalsAccess?.master_admin !== MASTER_ADMIN_ROLE) return null;
    return profile;
  } catch {
    return null;
  }
}

function sanitizePortalsAccess(portalsAccess) {
  if (!portalsAccess || typeof portalsAccess !== 'object' || Array.isArray(portalsAccess)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(portalsAccess).filter(
      ([, role]) => typeof role === 'string' && role.trim().length > 0,
    ),
  );
}

const {
  sanitizeFeatureAccess,
  hasFeatureAccess,
  canAccessFinanceReports,
} = require('./featureAccess');
const { getFinanceDashboard, getWalkaroundComplianceReport } = require('./financeReports/financeService');
const { getComparisonReport } = require('./financeReports/comparisonReportService');
const { getCoachManagerWorksheet } = require('./financeReports/coachManagerService');

function canAccessBonusAdmin(profile) {
  if (!profile) return false;
  if (hasFeatureAccess(profile, 'bonus_deductions')) return true;
  return canManageCases(profile, getEffectivePortalRole);
}

function sanitizePortalMappings(portalMappings) {
  if (!portalMappings || typeof portalMappings !== 'object' || Array.isArray(portalMappings)) {
    return {};
  }

  const sanitized = {};

  for (const [portalKey, mapping] of Object.entries(portalMappings)) {
    if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) continue;

    const profileId =
      typeof mapping.profileId === 'string' && mapping.profileId.trim().length > 0
        ? mapping.profileId.trim()
        : '';

    const entry = {};
    if (profileId) entry.profileId = profileId;
    if (portalKey === 'cpc_app' && typeof mapping.qualifiesAsDriver === 'boolean') {
      entry.qualifiesAsDriver = mapping.qualifiesAsDriver;
    }

    if (Object.keys(entry).length > 0) {
      sanitized[portalKey] = entry;
    }
  }

  return sanitized;
}

function mergePortalsAccessFillGaps(preferred = {}, fallback = {}) {
  return {
    ...sanitizePortalsAccess(fallback),
    ...sanitizePortalsAccess(preferred),
  };
}

function mergePortalMappingsFillGaps(preferred = {}, fallback = {}) {
  const merged = { ...sanitizePortalMappings(fallback) };
  const primary = sanitizePortalMappings(preferred);

  for (const [portalKey, mapping] of Object.entries(primary)) {
    const existing = merged[portalKey] || {};
    const next = { ...existing };

    if (mapping.profileId) {
      next.profileId = mapping.profileId;
    } else if (!next.profileId && existing.profileId) {
      next.profileId = existing.profileId;
    }

    if (portalKey === 'cpc_app' && typeof mapping.qualifiesAsDriver === 'boolean') {
      next.qualifiesAsDriver = mapping.qualifiesAsDriver;
    } else if (
      portalKey === 'cpc_app'
      && next.qualifiesAsDriver === undefined
      && typeof existing.qualifiesAsDriver === 'boolean'
    ) {
      next.qualifiesAsDriver = existing.qualifiesAsDriver;
    }

    merged[portalKey] = next;
  }

  return sanitizePortalMappings(merged);
}

const DISCIPLINARY_STAGES = new Set([
  'intake',
  'investigation',
  'hearing_invite',
  'hearing',
  'outcome',
  'appeal',
  'closure',
]);

const DISCIPLINARY_CASE_TYPES = new Set([
  'attendance',
  'conduct',
  'performance',
  'policy',
  'other',
]);

const DISCIPLINARY_DOCUMENT_TYPES = new Set([
  'evidence',
  'letter',
  'minutes',
  'warning',
  'outcome',
  'invite',
  'suspension_letter',
  'training_outline',
  'pip_plan',
  'file_note_signed',
  'other',
]);

const MAX_DISCIPLINARY_UPLOAD_BYTES = 10 * 1024 * 1024;

function getSharePointConfig() {
  return {
    tenantId: process.env.MS_GRAPH_TENANT_ID || '',
    clientId: process.env.MS_GRAPH_CLIENT_ID || '',
    clientSecret: process.env.MS_GRAPH_CLIENT_SECRET || '',
  };
}

function toTrimmedString(value) {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

function sanitizeDisciplinaryCaseInput(input = {}) {
  const caseType = toTrimmedString(input.caseType).toLowerCase();
  const initialStage = toTrimmedString(input.stage).toLowerCase();
  return {
    employeeUid: toTrimmedString(input.employeeUid),
    caseType: DISCIPLINARY_CASE_TYPES.has(caseType) ? caseType : 'other',
    title: toTrimmedString(input.title),
    summary: toTrimmedString(input.summary),
    severity: toTrimmedString(input.severity).toLowerCase() || 'low',
    managerUid: toTrimmedString(input.managerUid),
    stage: DISCIPLINARY_STAGES.has(initialStage) ? initialStage : 'intake',
    dueAt: toTrimmedString(input.dueAt),
    sourceIncidentId: toTrimmedString(input.sourceIncidentId),
  };
}

function sanitizeAttendanceIncidentInput(input = {}) {
  return {
    employeeUid: toTrimmedString(input.employeeUid),
    incidentType: toTrimmedString(input.incidentType).toLowerCase() || 'late',
    incidentAt: toTrimmedString(input.incidentAt),
    minutesLate: Number.isFinite(Number(input.minutesLate)) ? Number(input.minutesLate) : 0,
    reason: toTrimmedString(input.reason),
    notes: toTrimmedString(input.notes),
  };
}

async function appendDisciplinaryEvent(caseId, eventType, payload, actor) {
  await db.collection('disciplinary_case_events').add({
    caseId,
    eventType,
    payload: payload || {},
    actorUid: actor?.uid || '',
    actorRole: actor?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE ? 'admin' : 'user',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });
}

function buildDuplicateSuggestion(employeeA, employeeB) {
  const score = employeeNameSimilarity(employeeA.fullName, employeeB.fullName);
  const aHasPortal = hasPortalAccount(employeeA);
  const bHasPortal = hasPortalAccount(employeeB);

  let suggestedPrimaryUid = employeeA.uid;
  let reason = 'Alphabetical default';

  if (aHasPortal && !bHasPortal) {
    suggestedPrimaryUid = employeeA.uid;
    reason = 'Has portal login';
  } else if (!aHasPortal && bHasPortal) {
    suggestedPrimaryUid = employeeB.uid;
    reason = 'Has portal login';
  } else if (aHasPortal && bHasPortal) {
    reason = 'Both have portal logins — review carefully';
  }

  return {
    score,
    reason,
    suggestedPrimaryUid,
    employees: [
      buildEmployeeProfileResponse(employeeA),
      buildEmployeeProfileResponse(employeeB),
    ],
  };
}

/**
 * Whether a CPC portal user should appear in driver compliance / delegate lists.
 * Drivers always qualify; trainers/admins only when explicitly flagged in UM.
 * @param {object} user Firestore user profile
 * @return {boolean}
 */
function getCpcQualifiesAsDriver(user) {
  const role = getEffectivePortalRole(user, 'cpc_app');
  if (!role) return false;
  if (role === 'driver') return true;
  if (role === 'trainer' || role === 'admin') {
    return user?.portalMappings?.cpc_app?.qualifiesAsDriver === true;
  }
  return false;
}

function getEffectivePortalRole(profile, portal) {
  const explicitRole = profile?.portalsAccess?.[portal];
  if (typeof explicitRole === 'string' && explicitRole.trim().length > 0) {
    return explicitRole.trim();
  }

  // Master admins implicitly get HR, CPC, Cases, Vehicles, and Attendance admin access.
  if (portal === 'hr_app' && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    return 'admin';
  }
  if (portal === 'cpc_app' && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    return 'admin';
  }
  if (portal === 'cases_app' && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    return 'admin';
  }
  if (portal === 'vehicles_app' && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    return 'admin';
  }
  if (portal === 'attendance_app' && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    return 'admin';
  }

  return '';
}

function buildEffectiveProfile(profile) {
  if (!profile || typeof profile !== 'object') return profile;

  const nextPortalsAccess = {
    ...(profile.portalsAccess || {}),
  };

  if (!nextPortalsAccess.hr_app && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    nextPortalsAccess.hr_app = 'admin';
  }
  if (!nextPortalsAccess.cases_app && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    nextPortalsAccess.cases_app = 'admin';
  }
  if (!nextPortalsAccess.cpc_app && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    nextPortalsAccess.cpc_app = 'admin';
  }
  if (!nextPortalsAccess.vehicles_app && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    nextPortalsAccess.vehicles_app = 'admin';
  }
  if (!nextPortalsAccess.attendance_app && profile?.portalsAccess?.master_admin === MASTER_ADMIN_ROLE) {
    nextPortalsAccess.attendance_app = 'admin';
  }

  return {
    ...profile,
    portalsAccess: nextPortalsAccess,
    canIssueKudos: canIssueKudos({ ...profile, portalsAccess: nextPortalsAccess }, getEffectivePortalRole),
    coachCapitalistBlocked: isCoachCapitalistBlocked(profile),
  };
}

// Calls the mentor portal's /api/provisionUser endpoint to create or update a user
// profile in the mentor Firestore. Non-blocking — errors are logged but do not fail the caller.
async function provisionMentorUser({ uid, email, fullName, role, isActive = true }) {
  const mentorUrl = process.env.MENTOR_PORTAL_URL;
  const secret = process.env.MENTOR_PROVISION_SECRET;

  if (!mentorUrl || !secret) {
    console.warn('provisionMentorUser: MENTOR_PORTAL_URL or MENTOR_PROVISION_SECRET not configured, skipping.');
    return;
  }

  try {
    const response = await fetch(`${mentorUrl}/api/provisionUser`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-provision-secret': secret,
      },
      body: JSON.stringify({ uid, email, fullName, role, isActive }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      console.error(`provisionMentorUser: mentor responded ${response.status} — ${body}`);
    }
  } catch (err) {
    console.error('provisionMentorUser: request failed —', err.message);
  }
}

async function revokePortalLogin(uid) {
  if (!uid) return;
  try {
    await auth.updateUser(uid, { disabled: true });
  } catch (error) {
    if (error?.code !== 'auth/user-not-found') {
      console.error('revokePortalLogin disable failed', uid, error);
    }
  }
  try {
    await auth.revokeRefreshTokens(uid);
  } catch (error) {
    if (error?.code !== 'auth/user-not-found') {
      console.error('revokePortalLogin revoke failed', uid, error);
    }
  }
}

// Calls the assessment portal's /api/provisionUser endpoint to create or update a user
// profile in the assessment Firestore. Non-blocking - errors are logged but do not fail the caller.
async function provisionAssessmentUser({ uid, email, fullName, role, profileId = '', contactEmail = '', isActive = true }) {
  const assessmentUrl = process.env.ASSESSMENT_PORTAL_URL;
  const secret = process.env.ASSESSMENT_PROVISION_SECRET;

  if (!assessmentUrl || !secret) {
    console.warn('provisionAssessmentUser: ASSESSMENT_PORTAL_URL or ASSESSMENT_PROVISION_SECRET not configured, skipping.');
    return;
  }

  try {
    const response = await fetch(`${assessmentUrl}/api/provisionUser`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-provision-secret': secret,
      },
      body: JSON.stringify({ uid, email, fullName, role, profileId, contactEmail, isActive }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      console.error(`provisionAssessmentUser: assessment responded ${response.status} - ${body}`);
    }
  } catch (err) {
    console.error('provisionAssessmentUser: request failed -', err.message);
  }
}

// Calls the CPC portal's /api/provisionUser endpoint to create or update a driver profile.
// Non-blocking — errors are logged but do not fail the caller.
async function provisionCpcUser({ uid, email, fullName, role, portalMappings = {}, previousUid = '', isActive = true }) {
  const cpcUrl = process.env.CPC_PORTAL_URL;
  const secret = process.env.CPC_PROVISION_SECRET;

  if (!cpcUrl || !secret) {
    console.warn('provisionCpcUser: CPC_PORTAL_URL or CPC_PROVISION_SECRET not configured, skipping.');
    return;
  }

  const qualifiesAsDriver = getCpcQualifiesAsDriver({
    portalsAccess: { cpc_app: role },
    portalMappings,
  });

  try {
    const response = await fetch(`${cpcUrl}/api/provisionUser`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-provision-secret': secret,
      },
      body: JSON.stringify({
        uid,
        email,
        fullName,
        role,
        qualifiesAsDriver,
        portalMappings,
        previousUid,
        isActive,
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      console.error(`provisionCpcUser: CPC portal responded ${response.status} - ${body}`);
    }
  } catch (err) {
    console.error('provisionCpcUser: request failed -', err.message);
  }
}

// Calls the Weekend Availability / compliance portal provision endpoint.
// Creates or links a local users/{initials} profile. Non-blocking.
async function provisionComplianceUser({ uid, email, fullName, role, profileId = '', isActive = true }) {
  const complianceUrl = process.env.COMPLIANCE_PORTAL_URL;
  const secret = process.env.COMPLIANCE_PROVISION_SECRET;

  if (!complianceUrl || !secret) {
    console.warn(
      'provisionComplianceUser: COMPLIANCE_PORTAL_URL or COMPLIANCE_PROVISION_SECRET not configured, skipping.',
    );
    return null;
  }

  try {
    const response = await fetch(`${complianceUrl}/api/provisionUser`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-provision-secret': secret,
      },
      body: JSON.stringify({ uid, email, fullName, role, profileId, isActive }),
    });

    const bodyText = await response.text().catch(() => '');
    let payload = null;
    try {
      payload = bodyText ? JSON.parse(bodyText) : null;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      console.error(`provisionComplianceUser: compliance responded ${response.status} - ${bodyText}`);
      return null;
    }

    const initials =
      typeof payload?.initials === 'string' && payload.initials.trim()
        ? payload.initials.trim().toUpperCase()
        : '';

    // Only write back profileId when we still need one, or when the portal
    // confirmed the same mapped initials. Never overwrite a deliberate mapping
    // with a different auto-generated initials value.
    if (initials) {
      try {
        const userRef = db.collection('users').doc(uid);
        const snap = await userRef.get();
        const existingMappings =
          snap.exists && snap.data()?.portalMappings && typeof snap.data().portalMappings === 'object'
            ? snap.data().portalMappings
            : {};
        const existingProfileId =
          typeof existingMappings.compliance_app?.profileId === 'string'
            ? existingMappings.compliance_app.profileId.trim().toUpperCase()
            : '';
        const providedProfileId =
          typeof profileId === 'string' && profileId.trim() ? profileId.trim().toUpperCase() : '';

        const shouldWrite =
          !existingProfileId ||
          existingProfileId === initials ||
          (providedProfileId && providedProfileId === initials);

        if (shouldWrite) {
          await userRef.set(
            {
              portalMappings: {
                ...existingMappings,
                compliance_app: {
                  ...(existingMappings.compliance_app || {}),
                  profileId: initials,
                },
              },
            },
            { merge: true },
          );
        } else {
          console.warn(
            `provisionComplianceUser: keeping existing mapping ${existingProfileId}, ignoring returned ${initials}`,
          );
        }
      } catch (mapErr) {
        console.error('provisionComplianceUser: failed to write portalMappings -', mapErr.message);
      }
    }

    return payload;
  } catch (err) {
    console.error('provisionComplianceUser: request failed -', err.message);
    return null;
  }
}

async function provisionTrainingUser({
  uid,
  email,
  fullName,
  role,
  isActive = true,
  drivingStaff = false,
  isDriver = false,
  jobRole = '',
  department = '',
}) {
  const trainingUrl = process.env.TRAINING_PORTAL_URL;
  const secret = process.env.TRAINING_PROVISION_SECRET;

  if (!trainingUrl || !secret) {
    console.warn('provisionTrainingUser: TRAINING_PORTAL_URL or TRAINING_PROVISION_SECRET not configured, skipping.');
    return { ok: false, skipped: true };
  }

  const normalizedRole = ['learner', 'staff', 'user'].includes(String(role || '').toLowerCase())
    ? 'employee'
    : (role || 'employee');

  try {
    const response = await fetch(`${trainingUrl}/api/provisionUser`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-provision-secret': secret,
      },
      body: JSON.stringify({
        uid,
        email,
        fullName,
        role: normalizedRole,
        isActive,
        drivingStaff: drivingStaff === true || isDriver === true,
        isDriver: isDriver === true,
        jobRole,
        department,
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      console.error(`provisionTrainingUser: training responded ${response.status} — ${body}`);
      return { ok: false, status: response.status, body };
    }
    return { ok: true };
  } catch (err) {
    console.error('provisionTrainingUser: request failed —', err.message);
    return { ok: false, error: err.message };
  }
}

async function deprovisionTrainingUser({ uid, email, fullName }) {
  const trainingUrl = process.env.TRAINING_PORTAL_URL;
  const secret = process.env.TRAINING_PROVISION_SECRET;

  if (!trainingUrl || !secret || !uid) return { ok: false, skipped: true };

  try {
    const response = await fetch(`${trainingUrl}/api/deprovisionUser`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-provision-secret': secret,
      },
      body: JSON.stringify({ uid, email, fullName }),
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      console.error(`deprovisionTrainingUser: training responded ${response.status} — ${body}`);
      return { ok: false, status: response.status, body };
    }
    return { ok: true };
  } catch (err) {
    console.error('deprovisionTrainingUser: request failed —', err.message);
    return { ok: false, error: err.message };
  }
}

async function provisionHolidaysUser({ uid, email, fullName, role, profile }) {
  const holidaysUrl = process.env.HOLIDAYS_PORTAL_URL;
  const secret = process.env.HOLIDAYS_PROVISION_SECRET;

  if (!holidaysUrl || !secret) {
    console.warn('provisionHolidaysUser: HOLIDAYS_PORTAL_URL or HOLIDAYS_PROVISION_SECRET not configured, skipping.');
    return;
  }

  const employeeProfile = profile?.employeeProfile || {};

  try {
    const response = await fetch(`${holidaysUrl}/api/provisionUser`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-provision-secret': secret,
      },
      body: JSON.stringify({
        uid,
        email,
        fullName,
        role,
        isActive: profile?.isActive !== false,
        portalsAccess: profile?.portalsAccess || {},
        employeeProfile: {
          department: employeeProfile.department || '',
          jobRole: employeeProfile.jobRole || '',
          managerUid: employeeProfile.managerUid || '',
          managerName: employeeProfile.managerName || '',
          managerEmail: employeeProfile.managerEmail || '',
          isDriver: employeeProfile.isDriver === true,
          canDrive: employeeProfile.canDrive === true,
          drivingStaff: employeeProfile.drivingStaff === true || employeeProfile.isDriver === true,
          startDate: employeeProfile.startDate || employeeProfile.hireDate || '',
          contractType: employeeProfile.contractType || '',
          hoursPerWeek: Number(employeeProfile.hoursPerWeek || 0),
          annualContractedHours: Number(employeeProfile.annualContractedHours || 0),
          bonusHoursMode: employeeProfile.bonusHoursMode || '',
          proRataBase: employeeProfile.proRataBase || '',
          fte: Number(employeeProfile.fte || 0),
          termTimeWeeks: Number(employeeProfile.termTimeWeeks || 0),
          termTimeDaysPerWeek:
            employeeProfile.termTimeDaysPerWeek !== undefined && employeeProfile.termTimeDaysPerWeek !== null && employeeProfile.termTimeDaysPerWeek !== ''
              ? Number(employeeProfile.termTimeDaysPerWeek)
              : null,
          termTimeReservedDays:
            employeeProfile.termTimeReservedDays !== undefined && employeeProfile.termTimeReservedDays !== null && employeeProfile.termTimeReservedDays !== ''
              ? Number(employeeProfile.termTimeReservedDays)
              : null,
          holidaySchemeId: employeeProfile.holidaySchemeId || '',
          carryOverDays: Number(employeeProfile.carryOverDays || 0),
          bankInLieuBalance: Number(employeeProfile.bankInLieuBalance || 0),
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      console.error(`provisionHolidaysUser: holidays responded ${response.status} - ${body}`);
    }
  } catch (err) {
    console.error('provisionHolidaysUser: request failed -', err.message);
  }
}

// POST { idToken } → sets __session cookie
exports.loginWithCookie = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const idToken = req.body?.idToken;

    if (!idToken || typeof idToken !== 'string') {
      res.status(400).json({ error: 'idToken is required.' });
      return;
    }

    const decodedToken = await auth.verifyIdToken(idToken, true);
    const profile = await getUserProfile(decodedToken.uid);

    if (!profile) {
      res.status(403).json({ error: 'User profile not found.' });
      return;
    }

    if (!profile.isActive) {
      res.status(403).json({ error: 'User account is inactive.' });
      return;
    }

    if (profile.portalsAccess?.master_admin !== MASTER_ADMIN_ROLE) {
      res.status(403).json({ error: 'Master admin access is required.' });
      return;
    }

    const sessionCookie = await auth.createSessionCookie(idToken, {
      expiresIn: SESSION_EXPIRES_IN_MS,
    });

    setSharedSessionCookie(res, sessionCookie);
    setSharedThemeCookie(res, profile.themePreference);

    res.status(200).json({ status: 'ok' });
  }),
);

// POST { idToken } → sets __session cookie for any active portal user
exports.loginPortalUser = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const idToken = req.body?.idToken;

    if (!idToken || typeof idToken !== 'string') {
      res.status(400).json({ error: 'idToken is required.' });
      return;
    }

    const decodedToken = await auth.verifyIdToken(idToken, true);
    const profile = await getUserProfile(decodedToken.uid);

    if (!profile) {
      res.status(403).json({ error: 'User profile not found.' });
      return;
    }

    if (!profile.isActive) {
      res.status(403).json({ error: 'User account is inactive.' });
      return;
    }

    const sessionCookie = await auth.createSessionCookie(idToken, {
      expiresIn: SESSION_EXPIRES_IN_MS,
    });

    setSharedSessionCookie(res, sessionCookie);
    setSharedThemeCookie(res, profile.themePreference);

    // Return effective access (including implicit HR for master admins) for redirect logic.
    res.status(200).json({ status: 'ok', user: buildEffectiveProfile(profile) });
  }),
);

// POST → clears the __session cookie for cross-subdomain logout
exports.logoutPortalUser = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    clearSharedSessionCookie(res);

    res.status(200).json({ status: 'ok' });
  }),
);

// GET → returns current admin profile if session cookie is valid
exports.verifySession = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const adminProfile = await getVerifiedAdminFromRequest(req);

    if (!adminProfile) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }

    const verified = await verifyAnySessionCookie(req.headers.cookie);
    if (verified?.sessionCookie) {
      setSharedSessionCookie(res, verified.sessionCookie);
    }
    setSharedThemeCookie(res, adminProfile.themePreference);

    res.status(200).json({ user: buildEffectiveProfile(adminProfile) });
  }),
);

// POST { email, password, fullName, isActive?, portalsAccess?, portalMappings? } → creates Firebase Auth user + Firestore profile
exports.adminCreateUser = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);

    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const {
      email,
      password,
      fullName,
      isActive = true,
      portalsAccess = {},
      featureAccess = {},
      portalMappings = {},
      businessCommsEmail,
    } = req.body || {};

    if (!email || !password || !fullName) {
      res.status(400).json({ error: 'email, password, and fullName are required.' });
      return;
    }

    const contactFields = applyBusinessContactEmailFields({
      email,
      businessCommsEmail: normalizeBusinessCommsEmail(businessCommsEmail),
    });

    try {
      const userRecord = await auth.createUser({
        email,
        password,
        displayName: fullName,
        disabled: !isActive,
      });

      const sanitizedPortalsAccess = sanitizePortalsAccess(portalsAccess);
      if (!sanitizedPortalsAccess.mentoring_app) {
        sanitizedPortalsAccess.mentoring_app = 'new_starter';
      }
      const sanitizedFeatureAccess = sanitizeFeatureAccess(featureAccess);
      const sanitizedPortalMappings = sanitizePortalMappings(portalMappings);
      const employeeProfile = sanitizeEmployeeProfile(req.body.employeeProfile || {});
      if (req.body.lineManagerId) {
        employeeProfile.lineManagerId = String(req.body.lineManagerId).trim();
        employeeProfile.managerUid = employeeProfile.lineManagerId;
        employeeProfile.lineManagerName = String(req.body.lineManagerName || '').trim();
        employeeProfile.managerName = employeeProfile.lineManagerName;
        employeeProfile.manager = employeeProfile.lineManagerName;
      }

      await db.collection('users').doc(userRecord.uid).set({
        email,
        fullName,
        isActive: Boolean(isActive),
        portalsAccess: sanitizedPortalsAccess,
        featureAccess: sanitizedFeatureAccess,
        portalMappings: sanitizedPortalMappings,
        businessCommsEmail: contactFields.businessCommsEmail,
        contactEmail: contactFields.contactEmail,
        employeeProfile,
      });

      await provisionPortalUsers(
        userRecord.uid,
        sanitizedPortalsAccess,
        {
          email,
          fullName,
          isActive: Boolean(isActive),
          businessCommsEmail: contactFields.businessCommsEmail,
          contactEmail: contactFields.contactEmail,
        },
        sanitizedPortalMappings,
      );

      res.status(201).json({ uid: userRecord.uid, message: 'User created successfully.' });
    } catch (error) {
      const code = error?.code || error?.errorInfo?.code || '';

      if (code === 'auth/email-already-exists') {
        res.status(409).json({ error: 'A user with this email already exists.' });
        return;
      }

      if (code === 'auth/invalid-password') {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }

      if (code === 'auth/invalid-email') {
        res.status(400).json({ error: 'The email address is invalid.' });
        return;
      }

      console.error('adminCreateUser failed', error);
      res.status(500).json({ error: 'Failed to create user.' });
    }
  }),
);

// POST { uid, password?, portalsAccess?, portalMappings?, isActive? }
// Creates a Firebase Auth login for an existing HR-only employee record and migrates their profile.
exports.adminEnablePortalLogin = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const {
      uid,
      password = 'socket',
      isActive,
      portalsAccess = {},
      featureAccess = {},
      portalMappings = {},
    } = req.body || {};

    if (!uid || typeof uid !== 'string') {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }

    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'password must be at least 6 characters.' });
      return;
    }

    try {
      const existing = await getUserProfile(uid);
      if (!existing) {
        res.status(404).json({ error: 'Employee record not found.' });
        return;
      }

      if (existing.hasPortalAccount !== false) {
        res.status(400).json({ error: 'This employee already has a portal login.' });
        return;
      }

      const email = normalizeContactEmail(existing.email);
      if (!email || !isValidEmail(email)) {
        res.status(400).json({
          error: 'A valid work email is required before creating a portal login.',
        });
        return;
      }

      const active = typeof isActive === 'boolean' ? isActive : existing.isActive !== false;
      const sanitizedPortalsAccess = sanitizePortalsAccess(portalsAccess);
      const sanitizedFeatureAccess = sanitizeFeatureAccess(featureAccess);
      const sanitizedPortalMappings = sanitizePortalMappings(portalMappings);

      let targetUid = uid;
      let createdAuth = false;
      const previousUid = uid;

      try {
        const authUser = await auth.getUserByEmail(email);
        targetUid = authUser.uid;

        if (targetUid !== uid) {
          const authProfile = await getUserProfile(targetUid);
          if (authProfile && authProfile.hasPortalAccount !== false) {
            res.status(409).json({
              error: 'A portal account with this work email already exists.',
            });
            return;
          }

          const mergedPortalsAccess = mergePortalsAccessFillGaps(
            sanitizedPortalsAccess,
            mergePortalsAccessFillGaps(existing.portalsAccess || {}, authProfile?.portalsAccess || {}),
          );
          const mergedPortalMappings = mergePortalMappingsFillGaps(
            sanitizedPortalMappings,
            mergePortalMappingsFillGaps(existing.portalMappings || {}, authProfile?.portalMappings || {}),
          );

          const mergedProfile = {
            ...authProfile,
            ...existing,
            email,
            fullName: existing.fullName || authProfile?.fullName || '',
            employeeProfile: mergeEmployeeProfiles(
              authProfile?.employeeProfile,
              existing.employeeProfile,
            ),
            hasPortalAccount: true,
            isActive: active,
            portalsAccess: mergedPortalsAccess,
            featureAccess: sanitizedFeatureAccess,
            portalMappings: mergedPortalMappings,
            employeeProfileUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
          };
          const contactFields = buildContactEmailFields(mergedProfile);
          mergedProfile.businessCommsEmail = contactFields.businessCommsEmail;
          mergedProfile.contactEmail = contactFields.contactEmail;

          await db.collection('users').doc(targetUid).set(mergedProfile, { merge: true });
          await db.collection('users').doc(uid).delete();
          await auth.updateUser(targetUid, {
            password,
            displayName: existing.fullName || undefined,
            disabled: !active,
          });
        } else {
          await auth.updateUser(targetUid, {
            password,
            displayName: existing.fullName || undefined,
            disabled: !active,
          });
        }
      } catch (authErr) {
        if (authErr?.code !== 'auth/user-not-found') {
          throw authErr;
        }

        const userRecord = await auth.createUser({
          email,
          password,
          displayName: existing.fullName || '',
          disabled: !active,
        });

        targetUid = userRecord.uid;
        createdAuth = true;

        const mergedPortalsAccess = mergePortalsAccessFillGaps(
          sanitizedPortalsAccess,
          existing.portalsAccess || {},
        );
        const mergedPortalMappings = mergePortalMappingsFillGaps(
          sanitizedPortalMappings,
          existing.portalMappings || {},
        );

        const migratedProfile = {
          email,
          fullName: existing.fullName || '',
          isActive: active,
          hasPortalAccount: true,
          portalsAccess: mergedPortalsAccess,
          featureAccess: sanitizedFeatureAccess,
          portalMappings: mergedPortalMappings,
          employeeProfile: existing.employeeProfile || {},
          employeeProfileUpdatedAt: existing.employeeProfileUpdatedAt || null,
          hrDataImportedAt: existing.hrDataImportedAt || null,
        };
        const contactFields = buildContactEmailFields({
          ...existing,
          ...migratedProfile,
        });
        migratedProfile.businessCommsEmail = contactFields.businessCommsEmail;
        migratedProfile.contactEmail = contactFields.contactEmail;

        await db.collection('users').doc(targetUid).set(migratedProfile);
        if (targetUid !== uid) {
          await db.collection('users').doc(uid).delete();
        }
      }

      if (!createdAuth && targetUid === uid) {
        const mergedPortalsAccess = mergePortalsAccessFillGaps(
          sanitizedPortalsAccess,
          existing.portalsAccess || {},
        );
        const mergedPortalMappings = mergePortalMappingsFillGaps(
          sanitizedPortalMappings,
          existing.portalMappings || {},
        );

        await db.collection('users').doc(targetUid).set(
          {
            hasPortalAccount: true,
            isActive: active,
            portalsAccess: mergedPortalsAccess,
            featureAccess: sanitizedFeatureAccess,
            portalMappings: mergedPortalMappings,
          },
          { merge: true },
        );
      }

      const updatedProfile = await getUserProfile(targetUid);
      const provisionProfile = {
        ...updatedProfile,
        previousUid: previousUid !== targetUid ? previousUid : '',
      };
      await provisionPortalUsers(
        targetUid,
        updatedProfile.portalsAccess || sanitizedPortalsAccess,
        provisionProfile,
        updatedProfile.portalMappings || sanitizedPortalMappings,
      );

      res.status(200).json({
        uid: targetUid,
        previousUid: uid !== targetUid ? uid : undefined,
        message: 'Portal login created successfully.',
      });
    } catch (error) {
      const code = error?.code || error?.errorInfo?.code || '';
      if (code === 'auth/email-already-exists') {
        res.status(409).json({ error: 'A portal account with this work email already exists.' });
        return;
      }
      if (code === 'auth/invalid-password') {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      console.error('adminEnablePortalLogin failed', error);
      res.status(500).json({ error: 'Failed to create portal login.' });
    }
  }),
);

// POST { uid, email?, fullName?, isActive?, portalsAccess?, portalMappings? } → updates Firebase Auth + Firestore profile
exports.adminUpdateUser = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);

    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const {
      uid,
      email,
      fullName,
      isActive,
      portalsAccess = {},
      featureAccess,
      portalMappings = {},
      businessCommsEmail,
    } = req.body || {};

    if (!uid) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }

    const existingProfile = await getUserProfile(uid);
    if (!existingProfile) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const authUpdate = {};
    if (typeof email === 'string' && email.trim()) authUpdate.email = email.trim();
    if (typeof fullName === 'string' && fullName.trim()) authUpdate.displayName = fullName.trim();
    if (typeof isActive === 'boolean') authUpdate.disabled = !isActive;

    if (Object.keys(authUpdate).length > 0) {
      await auth.updateUser(uid, authUpdate);
    }

    const sanitizedPortalsAccess = sanitizePortalsAccess(portalsAccess);

    const sanitizedPortalMappings = sanitizePortalMappings(portalMappings);

    const firestoreUpdate = {
      uid,
      portalsAccess: sanitizedPortalsAccess,
      portalMappings: sanitizedPortalMappings,
    };
    if (featureAccess !== undefined) {
      firestoreUpdate.featureAccess = sanitizeFeatureAccess(featureAccess);
    }
    if (typeof email === 'string' && email.trim()) firestoreUpdate.email = email.trim();
    if (typeof fullName === 'string' && fullName.trim()) firestoreUpdate.fullName = fullName.trim();
    if (typeof isActive === 'boolean') firestoreUpdate.isActive = isActive;
    if (businessCommsEmail !== undefined) {
      firestoreUpdate.businessCommsEmail = normalizeBusinessCommsEmail(businessCommsEmail);
    }

    const contactFields = applyBusinessContactEmailFields(existingProfile, firestoreUpdate);
    if (
      contactFields.businessCommsEmail === 'personal'
      && !contactFields.personalEmail
    ) {
      res.status(400).json({
        error: 'Add a personal email before selecting personal email for business communications.',
      });
      return;
    }
    firestoreUpdate.businessCommsEmail = contactFields.businessCommsEmail;
    firestoreUpdate.contactEmail = contactFields.contactEmail;

    await db.collection('users').doc(uid).set(firestoreUpdate, { merge: true });

    const updatedProfile = await getUserProfile(uid);
    await provisionPortalUsers(uid, sanitizedPortalsAccess, updatedProfile, sanitizedPortalMappings);

    res.status(200).json({ uid, message: 'User updated successfully.' });
  }),
);

/**
 * Provisions downstream portal users after portalsAccess changes.
 * @param {string} uid User id
 * @param {object} portalsAccess Sanitized portal roles
 * @param {object} profile Existing user profile
 * @param {object} portalMappings Sanitized portal mappings
 * @return {Promise<void>}
 */
async function provisionPortalUsers(uid, portalsAccess, profile, portalMappings) {
  const active = profile?.isActive !== false;
  if (!active) {
    await revokePortalLogin(uid);
  }

  const mentoringRole = portalsAccess.mentoring_app;
  if (mentoringRole) {
    await provisionMentorUser({
      uid,
      email: profile?.email || '',
      fullName: profile?.fullName || '',
      role: mentoringRole,
      isActive: profile?.isActive !== false,
    });
  }

  const assessmentRole = portalsAccess.assessment_app;
  if (assessmentRole) {
    await provisionAssessmentUser({
      uid,
      email: profile?.email || '',
      fullName: profile?.fullName || '',
      role: assessmentRole,
      profileId: portalMappings.assessment_app?.profileId || '',
      contactEmail: resolveBusinessContactEmail(profile),
      isActive: active,
    });
  }

  const cpcRole = portalsAccess.cpc_app;
  if (cpcRole) {
    await provisionCpcUser({
      uid,
      email: profile?.email || '',
      fullName: profile?.fullName || '',
      role: cpcRole,
      portalMappings,
      previousUid: profile?.previousUid || '',
      isActive: active,
    });
  }

  const complianceRole = portalsAccess.compliance_app;
  if (complianceRole) {
    await provisionComplianceUser({
      uid,
      email: profile?.email || '',
      fullName: profile?.fullName || '',
      role: complianceRole,
      profileId: portalMappings?.compliance_app?.profileId || '',
      isActive: active,
    });
  }

  const trainingRole = portalsAccess.training_app;
  if (trainingRole && active) {
    const employeeProfile = profile?.employeeProfile || {};
    await provisionTrainingUser({
      uid,
      email: profile?.email || '',
      fullName: profile?.fullName || '',
      role: trainingRole,
      isActive: true,
      drivingStaff: employeeProfile.drivingStaff === true || employeeProfile.isDriver === true,
      isDriver: employeeProfile.isDriver === true,
      jobRole: employeeProfile.jobRole || '',
      department: employeeProfile.department || '',
    });
  } else {
    await deprovisionTrainingUser({
      uid,
      email: profile?.email || '',
      fullName: profile?.fullName || '',
    });
  }

  // Every employee gets a holidays profile record, even without portal access yet.
  await provisionHolidaysUser({
    uid,
    email: profile?.email || '',
    fullName: profile?.fullName || '',
    role: portalsAccess.holidays_app || '',
    profile,
  });
}

// POST { updates: [{ uid, portalsAccess }] } → bulk portal role updates (admin only)
exports.adminBulkUpdatePortals = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
    if (updates.length === 0) {
      res.status(400).json({ error: 'updates array is required.' });
      return;
    }
    if (updates.length > 200) {
      res.status(400).json({ error: 'Too many updates in one request (max 200).' });
      return;
    }

    let updatedCount = 0;
    const errors = [];

    for (const item of updates) {
      const uid = typeof item?.uid === 'string' ? item.uid.trim() : '';
      if (!uid) {
        errors.push({ uid: '', error: 'uid is required.' });
        continue;
      }

      try {
        const existing = await getUserProfile(uid);
        if (!existing) {
          errors.push({ uid, error: 'User not found.' });
          continue;
        }

        const sanitizedPortalsAccess = sanitizePortalsAccess(item.portalsAccess || {});
        const sanitizedFeatureAccess = Object.prototype.hasOwnProperty.call(item, 'featureAccess')
          ? sanitizeFeatureAccess(item.featureAccess)
          : null;
        let portalMappings = sanitizePortalMappings(existing.portalMappings || {});

        if (item.portalMappings && typeof item.portalMappings === 'object') {
          const incomingMappings = item.portalMappings;
          portalMappings = mergePortalMappingsFillGaps(
            sanitizePortalMappings(incomingMappings),
            portalMappings,
          );

          // Allow bulk matrix to clear Weekend Availability initials explicitly.
          if (Object.prototype.hasOwnProperty.call(incomingMappings, 'compliance_app')) {
            const profileId = incomingMappings.compliance_app?.profileId;
            if (typeof profileId !== 'string' || !profileId.trim()) {
              const { compliance_app: _removed, ...restMappings } = portalMappings;
              portalMappings = restMappings;
            }
          }
        }

        if (sanitizedPortalsAccess.cpc_app === 'driver') {
          portalMappings = mergePortalMappingsFillGaps(
            { cpc_app: { qualifiesAsDriver: true } },
            portalMappings,
          );
        }

        const bulkUpdate = {
          portalsAccess: sanitizedPortalsAccess,
          portalMappings,
        };
        if (sanitizedFeatureAccess) {
          bulkUpdate.featureAccess = sanitizedFeatureAccess;
        }

        await db.collection('users').doc(uid).set(
          bulkUpdate,
          { merge: true },
        );

        const updatedProfile = await getUserProfile(uid);
        await provisionPortalUsers(uid, sanitizedPortalsAccess, updatedProfile, portalMappings);
        updatedCount += 1;
      } catch (err) {
        console.error('adminBulkUpdatePortals row failed', uid, err);
        errors.push({ uid, error: 'Update failed.' });
      }
    }

    res.status(200).json({
      updatedCount,
      errors,
      message: `Updated ${updatedCount} user(s).`,
    });
  }),
);

// GET /api/getBusinessContactEmail?uid=...&email=...&portal=assessment_app
// Returns the live business contact email from the employee database.
// Auth: portal admin/manager session, HR/manager access, master admin, or portal provision secret.
exports.getBusinessContactEmail = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const portal = typeof req.query.portal === 'string' ? req.query.portal.trim() : '';
    const uid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    const email = typeof req.query.email === 'string' ? req.query.email.trim() : '';

    if (!uid && !email) {
      res.status(400).json({ error: 'uid or email query parameter is required.' });
      return;
    }

    const hasProvisionSecret = isAuthorizedPortalProvisionRequest(req);
    let caller = null;

    if (!hasProvisionSecret) {
      const verified = await verifyAnySessionCookie(req.headers.cookie);
      if (!verified) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      caller = await getUserProfile(verified.decodedClaims.uid);
      if (!canLookupBusinessContactEmail(caller, portal)) {
        res.status(403).json({ error: 'You do not have permission to look up business contact emails.' });
        return;
      }

      if (verified.sessionCookie) {
        setSharedSessionCookie(res, verified.sessionCookie);
      }
    }

    try {
      const profile = await resolveUserProfileForContactLookup({ uid, email });
      if (!profile) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const contactFields = buildContactEmailFields(profile);
      const employeeProfile = mergeEmployeeProfiles(profile.employeeProfile || {});

      res.status(200).json({
        uid: profile.uid,
        email: profile.email || '',
        personalEmail: employeeProfile.personalEmail || '',
        businessCommsEmail: contactFields.businessCommsEmail,
        contactEmail: contactFields.contactEmail,
      });
    } catch (error) {
      console.error('getBusinessContactEmail failed', error);
      res.status(500).json({ error: 'Failed to resolve business contact email.' });
    }
  }),
);

// GET /api/verifyPortalSession?portal=mentoring_app
// Returns the user profile if the session cookie is valid and the user has access to the requested portal.
// Used by sub-apps (e.g. mentor portal) to validate the shared SSO cookie without requiring master_admin role.
exports.verifyPortalSession = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const portal = req.query.portal;
    if (!portal || typeof portal !== 'string') {
      res.status(400).json({ error: 'portal query parameter is required.' });
      return;
    }

    const verified = await verifyAnySessionCookie(req.headers.cookie);
    if (!verified) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }

    try {
      const profile = await getUserProfile(verified.decodedClaims.uid);

      if (!profile || !profile.isActive) {
        res.status(401).json({ error: 'Not authenticated.' });
        return;
      }

      const role = getEffectivePortalRole(profile, portal);
      if (!role) {
        res.status(403).json({ error: `Access to ${portal} is not granted.` });
        return;
      }

      setSharedSessionCookie(res, verified.sessionCookie);
      setSharedThemeCookie(res, profile.themePreference);
      res.status(200).json({ user: buildEffectiveProfile(profile), role });
    } catch {
      res.status(401).json({ error: 'Not authenticated.' });
    }
  }),
);

/**
 * Lists active users who have CPC portal access.
 * Always uses the Firestore document id as uid (never a stale uid field on the doc).
 * @return {Promise<object[]>}
 */
async function listActiveCpcPortalUsers() {
  const snapshot = await db.collection('users').get();
  return snapshot.docs
    .map((doc) => {
      const data = doc.data() || {};
      return { ...data, uid: doc.id };
    })
    .filter((user) => user.isActive !== false && getEffectivePortalRole(user, 'cpc_app'))
    .map((user) => {
      const role = getEffectivePortalRole(user, 'cpc_app');
      return {
        uid: user.uid,
        email: user.email || '',
        fullName: user.fullName || '',
        role,
        qualifiesAsDriver: getCpcQualifiesAsDriver(user),
        portalMappings: user.portalMappings || {},
      };
    })
    .sort((a, b) => (a.fullName || a.email).localeCompare(b.fullName || b.email));
}

// GET — service-to-service employee list for Holidays portal profile sync.
exports.getUsersForHolidaysSync = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const secret = process.env.HOLIDAYS_PROVISION_SECRET;
    if (!secret || req.headers['x-provision-secret'] !== secret) {
      res.status(401).json({ error: 'Invalid or missing provision secret.' });
      return;
    }

    try {
      const snap = await db.collection('users').get();
      const users = snap.docs
        .map((doc) => {
          const data = doc.data() || {};
          const employeeProfile = data.employeeProfile || {};
          return {
            uid: doc.id,
            email: data.email || '',
            fullName: data.fullName || '',
            isActive: data.isActive !== false,
            portalsAccess: data.portalsAccess || {},
            employeeProfile: {
              department: employeeProfile.department || '',
              jobRole: employeeProfile.jobRole || '',
              managerUid: employeeProfile.managerUid || '',
              managerName: employeeProfile.managerName || '',
              managerEmail: employeeProfile.managerEmail || '',
              isDriver: employeeProfile.isDriver === true,
              canDrive: employeeProfile.canDrive === true,
              drivingStaff: employeeProfile.drivingStaff === true || employeeProfile.isDriver === true,
              ferdiaEmployeeId: employeeProfile.ferdiaEmployeeId || '',
              ferdiaEmployeeName: employeeProfile.ferdiaEmployeeName || '',
              startDate: employeeProfile.startDate || employeeProfile.hireDate || '',
              contractType: employeeProfile.contractType || '',
              hoursPerWeek: Number(employeeProfile.hoursPerWeek || 0),
              annualContractedHours: Number(employeeProfile.annualContractedHours || 0),
              bonusHoursMode: employeeProfile.bonusHoursMode || '',
              proRataBase: employeeProfile.proRataBase || '',
              fte: Number(employeeProfile.fte || 0),
              termTimeWeeks: Number(employeeProfile.termTimeWeeks || 0),
              termTimeDaysPerWeek:
                employeeProfile.termTimeDaysPerWeek !== undefined && employeeProfile.termTimeDaysPerWeek !== null && employeeProfile.termTimeDaysPerWeek !== ''
                  ? Number(employeeProfile.termTimeDaysPerWeek)
                  : null,
              termTimeReservedDays:
                employeeProfile.termTimeReservedDays !== undefined && employeeProfile.termTimeReservedDays !== null && employeeProfile.termTimeReservedDays !== ''
                  ? Number(employeeProfile.termTimeReservedDays)
                  : null,
              holidaySchemeId: employeeProfile.holidaySchemeId || '',
              carryOverDays: Number(employeeProfile.carryOverDays || 0),
              bankInLieuBalance: Number(employeeProfile.bankInLieuBalance || 0),
            },
          };
        })
        .filter((user) => user.isActive !== false && (user.fullName || user.email))
        .sort((a, b) =>
          String(a.fullName || a.email).localeCompare(String(b.fullName || b.email), 'en', {
            sensitivity: 'base',
          }),
        );

      res.status(200).json({ users });
    } catch (err) {
      console.error('getUsersForHolidaysSync failed', err);
      res.status(500).json({ error: 'Failed to list users for holidays sync.' });
    }
  }),
);

// GET — service-to-service employee list for Training Matrix import matching.
exports.getUsersForTrainingSync = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const secret = process.env.TRAINING_PROVISION_SECRET;
    if (!secret || req.headers['x-provision-secret'] !== secret) {
      res.status(401).json({ error: 'Invalid or missing provision secret.' });
      return;
    }

    try {
      const snap = await db.collection('users').get();
      const users = snap.docs
        .map((doc) => {
          const data = doc.data() || {};
          const employeeProfile = data.employeeProfile || {};
          const jobRole = employeeProfile.jobRole || '';
          const department = employeeProfile.department || '';
          const lineManagerId = employeeProfile.lineManagerId || employeeProfile.managerUid || '';
          const lineManagerName = employeeProfile.lineManagerName
            || employeeProfile.managerName
            || employeeProfile.manager
            || '';
          const isDriver = employeeProfile.isDriver === true;
          const drivingStaff = employeeProfile.drivingStaff === true || isDriver;
          return {
            uid: doc.id,
            email: data.email || '',
            fullName: data.fullName || '',
            isActive: data.isActive !== false,
            trainingRole: getEffectivePortalRole({ ...data, uid: doc.id }, 'training_app') || '',
            jobRole,
            department,
            lineManagerId,
            lineManagerName,
            isDriver,
            drivingStaff,
            portalsAccess: data.portalsAccess || {},
            employeeProfile: {
              jobRole,
              department,
              lineManagerId,
              lineManagerName,
              managerUid: employeeProfile.managerUid || lineManagerId || '',
              managerName: employeeProfile.managerName || lineManagerName || '',
              isDriver,
              drivingStaff,
            },
          };
        })
        .filter((user) => user.isActive && user.fullName)
        .sort((a, b) => a.fullName.localeCompare(b.fullName));

      res.status(200).json({ users });
    } catch (err) {
      console.error('getUsersForTrainingSync failed', err);
      res.status(500).json({ error: 'Failed to list users for training sync.' });
    }
  }),
);

// GET — service-to-service CPC driver sync (CPC portal Cloud Function).
exports.getCpcPortalUsersForSync = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const secret = process.env.CPC_PROVISION_SECRET;
    if (!secret || req.headers['x-provision-secret'] !== secret) {
      res.status(401).json({ error: 'Invalid or missing provision secret.' });
      return;
    }

    try {
      const users = await listActiveCpcPortalUsers();
      res.status(200).json({ users });
    } catch (err) {
      console.error('getCpcPortalUsersForSync failed', err);
      res.status(500).json({ error: 'Failed to fetch CPC portal users.' });
    }
  }),
);

// GET /api/getPortalUsers?portal=routes_app
// Returns active users who have access to the requested portal.
// Caller must have manager or admin access for that same portal.
exports.getPortalUsers = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const portal = req.query.portal;
    if (!portal || typeof portal !== 'string') {
      res.status(400).json({ error: 'portal query parameter is required.' });
      return;
    }

    const verified = await verifyAnySessionCookie(req.headers.cookie);
    if (!verified) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }

    try {
      const caller = await getUserProfile(verified.decodedClaims.uid);

      if (!caller || caller.isActive === false) {
        res.status(401).json({ error: 'Not authenticated.' });
        return;
      }

      const callerRole = getEffectivePortalRole(caller, portal);
      const allowedCallerRoles = portal === 'cpc_app'
        ? ['trainer', 'admin']
        : portal === 'mentoring_app'
          ? ['mentor', 'admin']
          : ['manager', 'admin'];
      if (!callerRole || !allowedCallerRoles.includes(callerRole)) {
        res.status(403).json({ error: 'Insufficient portal access.' });
        return;
      }

      if (portal === 'mentoring_app' && req.query.includeInactive === '1') {
        const snapshot = await db.collection('users').get();
        const users = snapshot.docs
          .map((doc) => {
            const data = doc.data() || {};
            return {
              uid: doc.id,
              email: data.email || '',
              personalEmail: data.employeeProfile?.personalEmail || '',
              fullName: data.fullName || '',
              isActive: data.isActive !== false,
            };
          })
          .filter((user) => user.isActive === false)
          .sort((a, b) => (a.fullName || a.email).localeCompare(b.fullName || b.email));
        res.status(200).json({ users });
        return;
      }

      if (portal === 'cpc_app') {
        const users = await listActiveCpcPortalUsers();
        res.status(200).json({ users });
        return;
      }

      const snapshot = await db.collection('users').get();
      const users = snapshot.docs
        .map((doc) => {
          const data = doc.data() || {};
          return { ...data, uid: doc.id };
        })
        .filter((user) => user.isActive !== false && getEffectivePortalRole(user, portal))
        .map((user) => {
          const role = getEffectivePortalRole(user, portal);
          const row = {
            uid: user.uid,
            email: user.email || '',
            fullName: user.fullName || '',
            role,
          };
          return row;
        })
        .sort((a, b) => (a.fullName || a.email).localeCompare(b.fullName || b.email));

      res.status(200).json({ users });
    } catch (err) {
      console.error('getPortalUsers failed', err);
      res.status(500).json({ error: 'Failed to fetch portal users.' });
    }
  }),
);

// GET → returns array of all users from Firestore collection
exports.getUsers = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);

    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const snapshot = await db.collection('users').get();
      const users = snapshot.docs.map((doc) => ({
        uid: doc.id,
        ...doc.data(),
      }));

      res.status(200).json({ users });
    } catch (err) {
      console.error('getUsers failed', err);
      res.status(500).json({ error: 'Failed to fetch users.' });
    }
  }),
);

// GET /api/getUser/:uid → returns a single user by UID
// Note: This is called as /api/getUser/USER_UID due to the rewrite routing.
// We parse the path to extract the UID.
exports.getUser = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);

    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    // Extract UID from path: /api/getUser/UID_VALUE
    const uid = req.path.split('/').pop();

    if (!uid || uid.length === 0) {
      res.status(400).json({ error: 'UID is required.' });
      return;
    }

    try {
      const userProfile = await getUserProfile(uid);

      if (!userProfile) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      res.status(200).json({ user: { uid, ...userProfile } });
    } catch (err) {
      console.error('getUser failed', err);
      res.status(500).json({ error: 'Failed to fetch user.' });
    }
  }),
);

// GET -> proxies assessment profiles via server-side fetch so UM UI can use same-origin API
exports.getMentorProfiles = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const mentorUrl = process.env.MENTOR_PORTAL_URL;
    const secret = process.env.MENTOR_PROVISION_SECRET;

    if (!mentorUrl || !secret) {
      res.status(500).json({ error: 'Mentor integration is not configured.' });
      return;
    }

    try {
      const upstream = await fetch(`${mentorUrl}/api/mentor-profiles`, {
        method: 'GET',
        headers: {
          'x-provision-secret': secret,
        },
      });

      const payload = await upstream.json().catch(() => ({}));

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error:
            payload?.error?.message ||
            payload?.error ||
            'Failed to load mentor profiles from mentor portal.',
        });
        return;
      }

      res.status(200).json({ profiles: Array.isArray(payload?.profiles) ? payload.profiles : [] });
    } catch (error) {
      console.error('getMentorProfiles failed', error);
      res.status(502).json({ error: 'Mentor portal is unreachable right now.' });
    }
  }),
);

// GET -> proxies assessment profiles via server-side fetch so UM UI can use same-origin API
exports.getAssessmentProfiles = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const assessmentUrl = process.env.ASSESSMENT_PORTAL_URL;
    const secret = process.env.ASSESSMENT_PROVISION_SECRET;

    if (!assessmentUrl || !secret) {
      res.status(500).json({ error: 'Assessment integration is not configured.' });
      return;
    }

    try {
      const upstream = await fetch(`${assessmentUrl}/api/assessment-profiles`, {
        method: 'GET',
        headers: {
          'x-provision-secret': secret,
        },
      });

      const payload = await upstream.json().catch(() => ({}));

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error:
            payload?.error?.message ||
            payload?.error ||
            'Failed to load assessment profiles from assessment portal.',
        });
        return;
      }

      res.status(200).json({ profiles: Array.isArray(payload?.profiles) ? payload.profiles : [] });
    } catch (error) {
      console.error('getAssessmentProfiles failed', error);
      res.status(502).json({ error: 'Assessment portal is unreachable right now.' });
    }
  }),
);

exports.getTyreProfiles = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    const startedAt = Date.now();

    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const verified = await verifyAnySessionCookie(req.headers.cookie);
    if (!verified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const tyreUrl = process.env.TYRE_PORTAL_URL;
    const secret = process.env.TYRE_PROVISION_SECRET;

    if (!tyreUrl || !secret) {
      res.status(500).json({ error: 'Tyre integration is not configured.' });
      return;
    }

    console.log('getTyreProfiles start', {
      hasCookie: Boolean(req.headers.cookie),
      tyreUrl,
    });

    let timeoutId;
    try {
      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(`${tyreUrl}/api/tyre-profiles`, {
        method: 'GET',
        headers: {
          'x-provision-secret': secret,
        },
        signal: controller.signal,
      });

      console.log('getTyreProfiles upstream response', {
        status: upstream.status,
        elapsedMs: Date.now() - startedAt,
      });

      const payload = await upstream.json().catch(() => ({}));

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error:
            payload?.error?.message ||
            payload?.error ||
            'Failed to load tyre profiles from tyre portal.',
        });
        return;
      }

      const profiles = Array.isArray(payload?.profiles) ? payload.profiles : [];
      console.log('getTyreProfiles success', {
        count: profiles.length,
        elapsedMs: Date.now() - startedAt,
      });
      res.status(200).json({ profiles });
    } catch (error) {
      console.error('getTyreProfiles failed', error);
      res.status(502).json({ error: 'Tyre portal is unreachable right now.' });
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }),
);

const { listFleetVehicles } = require('./vehiclesPortalClient');

exports.getFleetVehicles = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const verified = await verifyAnySessionCookie(req.headers.cookie);
    if (!verified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const vehicles = await listFleetVehicles();
      res.status(200).json({ vehicles, source: 'vehicles_portal' });
    } catch (error) {
      console.error('getFleetVehicles failed', error);
      const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 502;
      res.status(status).json({
        error: error.message || 'Vehicles portal is unreachable right now.',
      });
    }
  }),
);

// Map portal keys to their app metadata.
const PORTAL_APP_MAP = {
  mentoring_app: {
    label: 'Onboarding Portal',
    shortCode: 'OB',
    href: 'https://mentor.countrylion.co.uk',
  },
  assessment_app: {
    label: 'Assessment Portal',
    shortCode: 'AS',
    href: 'https://assessments.countrylion.co.uk',
  },
  routes_app: {
    label: 'Routes Portal',
    shortCode: 'RT',
    href: 'https://routes.countrylion.co.uk',
  },
  hr_app: {
    label: 'Headcount',
    shortCode: 'HC',
    href: 'https://headcount.countrylion.co.uk',
  },
  cpc_app: {
    label: 'CPC Portal',
    shortCode: 'CP',
    href: 'https://cpc.countrylion.co.uk',
  },
  tyre_app: {
    label: 'Tyre Tracker',
    shortCode: 'TT',
    href: 'https://tyres.countrylion.co.uk',
  },
  contracts_app: {
    label: 'Contracts Portal',
    shortCode: 'CT',
    href: 'https://contracts.countrylion.co.uk',
  },
  cleaning_app: {
    label: 'Vehicle Cleaning',
    shortCode: 'VC',
    href: 'https://cleaning.countrylion.co.uk',
  },
  compliance_app: {
    label: 'Weekend Availability',
    shortCode: 'WA',
    href: 'https://compliance.countrylion.co.uk',
  },
  attendance_app: {
    label: 'Attendance',
    shortCode: 'AT',
    href: 'https://attendance.countrylion.co.uk',
  },
  training_app: {
    label: 'Training',
    shortCode: 'TR',
    href: 'https://training.countrylion.co.uk',
  },
  holidays_app: {
    label: 'Holidays',
    shortCode: 'HD',
    href: 'https://holidays.countrylion.co.uk',
  },
  events_app: {
    label: 'Events Transport',
    shortCode: 'EV',
    href: 'https://events.countrylion.co.uk',
  },
  vehicles_app: {
    label: 'Vehicles',
    shortCode: 'VH',
    href: 'https://vehicles.countrylion.co.uk',
  },
  master_admin: {
    label: 'Admin Portal',
    shortCode: 'AD',
    href: 'https://employee.countrylion.co.uk/dashboard',
  },
};

// GET → returns the list of apps the current session user has access to.
// Used by sub-apps to render the shared top navigation menu.
exports.getMenuItems = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const verified = await verifyAnySessionCookie(req.headers.cookie);
    if (!verified) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }

    try {
      const profile = await getUserProfile(verified.decodedClaims.uid);

      if (!profile || !profile.isActive) {
        res.status(401).json({ error: 'Not authenticated.' });
        return;
      }

      const effectiveProfile = buildEffectiveProfile(profile);

      const isAttendanceAdmin =
        effectiveProfile.portalsAccess?.master_admin === MASTER_ADMIN_ROLE ||
        effectiveProfile.portalsAccess?.attendance_app === 'admin';

      const items = Object.entries(effectiveProfile.portalsAccess || {})
        .filter(([key, role]) => {
          if (typeof role !== 'string' || role.trim().length === 0) return false;
          if (key === 'attendance_app' && !isAttendanceAdmin) return false;
          return true;
        })
        .map(([key]) => PORTAL_APP_MAP[key])
        .filter(Boolean);

      res.status(200).json({ items });
    } catch {
      res.status(401).json({ error: 'Not authenticated.' });
    }
  }),
);

// POST { newPassword } → updates password for the currently authenticated session user
exports.changeMyPassword = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const newPassword = req.body?.newPassword;

    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({ error: 'newPassword must be at least 6 characters.' });
      return;
    }

    const verified = await verifyAnySessionCookie(req.headers.cookie);
    if (!verified) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }

    try {
      const profile = await getUserProfile(verified.decodedClaims.uid);

      if (!profile || !profile.isActive) {
        res.status(401).json({ error: 'Not authenticated.' });
        return;
      }

      await auth.updateUser(verified.decodedClaims.uid, { password: newPassword });
      res.status(200).json({ status: 'ok' });
    } catch (error) {
      const code = error?.code || error?.errorInfo?.code || '';
      if (code === 'auth/invalid-password') {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      console.error('changeMyPassword failed', error);
      res.status(500).json({ error: 'Failed to update password.' });
    }
  }),
);

function generateTemporaryPassword(length = 12) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  let password = '';
  for (let i = 0; i < length; i += 1) {
    password += alphabet[bytes[i] % alphabet.length];
  }
  return password;
}

// POST — master admin resets an employee's portal password.
exports.adminResetPassword = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const uid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    const requestedPassword =
      typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!uid) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }

    const temporaryPassword = requestedPassword || generateTemporaryPassword();
    if (temporaryPassword.length < 6) {
      res.status(400).json({ error: 'password must be at least 6 characters.' });
      return;
    }

    try {
      const existing = await getUserProfile(uid);
      if (!existing) {
        res.status(404).json({ error: 'Employee record not found.' });
        return;
      }

      if (existing.hasPortalAccount === false) {
        res.status(400).json({
          error: 'This employee does not have a portal login yet. Enable portal login first.',
        });
        return;
      }

      await auth.getUser(uid);
      await auth.updateUser(uid, { password: temporaryPassword });
      await db.collection('users').doc(uid).set(
        {
          passwordResetAt: admin.firestore.FieldValue.serverTimestamp(),
          passwordResetByUid: caller.uid,
          passwordResetByName: caller.fullName || caller.email || '',
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      res.status(200).json({
        status: 'ok',
        uid,
        email: existing.email || '',
        temporaryPassword,
        message: 'Password reset successfully. Share the temporary password securely with the employee.',
      });
    } catch (error) {
      const code = error?.code || error?.errorInfo?.code || '';
      if (code === 'auth/user-not-found') {
        res.status(404).json({
          error: 'No Firebase login exists for this employee. Enable portal login first.',
        });
        return;
      }
      if (code === 'auth/invalid-password') {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }
      console.error('adminResetPassword failed', error);
      res.status(500).json({ error: 'Failed to reset password.' });
    }
  }),
);

async function getVerifiedSessionUser(req) {
  const verified = await verifyAnySessionCookie(req.headers.cookie);
  if (!verified) return null;

  try {
    const profile = await getUserProfile(verified.decodedClaims.uid);
    if (!profile || !profile.isActive) return null;
    return { profile: buildEffectiveProfile(profile), verified };
  } catch {
    return null;
  }
}

// GET → employee directory summaries for HR managers/admins and master admins.
exports.getEmployeeProfiles = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const hasFullAccess = canViewAllEmployeeProfiles(session.profile, getEffectivePortalRole)
      || canManageCases(session.profile, getEffectivePortalRole);
    const hasBasicAccess = hasFeatureAccess(session.profile, 'basic_employee_directory')
      || hasFeatureAccess(session.profile, 'prompt_bump_card')
      || ['manager', 'admin', 'ops', 'finance'].includes(getEffectivePortalRole(session.profile, 'attendance_app'));

    if (!hasFullAccess && !hasBasicAccess) {
      res.status(403).json({ error: 'Insufficient access to view employee profiles.' });
      return;
    }

    try {
      const snapshot = await db.collection('users').get();
      if (hasFullAccess) {
        const employees = snapshot.docs
          .map((doc) => buildEmployeeProfileResponse({ ...doc.data(), uid: doc.id }))
          .sort((a, b) => (a.fullName || a.email).localeCompare(b.fullName || b.email));

        if (session.verified?.sessionCookie) {
          setSharedSessionCookie(res, session.verified.sessionCookie);
        }

        res.status(200).json({ employees, accessLevel: 'full' });
        return;
      }

      // Strictly minimal projection for junior staff (active staff: Name, Job Role, Department only).
      const employees = snapshot.docs
        .map((doc) => ({ id: doc.id, data: doc.data() || {} }))
        .filter(({ data }) => data.isActive !== false)
        .map(({ id, data }) => ({
          uid: id,
          fullName: data.fullName || '',
          employeeProfile: {
            jobRole: data.employeeProfile?.jobRole || '',
            department: data.employeeProfile?.department || '',
            drivingStaff:
              data.employeeProfile?.drivingStaff === true ||
              data.employeeProfile?.isDriver === true,
            ferdiaEmployeeId: data.employeeProfile?.ferdiaEmployeeId || '',
            ferdiaEmployeeName: data.employeeProfile?.ferdiaEmployeeName || '',
            lineManagerId: data.employeeProfile?.lineManagerId || '',
            lineManagerName: data.employeeProfile?.lineManagerName || '',
            managerUid: data.employeeProfile?.managerUid || '',
            managerName: data.employeeProfile?.managerName || '',
          },
        }))
        .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''));

      if (session.verified?.sessionCookie) {
        setSharedSessionCookie(res, session.verified.sessionCookie);
      }

      res.status(200).json({ employees, accessLevel: 'basic' });
    } catch (error) {
      console.error('getEmployeeProfiles failed', error);
      res.status(500).json({ error: 'Failed to fetch employee profiles.' });
    }
  }),
);

// GET /api/getEmployeeProfile/:uid → own profile or any profile for HR managers/admins.
exports.getEmployeeProfile = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const targetUid = req.path.split('/').pop();
    if (!targetUid) {
      res.status(400).json({ error: 'UID is required.' });
      return;
    }

    const canViewAll = canViewAllEmployeeProfiles(session.profile, getEffectivePortalRole);
    if (!canViewAll && targetUid !== session.profile.uid) {
      res.status(403).json({ error: 'You can only view your own employee profile.' });
      return;
    }

    try {
      const userProfile = await getUserProfile(targetUid);
      if (!userProfile) {
        res.status(404).json({ error: 'Employee profile not found.' });
        return;
      }

      if (session.verified?.sessionCookie) {
        setSharedSessionCookie(res, session.verified.sessionCookie);
      }

      const dayKey = getLondonDayKey();
      const lineManagerId = userProfile.employeeProfile?.lineManagerId;
      const [kudosToday, kudosHistory, lineManagerActiveCover] = await Promise.all([
        loadKudosForRecipient(db, targetUid, dayKey),
        loadKudosHistoryForRecipient(db, targetUid, { limit: 40 }),
        lineManagerId ? getActiveCoverForManager(db, lineManagerId) : Promise.resolve(null),
      ]);

      res.status(200).json({
        profile: {
          ...buildEmployeeProfileResponse(userProfile),
          lineManagerActiveCover: lineManagerActiveCover || null,
        },
        kudosToday,
        kudosHistory,
        permissions: {
          canEditAll: canEditAllEmployeeFields(session.profile, getEffectivePortalRole),
          canEditSelfService: targetUid === session.profile.uid || canEditAllEmployeeFields(session.profile, getEffectivePortalRole),
          canManagePortalAccess: canManagePortalAccess(session.profile),
          canIssueKudos: canIssueKudos(session.profile, getEffectivePortalRole),
          isOwnProfile: targetUid === session.profile.uid,
        },
      });
    } catch (error) {
      console.error('getEmployeeProfile failed', error);
      res.status(500).json({ error: 'Failed to fetch employee profile.' });
    }
  }),
);

// POST { uid?, employeeProfile?, businessCommsEmail?, fullName?, themePreference?, themeEnforced? }
// → role-aware employee profile updates.
exports.updateEmployeeProfile = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const {
      uid,
      employeeProfile = {},
      businessCommsEmail,
      fullName,
      themePreference,
      themeEnforced,
    } = req.body || {};
    const targetUid = typeof uid === 'string' && uid.trim() ? uid.trim() : session.profile.uid;
    const canEditAll = canEditAllEmployeeFields(session.profile, getEffectivePortalRole);
    const isOwnProfile = targetUid === session.profile.uid;

    if (!isOwnProfile && !canEditAll) {
      res.status(403).json({ error: 'You can only update your own employee profile.' });
      return;
    }

    try {
      const existing = await getUserProfile(targetUid);
      if (!existing) {
        res.status(404).json({ error: 'Employee profile not found.' });
        return;
      }

      const firestoreUpdate = {
        employeeProfileUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };

      if (canEditAll) {
        firestoreUpdate.employeeProfile = mergeEmployeeProfiles(
          existing.employeeProfile,
          employeeProfile,
        );

        if (employeeProfile.lineManagerId !== undefined) {
          const lmid = String(employeeProfile.lineManagerId || '').trim();
          if (lmid) {
            const mgrSnap = await db.collection('users').doc(lmid).get();
            if (mgrSnap.exists) {
              const mgrData = mgrSnap.data() || {};
              firestoreUpdate.employeeProfile.lineManagerId = lmid;
              firestoreUpdate.employeeProfile.managerUid = lmid;
              firestoreUpdate.employeeProfile.lineManagerName = mgrData.fullName || firestoreUpdate.employeeProfile.lineManagerName || '';
              firestoreUpdate.employeeProfile.managerName = firestoreUpdate.employeeProfile.lineManagerName;
              firestoreUpdate.employeeProfile.manager = firestoreUpdate.employeeProfile.lineManagerName;
            }
          } else {
            firestoreUpdate.employeeProfile.lineManagerId = '';
            firestoreUpdate.employeeProfile.managerUid = '';
            firestoreUpdate.employeeProfile.lineManagerName = '';
            firestoreUpdate.employeeProfile.managerName = '';
            firestoreUpdate.employeeProfile.manager = '';
          }
        }
        if (themePreference !== undefined) {
          firestoreUpdate.themePreference = normalizeThemePreference(themePreference);
        }
        if (themeEnforced !== undefined) {
          firestoreUpdate.themeEnforced = themeEnforced === true;
        }
        if (fullName !== undefined) {
          const nextName = String(fullName || '').trim();
          if (!nextName) {
            res.status(400).json({ error: 'Employee name cannot be empty.' });
            return;
          }
          firestoreUpdate.fullName = nextName;
          firestoreUpdate.email = await generateCountryLionEmailForName(nextName, targetUid);
        }
      } else {
        const selfPatch = pickSelfEditablePatch(employeeProfile);
        firestoreUpdate.employeeProfile = mergeEmployeeProfiles(
          existing.employeeProfile,
          selfPatch,
        );
        // Users may save their own theme choice; they cannot change enforcement.
        if (isOwnProfile && themePreference !== undefined) {
          if (existing.themeEnforced === true) {
            res.status(403).json({ error: 'Your portal theme is enforced by HR.' });
            return;
          }
          firestoreUpdate.themePreference = normalizeThemePreference(themePreference);
        }
      }

      const requestedComms =
        businessCommsEmail !== undefined
          ? normalizeBusinessCommsEmail(businessCommsEmail)
          : undefined;
      if (requestedComms !== undefined) {
        firestoreUpdate.businessCommsEmail = requestedComms;
      }

      const mergedProfile = {
        ...existing,
        ...firestoreUpdate,
        employeeProfile: firestoreUpdate.employeeProfile || existing.employeeProfile,
      };

      if (mergedProfile.employeeProfile?.personalEmail) {
        const normalizedPersonalEmail = normalizeContactEmail(mergedProfile.employeeProfile.personalEmail);
        if (normalizedPersonalEmail && !isValidEmail(normalizedPersonalEmail)) {
          res.status(400).json({ error: 'The personal email address is invalid.' });
          return;
        }
      }

      const contactFields = buildContactEmailFields(mergedProfile);
      // Explicit UI choice always wins over inference.
      if (requestedComms !== undefined) {
        contactFields.businessCommsEmail = requestedComms;
        contactFields.contactEmail =
          requestedComms === 'personal' && contactFields.personalEmail
            ? contactFields.personalEmail
            : contactFields.workEmail || normalizeContactEmail(existing.email);
      }
      if (
        contactFields.businessCommsEmail === 'personal'
        && !contactFields.personalEmail
      ) {
        res.status(400).json({
          error: 'Add a personal email before selecting personal email for business communications.',
        });
        return;
      }

      firestoreUpdate.businessCommsEmail = contactFields.businessCommsEmail;
      firestoreUpdate.contactEmail = contactFields.contactEmail;

      if (
        canEditAll
        && (firestoreUpdate.fullName || firestoreUpdate.email)
        && (
          firestoreUpdate.fullName !== existing.fullName
          || firestoreUpdate.email !== normalizeContactEmail(existing.email)
        )
      ) {
        try {
          const authPatch = {};
          if (firestoreUpdate.fullName) authPatch.displayName = firestoreUpdate.fullName;
          if (firestoreUpdate.email) authPatch.email = firestoreUpdate.email;
          await auth.updateUser(targetUid, authPatch);
        } catch (authError) {
          console.error('updateEmployeeProfile auth rename failed', targetUid, authError);
        }
      }

      await db.collection('users').doc(targetUid).set(firestoreUpdate, { merge: true });

      let coinsAwarded = [];
      try {
        // Self-service only — never pay out when an admin fills another user.
        if (isOwnProfile) {
          const afterProfile = firestoreUpdate.employeeProfile
            || existing.employeeProfile
            || {};
          coinsAwarded = await awardProfileCompletionCoins({
            uid: targetUid,
            fullName: firestoreUpdate.fullName || existing.fullName || '',
            afterProfile,
            isOwnProfile: true,
          });
        }
      } catch (coinError) {
        console.warn('updateEmployeeProfile coin award failed', coinError?.message || coinError);
      }

      const updatedProfile = await getUserProfile(targetUid);
      const portalsAccess = sanitizePortalsAccess(updatedProfile.portalsAccess || {});
      const portalMappings = sanitizePortalMappings(updatedProfile.portalMappings || {});
      await provisionPortalUsers(targetUid, portalsAccess, updatedProfile, portalMappings);

      if (session.verified?.sessionCookie) {
        setSharedSessionCookie(res, session.verified.sessionCookie);
      }
      if (isOwnProfile && firestoreUpdate.themePreference !== undefined) {
        setSharedThemeCookie(res, updatedProfile.themePreference);
      }

      res.status(200).json(withCoinAwards({
        profile: buildEmployeeProfileResponse({ uid: targetUid, ...updatedProfile }),
        message: 'Employee profile updated successfully.',
      }, coinsAwarded));
    } catch (error) {
      console.error('updateEmployeeProfile failed', error);
      res.status(500).json({ error: 'Failed to update employee profile.' });
    }
  }),
);

// GET /api/getMyManagedStaff
// Returns direct staff, staff covered for other managers, outgoing covers, and colleagues.
exports.getMyManagedStaff = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const requestedManagerUid = typeof req.query.managerUid === 'string' && req.query.managerUid.trim()
        ? req.query.managerUid.trim()
        : null;

      // Only admins may query managed staff on behalf of someone else
      if (requestedManagerUid && requestedManagerUid !== session.profile.uid && !canManagePortalAccess(session.profile)) {
        res.status(403).json({ error: 'You can only view your own managed staff.' });
        return;
      }

      const targetManagerProfile = requestedManagerUid && requestedManagerUid !== session.profile.uid
        ? (await getUserProfile(requestedManagerUid)) || session.profile
        : session.profile;

      const data = await getMyManagedStaffData(db, targetManagerProfile, targetManagerProfile.uid);

      if (session.verified?.sessionCookie) {
        setSharedSessionCookie(res, session.verified.sessionCookie);
      }

      res.status(200).json(data);
    } catch (error) {
      console.error('getMyManagedStaff failed', error);
      res.status(500).json({ error: 'Failed to load managed staff.' });
    }
  }),
);

// POST /api/setManagerCover
// Reassigns staff temporarily to a cover manager for a fixed period.
exports.setManagerCover = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const {
      managerUid: rawManagerUid,
      coverManagerUid,
      startDate,
      endDate,
      reason,
      notes,
    } = req.body || {};

    const managerUid = typeof rawManagerUid === 'string' && rawManagerUid.trim()
      ? rawManagerUid.trim()
      : session.profile.uid;

    if (managerUid !== session.profile.uid && !canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Only admins can set temporary cover for another manager.' });
      return;
    }

    if (!coverManagerUid || typeof coverManagerUid !== 'string') {
      res.status(400).json({ error: 'Cover manager is required.' });
      return;
    }

    try {
      const [managerDoc, coverMgrDoc] = await Promise.all([
        db.collection('users').doc(managerUid).get(),
        db.collection('users').doc(coverManagerUid.trim()).get(),
      ]);

      if (!managerDoc.exists) {
        res.status(404).json({ error: 'Manager not found.' });
        return;
      }
      if (!coverMgrDoc.exists) {
        res.status(404).json({ error: 'Selected cover manager not found.' });
        return;
      }

      const managerData = managerDoc.data() || {};
      const coverMgrData = coverMgrDoc.data() || {};

      const cover = await setManagerCoverRecord(db, {
        managerUid,
        managerName: managerData.fullName || session.profile.fullName || '',
        coverManagerUid: coverManagerUid.trim(),
        coverManagerName: coverMgrData.fullName || '',
        startDate,
        endDate,
        reason,
        notes,
        createdByUid: session.profile.uid,
        createdByName: session.profile.fullName || '',
      });

      if (session.verified?.sessionCookie) {
        setSharedSessionCookie(res, session.verified.sessionCookie);
      }

      res.status(200).json({ success: true, cover, message: 'Temporary cover configured successfully.' });
    } catch (error) {
      console.error('setManagerCover failed', error);
      res.status(400).json({ error: error.message || 'Failed to set temporary cover.' });
    }
  }),
);

// POST /api/cancelManagerCover
// Cancels or ends early an active cover arrangement.
exports.cancelManagerCover = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const { coverId } = req.body || {};
    if (!coverId || typeof coverId !== 'string') {
      res.status(400).json({ error: 'coverId is required.' });
      return;
    }

    try {
      const coverDoc = await db.collection('line_manager_covers').doc(coverId.trim()).get();
      if (!coverDoc.exists) {
        res.status(404).json({ error: 'Cover arrangement not found.' });
        return;
      }

      const coverData = coverDoc.data() || {};
      const isManager = coverData.managerUid === session.profile.uid;
      const isCover = coverData.coverManagerUid === session.profile.uid;
      const isAdmin = canManagePortalAccess(session.profile);

      if (!isManager && !isCover && !isAdmin) {
        res.status(403).json({ error: 'You do not have permission to cancel this cover.' });
        return;
      }

      const result = await cancelManagerCoverRecord(db, {
        coverId: coverId.trim(),
        cancelledByUid: session.profile.uid,
      });

      if (session.verified?.sessionCookie) {
        setSharedSessionCookie(res, session.verified.sessionCookie);
      }

      res.status(200).json(result);
    } catch (error) {
      console.error('cancelManagerCover failed', error);
      res.status(500).json({ error: error.message || 'Failed to cancel cover.' });
    }
  }),
);

function isAuthorizedHrImport(req) {
  const importSecret = process.env.HR_IMPORT_SECRET;
  const headerSecret = req.headers['x-hr-import-secret'];
  return Boolean(importSecret && headerSecret && headerSecret === importSecret);
}

/**
 * Imports HR spreadsheet rows into Firestore user profiles.
 * @param {Array<object>} rows Raw spreadsheet rows
 * @return {Promise<object>} Import summary
 */
async function importHrRows(rows) {
  const snapshot = await db.collection('users').get();
  const usersByEmail = new Map();

  snapshot.docs.forEach((doc) => {
    const data = doc.data();
    const email = normalizeContactEmail(data.email);
    if (email) usersByEmail.set(email, { uid: doc.id, ...data });
  });

  let matched = 0;
  let created = 0;
  const skipped = [];

  for (const rawRow of rows) {
    const mapped = mapHrSpreadsheetRow(rawRow);
    if (!mapped.email && !mapped.fullName) continue;

    const existing = mapped.email ? usersByEmail.get(mapped.email) : null;
    const employeeProfile = mergeEmployeeProfiles({}, {
      drivingStaff: mapped.drivingStaff,
      computerUser: mapped.computerUser,
      department: mapped.department,
      managerName: mapped.managerName,
      contractType: mapped.contractType,
      jobRole: mapped.jobRole,
      phoneNumber: mapped.phoneNumber,
      personalEmail: mapped.personalEmail,
      computerAsset: mapped.computerAsset,
      dateOfBirth: mapped.dateOfBirth,
      startDate: mapped.startDate,
      lastAtFaultAccidentDate: mapped.lastAtFaultAccidentDate,
      lastAppraisalDate: mapped.lastAppraisalDate,
    });

    if (existing) {
      const mergedForContact = {
        ...existing,
        email: existing.email || mapped.email,
        employeeProfile: mergeEmployeeProfiles(existing.employeeProfile, employeeProfile),
        businessCommsEmail: mapped.personalEmail ? 'personal' : existing.businessCommsEmail,
      };
      const contactFields = buildContactEmailFields(mergedForContact);

      await db.collection('users').doc(existing.uid).set(
        {
          fullName: mapped.fullName || existing.fullName || '',
          isActive: mapped.isActive,
          businessCommsEmail: contactFields.businessCommsEmail,
          contactEmail: contactFields.contactEmail,
          employeeProfile: mergedForContact.employeeProfile,
          employeeProfileUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
          hrDataImportedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      const lockedProfile = {
        ...existing,
        fullName: mapped.fullName || existing.fullName || '',
        isActive: mapped.isActive,
        employeeProfile: mergedForContact.employeeProfile,
      };
      if (mapped.isActive === false) {
        await provisionPortalUsers(
          existing.uid,
          existing.portalsAccess || {},
          lockedProfile,
          existing.portalMappings || {},
        );
      } else if (existing.isActive === false) {
        try {
          await auth.updateUser(existing.uid, { disabled: false });
        } catch (error) {
          if (error?.code !== 'auth/user-not-found') {
            console.error('importHrRows enable login failed', existing.uid, error);
          }
        }
        await provisionPortalUsers(
          existing.uid,
          existing.portalsAccess || {},
          lockedProfile,
          existing.portalMappings || {},
        );
      }
      matched += 1;
      continue;
    }

    if (!mapped.email) {
      skipped.push({ fullName: mapped.fullName, reason: 'missing work email' });
      continue;
    }

    const contactFields = buildContactEmailFields({
      email: mapped.email,
      businessCommsEmail: mapped.personalEmail ? 'personal' : 'work',
      employeeProfile,
    });

    const docRef = await db.collection('users').add({
      email: mapped.email,
      fullName: mapped.fullName,
      isActive: mapped.isActive,
      businessCommsEmail: contactFields.businessCommsEmail,
      contactEmail: contactFields.contactEmail,
      employeeProfile,
      hasPortalAccount: false,
      portalsAccess: {},
      portalMappings: {},
      employeeProfileUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
      hrDataImportedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    usersByEmail.set(mapped.email, { uid: docRef.id, email: mapped.email });
    created += 1;
  }

  return {
    matched,
    created,
    skipped,
    total: matched + created,
    message: `Imported HR data for ${matched + created} employee profile(s).`,
  };
}

// POST { rows: [...] } → bulk import HR spreadsheet rows (master admin or import secret).
exports.adminImportHrData = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);
    if (!caller && !isAuthorizedHrImport(req)) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
    if (!rows || rows.length === 0) {
      res.status(400).json({ error: 'rows array is required.' });
      return;
    }

    try {
      const result = await importHrRows(rows);
      res.status(200).json(result);
    } catch (error) {
      console.error('adminImportHrData failed', error);
      res.status(500).json({ error: 'Failed to import HR data.' });
    }
  }),
);

// GET → likely duplicate employee pairs based on similar names (master admin only).
exports.getEmployeeDuplicateSuggestions = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const snapshot = await db.collection('users').get();
      const employees = snapshot.docs.map((doc) => ({ uid: doc.id, ...doc.data() }));
      const pairs = [];

      for (let i = 0; i < employees.length; i += 1) {
        for (let j = i + 1; j < employees.length; j += 1) {
          const suggestion = buildDuplicateSuggestion(employees[i], employees[j]);
          if (suggestion.score >= 0.72) {
            pairs.push(suggestion);
          }
        }
      }

      pairs.sort((a, b) => b.score - a.score);

      res.status(200).json({
        pairs,
        count: pairs.length,
      });
    } catch (error) {
      console.error('getEmployeeDuplicateSuggestions failed', error);
      res.status(500).json({ error: 'Failed to load duplicate suggestions.' });
    }
  }),
);

// POST { primaryUid, secondaryUid, preferredFullName? } → merge two employee records (master admin only).
exports.adminMergeEmployees = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const {
      primaryUid,
      secondaryUid,
      preferredFullName,
    } = req.body || {};

    const keepUid = typeof primaryUid === 'string' ? primaryUid.trim() : '';
    const removeUid = typeof secondaryUid === 'string' ? secondaryUid.trim() : '';

    if (!keepUid || !removeUid) {
      res.status(400).json({ error: 'primaryUid and secondaryUid are required.' });
      return;
    }

    if (keepUid === removeUid) {
      res.status(400).json({ error: 'Choose two different employee records to merge.' });
      return;
    }

    try {
      const primary = await getUserProfile(keepUid);
      const secondary = await getUserProfile(removeUid);

      if (!primary || !secondary) {
        res.status(404).json({ error: 'One or both employee records were not found.' });
        return;
      }

      const primaryHasPortal = hasPortalAccount(primary);
      const secondaryHasPortal = hasPortalAccount(secondary);
      const primaryEmail = normalizeContactEmail(primary.email);
      const secondaryEmail = normalizeContactEmail(secondary.email);
      const sameWorkEmail = primaryEmail && secondaryEmail && primaryEmail === secondaryEmail;

      if (primaryHasPortal && secondaryHasPortal && !sameWorkEmail) {
        res.status(409).json({
          error: 'Both employees have separate portal logins. Disable or reconcile one account before merging.',
        });
        return;
      }

      if (!primaryHasPortal && secondaryHasPortal) {
        res.status(400).json({
          error: 'The selected duplicate has the portal login. Open that employee instead and merge this HR-only record into them.',
          suggestPrimaryUid: removeUid,
          suggestSecondaryUid: keepUid,
        });
        return;
      }

      const mergedProfile = {
        fullName: pickNonEmptyString(
          typeof preferredFullName === 'string' ? preferredFullName : '',
          pickNonEmptyString(primary.fullName, secondary.fullName),
        ),
        email: pickNonEmptyString(primary.email, secondary.email),
        businessCommsEmail: pickNonEmptyString(primary.businessCommsEmail, secondary.businessCommsEmail) || 'work',
        isActive: primary.isActive !== false || secondary.isActive !== false,
        hasPortalAccount: primaryHasPortal || secondaryHasPortal,
        employeeProfile: mergeEmployeeProfilesFillGaps(
          primary.employeeProfile,
          secondary.employeeProfile,
        ),
        portalsAccess: mergePortalsAccessFillGaps(primary.portalsAccess, secondary.portalsAccess),
        portalMappings: mergePortalMappingsFillGaps(primary.portalMappings, secondary.portalMappings),
        employeeProfileUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
        hrDataImportedAt: primary.hrDataImportedAt || secondary.hrDataImportedAt || null,
        mergedEmployeeUids: admin.firestore.FieldValue.arrayUnion(removeUid),
      };

      const contactFields = buildContactEmailFields({
        ...primary,
        ...mergedProfile,
      });
      mergedProfile.businessCommsEmail = contactFields.businessCommsEmail;
      mergedProfile.contactEmail = contactFields.contactEmail;

      await db.collection('users').doc(keepUid).set(mergedProfile, { merge: true });

      if (removeUid !== keepUid) {
        await db.collection('users').doc(removeUid).delete();
      }

      if (primaryHasPortal && mergedProfile.fullName) {
        try {
          await auth.updateUser(keepUid, { displayName: mergedProfile.fullName });
        } catch (authError) {
          if (authError?.code !== 'auth/user-not-found') {
            throw authError;
          }
        }
      }

      const updatedProfile = await getUserProfile(keepUid);
      await provisionPortalUsers(
        keepUid,
        updatedProfile.portalsAccess || {},
        updatedProfile,
        updatedProfile.portalMappings || {},
      );

      res.status(200).json({
        uid: keepUid,
        removedUid: removeUid,
        message: `Merged duplicate into ${mergedProfile.fullName || 'employee record'}.`,
        profile: buildEmployeeProfileResponse(updatedProfile),
      });
    } catch (error) {
      console.error('adminMergeEmployees failed', error);
      res.status(500).json({ error: 'Failed to merge employee records.' });
    }
  }),
);

// Daily: incremental SharePoint absence/lateness sync for active bonus payment runs.
exports.syncBonusSharePointDaily = onSchedule(
  {
    schedule: '30 6 * * *',
    timeZone: 'Europe/London',
    region: 'europe-west2',
    timeoutSeconds: 540,
    memory: '512MiB',
  },
  async () => {
    const { isSharePointConfigured: spConfigured } = require('./sharepoint');
    const { runDailyBonusSharePointSync } = require('./bonusAbsenceSync');
    const sharePointConfig = {
      tenantId: process.env.MS_GRAPH_TENANT_ID || '',
      clientId: process.env.MS_GRAPH_CLIENT_ID || '',
      clientSecret: process.env.MS_GRAPH_CLIENT_SECRET || '',
    };
    if (!spConfigured(sharePointConfig)) {
      console.warn('syncBonusSharePointDaily skipped: SharePoint not configured');
      return;
    }
    const result = await runDailyBonusSharePointSync(db, sharePointConfig);
    console.log('syncBonusSharePointDaily completed', JSON.stringify(result));
  },
);

// Daily check for special birthdays and work anniversaries within 30 days → email HR.
exports.checkHrMilestoneAlerts = onSchedule(
  {
    schedule: '0 7 * * *',
    timeZone: 'Europe/London',
    region: 'europe-west2',
    secrets: [gmailUser, gmailPass],
  },
  async () => {
    const result = await runHrMilestoneAlerts(db, admin, {
      gmailUser: gmailUser.value(),
      gmailPass: gmailPass.value(),
      hrEmail: hrNotificationEmail.value(),
    });
    let probationResult = null;
    try {
      probationResult = await runProbationReminders(db, admin, {
        gmailUser: gmailUser.value(),
        gmailPass: gmailPass.value(),
        hrEmail: hrNotificationEmail.value(),
      });
    } catch (err) {
      console.error('runProbationReminders failed:', err);
    }
    console.log('checkHrMilestoneAlerts completed', result, 'probationReminders:', probationResult);
  },
);

// Daily: clear expired disciplinary warnings so history only shows live ones.
exports.clearExpiredPeopleCaseWarnings = onSchedule(
  {
    schedule: '15 6 * * *',
    timeZone: 'Europe/London',
    region: 'europe-west2',
  },
  async () => {
    const today = new Date().toISOString().slice(0, 10);
    const snap = await db.collection('disciplinary_cases')
      .where('warningExpiresAt', '<=', today)
      .limit(200)
      .get();
    let cleared = 0;
    for (const doc of snap.docs) {
      const data = doc.data();
      if (data.warningClearedAt) continue;
      // New cases store warningExpiresAt as "" — do not treat that as expired.
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data.warningExpiresAt || '').slice(0, 10))) continue;
      await doc.ref.update({
        warningClearedAt: admin.firestore.FieldValue.serverTimestamp(),
        warningClearedReason: 'expired_scheduler',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      await appendDisciplinaryEvent(doc.id, 'warning_expired_cleared', { via: 'scheduler' }, { uid: 'system' });
      cleared += 1;
    }
    console.log('clearExpiredPeopleCaseWarnings completed', { cleared });
  },
);

// Just after London midnight: pay 25 coins to whoever holds 1st/2nd/3rd for yesterday.
exports.settleFunPodiumCoins = onSchedule(
  {
    schedule: '5 0 * * *',
    timeZone: 'Europe/London',
    region: 'europe-west2',
  },
  async () => {
    const todayKey = getLondonDayKey();
    const dayKey = previousLondonDayKey(todayKey);
    const gameKeys = (FUN_GAME_ROSTER || []).map((g) => g.key).filter(Boolean);
    const result = await settlePodiumCoinsForDay(db, {
      dayKey,
      FieldValue: admin.firestore.FieldValue,
      gameKeys,
    });
    console.log('settleFunPodiumCoins completed', result);
  },
);

// POST → manually run HR milestone alert emails (master admin only).
exports.adminRunHrMilestoneAlerts = onRequest(
  {
    region: 'europe-west2',
    secrets: [gmailUser, gmailPass],
  },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const caller = await getVerifiedAdminFromRequest(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const force = req.body?.force === true;
      const result = await runHrMilestoneAlerts(db, admin, {
        gmailUser: gmailUser.value(),
        gmailPass: gmailPass.value(),
        hrEmail: hrNotificationEmail.value(),
        force,
      });
      res.status(200).json({
        ...result,
        message: result.skipped
          ? 'Alert job skipped because Gmail credentials are not configured.'
          : result.sent === 0
            ? 'No milestone alerts are due within the next 30 days.'
            : `Sent ${result.sent} HR milestone alert email(s) from ${result.fromEmail} to ${result.recipient}.`,
      });
    } catch (error) {
      console.error('adminRunHrMilestoneAlerts failed', error);
      res.status(500).json({ error: 'Failed to run HR milestone alerts.' });
    }
  }),
);

// GET → disciplinary case summaries. Requires an explicit People Cases role.
exports.getDisciplinaryCases = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canManageCases(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Cases manager access required.' });
      return;
    }

    try {
      const employeeUid = toTrimmedString(req.query?.employeeUid);
      let snapshot;

      if (employeeUid) {
        snapshot = await db.collection('disciplinary_cases')
          .where('employeeUid', '==', employeeUid)
          .get();
      } else {
        snapshot = await db.collection('disciplinary_cases')
          .orderBy('createdAt', 'desc')
          .limit(300)
          .get();
      }

      const cases = snapshot.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .sort((left, right) => {
          const leftTime = left.createdAt?._seconds || 0;
          const rightTime = right.createdAt?._seconds || 0;
          return rightTime - leftTime;
        });

      res.status(200).json({ cases });
    } catch (error) {
      console.error('getDisciplinaryCases failed', error);
      res.status(500).json({ error: 'Failed to load disciplinary cases.' });
    }
  }),
);

// GET /api/getDisciplinaryCase/:id → full case + timeline.
exports.getDisciplinaryCase = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canManageCases(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Cases manager access required.' });
      return;
    }

    const caseId = toTrimmedString(req.path.split('/').pop());
    if (!caseId) {
      res.status(400).json({ error: 'Case id is required.' });
      return;
    }

    try {
      const caseSnap = await db.collection('disciplinary_cases').doc(caseId).get();
      if (!caseSnap.exists) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }

      const eventsSnap = await db.collection('disciplinary_case_events')
        .where('caseId', '==', caseId)
        .get();

      const documentsSnap = await db.collection('disciplinary_documents')
        .where('caseId', '==', caseId)
        .get();

      const documents = documentsSnap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .sort((left, right) => {
          const leftTime = left.createdAt?._seconds || 0;
          const rightTime = right.createdAt?._seconds || 0;
          return rightTime - leftTime;
        });

      const events = eventsSnap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .sort((left, right) => {
          const leftTime = left.createdAt?._seconds || 0;
          const rightTime = right.createdAt?._seconds || 0;
          return leftTime - rightTime;
        });

      res.status(200).json({
        case: { id: caseSnap.id, ...caseSnap.data() },
        events,
        documents,
        sharePointConfigured: isSharePointConfigured(getSharePointConfig()),
      });
    } catch (error) {
      console.error('getDisciplinaryCase failed', error);
      res.status(500).json({ error: 'Failed to load case.' });
    }
  }),
);

// POST → create a new disciplinary case.
exports.createDisciplinaryCase = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canManageCases(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Cases manager access required.' });
      return;
    }

    const input = sanitizeDisciplinaryCaseInput(req.body || {});
    if (!input.employeeUid) {
      res.status(400).json({ error: 'employeeUid is required.' });
      return;
    }

    try {
      const employee = await getUserProfile(input.employeeUid);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const managerUid = input.managerUid || employee.managerUid || session.profile.uid;
      const managerProfile = managerUid ? await getUserProfile(managerUid) : null;
      const now = admin.firestore.FieldValue.serverTimestamp();
      const caseDoc = await db.collection('disciplinary_cases').add({
        employeeUid: input.employeeUid,
        employeeNameSnapshot: employee.fullName || employee.email || '',
        departmentSnapshot: employee.employeeProfile?.department || '',
        managerUid,
        ownerManagerUid: managerUid,
        managerNameSnapshot: managerProfile?.fullName || '',
        processFamily: 'disciplinary',
        caseType: input.caseType,
        title: input.title || `${input.caseType[0].toUpperCase()}${input.caseType.slice(1)} case`,
        summary: input.summary,
        severity: input.severity,
        status: 'open',
        stage: input.stage,
        origin: input.sourceIncidentId ? 'attendance_auto' : 'manual',
        sourceIncidentId: input.sourceIncidentId || '',
        dueAt: input.dueAt || '',
        openedAt: now,
        closedAt: null,
        createdByUid: session.profile.uid,
        updatedByUid: session.profile.uid,
        createdAt: now,
        updatedAt: now,
      });

      await appendDisciplinaryEvent(caseDoc.id, 'case_created', {
        caseType: input.caseType,
        stage: input.stage,
        sourceIncidentId: input.sourceIncidentId || '',
      }, session.profile);

      res.status(200).json({ id: caseDoc.id, message: 'Disciplinary case created.' });
    } catch (error) {
      console.error('createDisciplinaryCase failed', error);
      res.status(500).json({ error: 'Failed to create case.' });
    }
  }),
);

// POST → record a lateness/attendance incident.
exports.createAttendanceIncident = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canViewAllEmployeeProfiles(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Insufficient access.' });
      return;
    }

    const input = sanitizeAttendanceIncidentInput(req.body || {});
    if (!input.employeeUid || !input.incidentAt) {
      res.status(400).json({ error: 'employeeUid and incidentAt are required.' });
      return;
    }

    try {
      const employee = await getUserProfile(input.employeeUid);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const now = admin.firestore.FieldValue.serverTimestamp();
      const incidentDoc = await db.collection('attendance_incidents').add({
        employeeUid: input.employeeUid,
        employeeNameSnapshot: employee.fullName || employee.email || '',
        incidentType: input.incidentType,
        incidentAt: input.incidentAt,
        minutesLate: input.minutesLate,
        reason: input.reason,
        notes: input.notes,
        managerDecision: 'pending',
        decisionByUid: '',
        decisionAt: null,
        recordedByUid: session.profile.uid,
        linkedCaseId: '',
        createdAt: now,
        updatedAt: now,
      });

      res.status(200).json({ id: incidentDoc.id, message: 'Attendance incident logged.' });
    } catch (error) {
      console.error('createAttendanceIncident failed', error);
      res.status(500).json({ error: 'Failed to log incident.' });
    }
  }),
);

// POST → manager confirms or dismisses attendance incident; confirm can auto-open case.
exports.reviewAttendanceIncident = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canViewAllEmployeeProfiles(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Insufficient access.' });
      return;
    }

    const incidentId = toTrimmedString(req.body?.incidentId);
    const decision = toTrimmedString(req.body?.decision).toLowerCase();
    const comments = toTrimmedString(req.body?.comments);
    if (!incidentId || !['confirmed', 'dismissed'].includes(decision)) {
      res.status(400).json({ error: 'incidentId and valid decision are required.' });
      return;
    }

    try {
      const incidentRef = db.collection('attendance_incidents').doc(incidentId);
      const incidentSnap = await incidentRef.get();
      if (!incidentSnap.exists) {
        res.status(404).json({ error: 'Incident not found.' });
        return;
      }

      const incident = incidentSnap.data();
      let linkedCaseId = incident.linkedCaseId || '';

      await incidentRef.set({
        managerDecision: decision,
        managerComments: comments,
        decisionByUid: session.profile.uid,
        decisionAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });

      if (decision === 'confirmed' && !linkedCaseId) {
        const employee = await getUserProfile(incident.employeeUid);
        if (employee) {
          const now = admin.firestore.FieldValue.serverTimestamp();
          const caseDoc = await db.collection('disciplinary_cases').add({
            employeeUid: incident.employeeUid,
            employeeNameSnapshot: employee.fullName || employee.email || '',
            departmentSnapshot: employee.employeeProfile?.department || '',
            managerUid: session.profile.uid,
            managerNameSnapshot: session.profile.fullName || '',
            caseType: 'attendance',
            title: `Attendance review: ${employee.fullName || employee.email || 'Employee'}`,
            summary: incident.reason || '',
            severity: 'low',
            status: 'open',
            stage: 'intake',
            origin: 'attendance_auto',
            sourceIncidentId: incidentId,
            dueAt: '',
            openedAt: now,
            closedAt: null,
            createdByUid: session.profile.uid,
            updatedByUid: session.profile.uid,
            createdAt: now,
            updatedAt: now,
          });
          linkedCaseId = caseDoc.id;
          await incidentRef.set({ linkedCaseId }, { merge: true });
          await appendDisciplinaryEvent(linkedCaseId, 'case_created_from_attendance', {
            incidentId,
            decision,
          }, session.profile);
        }
      }

      res.status(200).json({
        incidentId,
        decision,
        linkedCaseId: linkedCaseId || null,
        message: 'Attendance incident reviewed.',
      });
    } catch (error) {
      console.error('reviewAttendanceIncident failed', error);
      res.status(500).json({ error: 'Failed to review incident.' });
    }
  }),
);

// POST → record an attendance irregularity as a £10 bonus deduction in bonus_absence_deductions.
exports.recordAttendanceBonusDeduction = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const attendanceRole = getEffectivePortalRole(session.profile, 'attendance_app');
    const allowed = ['manager', 'admin'].includes(attendanceRole)
      || canViewAllEmployeeProfiles(session.profile, getEffectivePortalRole);
    if (!allowed) {
      res.status(403).json({ error: 'Insufficient access to record bonus deductions.' });
      return;
    }

    const irregularityId = toTrimmedString(req.body?.irregularityId);
    const employeeUid = toTrimmedString(req.body?.employeeUid);
    const kindRaw = toTrimmedString(req.body?.kind).toLowerCase();
    const kind = ['late', 'missed', 'early_out'].includes(kindRaw) ? kindRaw : 'late';
    const eventType = toTrimmedString(req.body?.eventType).toLowerCase();
    const rawDate = toTrimmedString(req.body?.eventDate);
    const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : new Date().toISOString().slice(0, 10);
    const minutesLate = Number(req.body?.minutesLate);
    const managerNote = toTrimmedString(req.body?.managerNote);
    const employeeComment = toTrimmedString(req.body?.employeeComment);
    const requestedAmount = Number(req.body?.amount);
    const amount = Number.isFinite(requestedAmount) && requestedAmount > 0
      ? Math.round(requestedAmount * 100) / 100
      : 10;

    if (!irregularityId || !employeeUid) {
      res.status(400).json({ error: 'irregularityId and employeeUid are required.' });
      return;
    }

    try {
      const {
        listBonusPaymentRuns,
        listActiveBonusPaymentRuns,
      } = require('./bonusPaymentRuns');

      const [paymentRuns, employee] = await Promise.all([
        listBonusPaymentRuns(db),
        getUserProfile(employeeUid),
      ]);

      let selectedRun = paymentRuns.find((run) => (
        run.calculationFrom && run.calculationTo
        && run.calculationFrom <= eventDate
        && eventDate <= run.calculationTo
      )) || null;
      if (!selectedRun) {
        const activeRuns = await listActiveBonusPaymentRuns(db, eventDate);
        selectedRun = activeRuns[0] || paymentRuns[0] || null;
      }
      if (!selectedRun) {
        res.status(400).json({ error: 'No bonus payment run found to attach this deduction.' });
        return;
      }

      let disciplinaryReason = 'Lateness';
      let latenessType = 'Late Clock-In';
      if (kind === 'missed') {
        disciplinaryReason = 'Missed Clocks';
        latenessType = eventType === 'shift_end' ? 'Missing Clock-Out' : 'Missed Clock';
      } else if (kind === 'early_out') {
        disciplinaryReason = 'Lateness';
        latenessType = 'Early Clock Out';
      }

      const employeeNameSnapshot =
        toTrimmedString(employee?.fullName)
        || toTrimmedString(req.body?.employeeName)
        || toTrimmedString(employee?.email)
        || employeeUid;

      let reasonText = latenessType;
      if (kind === 'late' && Number.isFinite(minutesLate) && minutesLate > 0) {
        reasonText += ` (${Math.round(minutesLate)}m late)`;
      } else if (kind === 'early_out' && Number.isFinite(minutesLate) && minutesLate > 0) {
        reasonText += ` (${Math.round(minutesLate)}m early)`;
      }
      const noteText = managerNote || employeeComment;
      if (noteText) {
        reasonText += ` — ${noteText.slice(0, 160)}`;
      }

      const deductionId = `att_${irregularityId}`;
      const docRef = db.collection('bonus_absence_deductions').doc(deductionId);
      const existingSnap = await docRef.get();
      const nowIso = new Date().toISOString();

      await docRef.set({
        employeeUid,
        employeeNameSnapshot,
        sharePointName: employeeNameSnapshot,
        sharePointItemId: '',
        outcomePreset: 'lateness',
        recordType: 'lateness',
        disciplinaryType: 'Record of Lateness',
        disciplinaryReason,
        latenessType,
        warningLabel: latenessType,
        reason: reasonText,
        title: 'Record of Lateness',
        amount,
        currency: 'GBP',
        countsTowardPayment: true,
        eventDate,
        absenceDate: eventDate,
        paymentRunId: selectedRun.id,
        paymentRunName: selectedRun.name || '',
        paymentDate: selectedRun.paymentDate || '',
        calculationFrom: selectedRun.calculationFrom || '',
        calculationTo: selectedRun.calculationTo || '',
        source: 'attendance_irregularity',
        attendanceIrregularityId: irregularityId,
        managerNote,
        employeeComment,
        recordedByUid: session.profile.uid || '',
        recordedByName: session.profile.fullName || session.profile.email || '',
        createdAt: existingSnap.exists ? (existingSnap.data()?.createdAt || nowIso) : nowIso,
        updatedAt: nowIso,
      }, { merge: true });

      res.status(200).json({
        ok: true,
        deductionId,
        amount,
        paymentRunId: selectedRun.id,
        paymentRunName: selectedRun.name || '',
        paymentDate: selectedRun.paymentDate || '',
      });
    } catch (error) {
      console.error('recordAttendanceBonusDeduction failed', error);
      res.status(500).json({ error: error.message || 'Failed to record bonus deduction.' });
    }
  }),
);

// POST → upload a disciplinary document to SharePoint and record metadata in Firestore.
exports.uploadDisciplinaryDocument = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const sharePointConfig = getSharePointConfig();
    if (!isSharePointConfigured(sharePointConfig)) {
      res.status(503).json({ error: 'SharePoint integration is not configured yet.' });
      return;
    }

    const caseId = toTrimmedString(req.body?.caseId);
    const fileName = toTrimmedString(req.body?.fileName);
    const contentBase64 = toTrimmedString(req.body?.contentBase64);
    const mimeType = toTrimmedString(req.body?.mimeType) || 'application/octet-stream';
    const documentTypeRaw = toTrimmedString(req.body?.documentType).toLowerCase();
    const documentType = DISCIPLINARY_DOCUMENT_TYPES.has(documentTypeRaw) ? documentTypeRaw : 'other';
    const templateId = toTrimmedString(req.body?.templateId);
    const stageKey = toTrimmedString(req.body?.stageKey);
    const source = toTrimmedString(req.body?.source) || (templateId ? 'template_upload' : 'upload');
    const relatedDocumentId = toTrimmedString(req.body?.relatedDocumentId);
    const isManagerUploader = canManageCases(session.profile, getEffectivePortalRole);
    const isBumpCardImageUpload = source === 'bump_card_image';

    if (!caseId || !fileName || !contentBase64) {
      res.status(400).json({ error: 'caseId, fileName, and contentBase64 are required.' });
      return;
    }

    if (!isManagerUploader && !isBumpCardImageUpload) {
      res.status(403).json({ error: 'Cases manager access required.' });
      return;
    }

    let fileBuffer;
    try {
      fileBuffer = Buffer.from(contentBase64, 'base64');
    } catch {
      res.status(400).json({ error: 'contentBase64 must be valid base64.' });
      return;
    }

    if (!fileBuffer.length) {
      res.status(400).json({ error: 'Uploaded file is empty.' });
      return;
    }

    if (fileBuffer.length > MAX_DISCIPLINARY_UPLOAD_BYTES) {
      res.status(400).json({ error: 'Uploaded file exceeds the 10 MB limit.' });
      return;
    }

    try {
      const caseSnap = await db.collection('disciplinary_cases').doc(caseId).get();
      if (!caseSnap.exists) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }

      const caseData = caseSnap.data();
      if (
        !isManagerUploader
        && isBumpCardImageUpload
        && caseData.employeeUid !== session.profile.uid
      ) {
        res.status(403).json({ error: 'You can only upload bump card images for your own case.' });
        return;
      }
      const employee = await getUserProfile(caseData.employeeUid);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found for this case.' });
        return;
      }

      const { buildCaseSharePointFolderName } = require('./caseDocumentTemplates');
      const caseFolderName = buildCaseSharePointFolderName(caseData, caseId);
      if (!caseData.sharePointCaseFolderName && caseFolderName) {
        await caseSnap.ref.update({ sharePointCaseFolderName: caseFolderName }).catch((error) => {
          console.error('Failed to persist sharePointCaseFolderName', error);
        });
      }

      const replaceOriginal = Boolean(
        relatedDocumentId
        && (source === 'signed_file_note' || documentType === 'file_note_signed'),
      );
      let originalDocSnap = null;
      if (replaceOriginal) {
        originalDocSnap = await db.collection('disciplinary_documents').doc(relatedDocumentId).get();
        if (!originalDocSnap.exists) {
          res.status(404).json({ error: 'Original file note document not found.' });
          return;
        }
        const originalData = originalDocSnap.data();
        if (originalData.caseId !== caseId) {
          res.status(400).json({ error: 'Document does not belong to this case.' });
          return;
        }
      }

      const uploadResult = await uploadDisciplinaryDocument(sharePointConfig, {
        fullName: employee.fullName || caseData.employeeNameSnapshot || '',
        isActive: employee.isActive !== false,
        sharePointFolderName: employee.sharePointFolderName || '',
        employeeRoot: employee.sharePointEmployeeRoot || '',
        caseFolderName,
        fileName,
        fileBuffer,
        mimeType,
      });

      const now = admin.firestore.FieldValue.serverTimestamp();
      let documentId = '';
      let responseMessage = 'Document uploaded to SharePoint.';

      if (replaceOriginal && originalDocSnap) {
        const originalData = originalDocSnap.data();
        const oldItemId = originalData.sharePointItemId || '';
        if (
          oldItemId
          && oldItemId !== uploadResult.sharePointItemId
          && originalData.storageProvider === 'sharepoint'
        ) {
          try {
            await deleteDriveItem(sharePointConfig, oldItemId);
          } catch (deleteError) {
            console.error('Failed to delete original unsigned file note from SharePoint', deleteError);
          }
        }

        await originalDocSnap.ref.update({
          documentType: 'file_note_for_improvement',
          templateId: originalData.templateId || 'file_note_for_improvement',
          stageKey: stageKey || originalData.stageKey || caseData.stage || '',
          fileName: uploadResult.fileName,
          fileFormat: uploadResult.fileName.split('.').pop()?.toLowerCase() || '',
          mimeType,
          storageProvider: 'sharepoint',
          sharePointItemId: uploadResult.sharePointItemId,
          sharePointWebUrl: uploadResult.sharePointWebUrl,
          sharePointDriveId: uploadResult.sharePointDriveId,
          sharePointFolderPath: uploadResult.folderPath,
          uploadedByUid: session.profile.uid,
          source: 'signed_file_note',
          signedCopy: true,
          signedAt: now,
          signedUploadedByUid: session.profile.uid,
          employeeSignStatus: 'signed',
          employeeSignature: originalData.employeeSignature || {
            signedByUid: caseData.employeeUid || '',
            signedByName: caseData.employeeNameSnapshot || 'Employee',
            signedAt: new Date().toISOString(),
            signedAtLabel: new Date().toLocaleString('en-GB'),
            method: 'wet_scan_upload',
          },
          // Keep printable blank wording for reprints; signed scan is now the SharePoint file.
          updatedAt: now,
        });

        documentId = originalDocSnap.id;
        await db.collection('disciplinary_cases').doc(caseId).update({
          fileNoteDocumentId: documentId,
          fileNoteSignedDocumentId: documentId,
          fileNoteSignedAt: now,
          fileNoteEmployeeSignStatus: 'signed',
          fileNoteEmployeeSignedAt: new Date().toISOString(),
          status: 'closed',
          updatedAt: now,
        });
        responseMessage = 'Signed file note uploaded and replaced the original unsigned document.';
      } else {
        const documentRef = await db.collection('disciplinary_documents').add({
          caseId,
          employeeUid: caseData.employeeUid,
          documentType,
          templateId: templateId || '',
          stageKey: stageKey || caseData.stage || '',
          fileName: uploadResult.fileName,
          fileFormat: uploadResult.fileName.split('.').pop()?.toLowerCase() || '',
          mimeType,
          storageProvider: 'sharepoint',
          sharePointItemId: uploadResult.sharePointItemId,
          sharePointWebUrl: uploadResult.sharePointWebUrl,
          sharePointDriveId: uploadResult.sharePointDriveId,
          sharePointFolderPath: uploadResult.folderPath,
          uploadedByUid: session.profile.uid,
          source,
          relatedDocumentId: relatedDocumentId || '',
          createdAt: now,
        });
        documentId = documentRef.id;

        if (documentType === 'file_note_signed' || relatedDocumentId) {
          await db.collection('disciplinary_cases').doc(caseId).update({
            fileNoteSignedDocumentId: documentId,
            fileNoteSignedAt: now,
            updatedAt: now,
          });
        }
      }

      await appendDisciplinaryEvent(caseId, replaceOriginal ? 'file_note_signed_uploaded' : 'document_uploaded', {
        documentId,
        fileName: uploadResult.fileName,
        documentType: replaceOriginal ? 'file_note_for_improvement' : documentType,
        templateId: templateId || '',
        sharePointWebUrl: uploadResult.sharePointWebUrl,
        sharePointFolderPath: uploadResult.folderPath,
        replacedOriginal: replaceOriginal,
      }, session.profile);

      res.status(200).json({
        id: documentId,
        fileName: uploadResult.fileName,
        sharePointWebUrl: uploadResult.sharePointWebUrl,
        sharePointFolderPath: uploadResult.folderPath,
        templateId: templateId || '',
        replacedOriginal: replaceOriginal,
        message: responseMessage,
      });
    } catch (error) {
      console.error('uploadDisciplinaryDocument failed', error);
      res.status(500).json({ error: error.message || 'Failed to upload document to SharePoint.' });
    }
  }),
);

const peopleCasesApi = createPeopleCasesApi({
  admin,
  db,
  onRequest,
  withCors,
  getVerifiedSessionUser,
  getUserProfile,
  getEffectivePortalRole,
  uploadDisciplinaryDocument,
  isSharePointConfigured,
  getSharePointConfig,
  gmailSecrets: [gmailUser, gmailPass],
  getGmailCredentials: () => ({
    user: gmailUser.value(),
    pass: gmailPass.value(),
  }),
});

exports.getPeopleCaseMeta = peopleCasesApi.getPeopleCaseMeta;
exports.getPeopleCases = peopleCasesApi.getPeopleCases;
exports.getPeopleCase = peopleCasesApi.getPeopleCase;
exports.createPeopleCase = peopleCasesApi.createPeopleCase;
exports.updatePeopleCase = peopleCasesApi.updatePeopleCase;
exports.getCaseNotificationSettings = peopleCasesApi.getCaseNotificationSettings;
exports.saveCaseNotificationSettings = peopleCasesApi.saveCaseNotificationSettings;
exports.createCaseMinutes = peopleCasesApi.createCaseMinutes;
exports.respondCaseMinutes = peopleCasesApi.respondCaseMinutes;
exports.createCaseReview = peopleCasesApi.createCaseReview;
exports.completeCaseReview = peopleCasesApi.completeCaseReview;
exports.getEmployeeCaseActions = peopleCasesApi.getEmployeeCaseActions;
exports.downloadEmployeeCaseDocument = peopleCasesApi.downloadEmployeeCaseDocument;
exports.signFileNoteDocument = peopleCasesApi.signFileNoteDocument;
exports.getBumpCardContext = peopleCasesApi.getBumpCardContext;
exports.createBumpCardPrompt = peopleCasesApi.createBumpCardPrompt;
exports.submitBumpCard = peopleCasesApi.submitBumpCard;
exports.exportPeopleCase = peopleCasesApi.exportPeopleCase;
exports.clearExpiredWarnings = peopleCasesApi.clearExpiredWarnings;
exports.deletePeopleCase = peopleCasesApi.deletePeopleCase;
exports.getEmployeeInformalHistory = peopleCasesApi.getEmployeeInformalHistory;
exports.getActiveDisciplinaryMeasures = peopleCasesApi.getActiveDisciplinaryMeasures;
exports.getBonusDeductions = peopleCasesApi.getBonusDeductions;
exports.getBonusPaymentRuns = peopleCasesApi.getBonusPaymentRuns;
exports.saveBonusPaymentRun = peopleCasesApi.saveBonusPaymentRun;
exports.deleteBonusPaymentRun = peopleCasesApi.deleteBonusPaymentRun;
exports.saveBonusPeriod = peopleCasesApi.saveBonusPeriod;
exports.syncBonusAbsenceDeductions = peopleCasesApi.syncBonusAbsenceDeductions;
exports.mapBonusSharePointEmployee = peopleCasesApi.mapBonusSharePointEmployee;
exports.saveBonusManualAdjustment = peopleCasesApi.saveBonusManualAdjustment;
exports.deleteBonusManualAdjustment = peopleCasesApi.deleteBonusManualAdjustment;
exports.downloadCaseDocumentTemplate = peopleCasesApi.downloadCaseDocumentTemplate;

const rollCallListsApi = createRollCallListsApi({
  admin,
  db,
  onRequest,
  withCors,
  getVerifiedSessionUser,
  getEffectivePortalRole,
  canViewAllEmployeeProfiles,
  gmailSecrets: [gmailUser, gmailPass],
  getGmailCredentials: () => ({
    user: gmailUser.value(),
    pass: gmailPass.value(),
  }),
});

exports.getRollCallLists = rollCallListsApi.getRollCallLists;
exports.getRollCallList = rollCallListsApi.getRollCallList;
exports.createRollCallList = rollCallListsApi.createRollCallList;
exports.distributeRollCallList = rollCallListsApi.distributeRollCallList;
exports.updateRollCallList = rollCallListsApi.updateRollCallList;
exports.setRollCallMemberTick = rollCallListsApi.setRollCallMemberTick;
exports.setRollCallMemberStatus = rollCallListsApi.setRollCallMemberStatus;
exports.deleteRollCallList = rollCallListsApi.deleteRollCallList;
exports.getMyPendingRollCalls = rollCallListsApi.getMyPendingRollCalls;
exports.markRollCallSeen = rollCallListsApi.markRollCallSeen;
exports.respondRollCall = rollCallListsApi.respondRollCall;

const multiplayerApi = createMultiplayerHandlers({
  db,
  admin,
  onRequest,
  withCors,
  getVerifiedSessionUser,
});
exports.listMultiplayerGames = multiplayerApi.listMultiplayerGames;
exports.listMultiplayerLobbies = multiplayerApi.listMultiplayerLobbies;
exports.createMultiplayerMatch = multiplayerApi.createMultiplayerMatch;
exports.joinMultiplayerMatch = multiplayerApi.joinMultiplayerMatch;
exports.leaveMultiplayerMatch = multiplayerApi.leaveMultiplayerMatch;
exports.getMultiplayerMatch = multiplayerApi.getMultiplayerMatch;
exports.multiplayerMove = multiplayerApi.multiplayerMove;

const appraisalsApi = createAppraisalsApi({
  admin,
  db,
  onRequest,
  withCors,
  getVerifiedSessionUser,
  getEffectivePortalRole,
  canViewAllEmployeeProfiles,
  mergeEmployeeProfiles,
});

exports.getAppraisals = appraisalsApi.getAppraisals;
exports.getEmployeeAppraisals = appraisalsApi.getEmployeeAppraisals;
exports.saveAppraisal = appraisalsApi.saveAppraisal;
exports.deleteAppraisal = appraisalsApi.deleteAppraisal;

const { probationApi } = createProbationApi({
  admin,
  db,
  onRequest,
  withCors,
  getVerifiedSessionUser,
  getEffectivePortalRole,
  canViewAllEmployeeProfiles,
  canManageCases,
  getSharePointConfig,
  isSharePointConfigured,
  uploadProbationDocument,
  gmailSecrets: [gmailUser, gmailPass],
  getGmailCredentials: () => ({
    user: gmailUser.value(),
    pass: gmailPass.value(),
  }),
});

exports.probationApi = probationApi;

const { chessApi } = createChessApi({
  admin,
  db,
  onRequest,
  withCors,
  getVerifiedSessionUser,
});

exports.chessApi = chessApi;

const hrDashboardSummaryApi = createHrDashboardSummaryApi({
  db,
  onRequest,
  withCors,
  getVerifiedSessionUser,
  getEffectivePortalRole,
  canViewAllEmployeeProfiles,
  canManageCases,
  canModerateSuggestions,
  setSharedSessionCookie,
  peopleCasesHelpers: peopleCasesApi.helpers,
});

exports.getHrDashboardSummary = hrDashboardSummaryApi.getHrDashboardSummary;

// GET → verify SharePoint connectivity and return the resolved folder path for an employee.
exports.getSharePointDisciplinaryPath = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canManageCases(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Cases manager access required.' });
      return;
    }

    const sharePointConfig = getSharePointConfig();
    if (!isSharePointConfigured(sharePointConfig)) {
      res.status(503).json({
        configured: false,
        error: 'SharePoint integration is not configured yet.',
      });
      return;
    }

    const employeeUid = toTrimmedString(req.query?.employeeUid);
    if (!employeeUid) {
      res.status(400).json({ error: 'employeeUid is required.' });
      return;
    }

    try {
      const employee = await getUserProfile(employeeUid);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const paths = resolveEmployeeSharePointPaths(employee);

      res.status(200).json({
        configured: true,
        site: 'https://countrylion.sharepoint.com/sites/HR',
        library: 'Employee Files',
        folderPath: paths.disciplinaryFolderPath,
        employeeFolderPath: paths.employeeFolderPath,
        folderName: paths.folderName,
        employeeRoot: paths.employeeRoot,
        isConfirmed: paths.isConfirmed,
        usesMappedFolder: paths.usesMappedFolder,
        employeeName: employee.fullName || '',
        isActive: employee.isActive !== false,
      });
    } catch (error) {
      console.error('getSharePointDisciplinaryPath failed', error);
      res.status(500).json({ error: error.message || 'Failed to resolve SharePoint path.' });
    }
  }),
);

// GET → browse SharePoint files/folders under an employee's mapped folder.
exports.getEmployeeSharePointDocuments = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canViewAllEmployeeProfiles(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Insufficient access.' });
      return;
    }

    const sharePointConfig = getSharePointConfig();
    if (!isSharePointConfigured(sharePointConfig)) {
      res.status(503).json({
        configured: false,
        error: 'SharePoint integration is not configured yet.',
      });
      return;
    }

    const employeeUid = toTrimmedString(req.query?.employeeUid);
    if (!employeeUid) {
      res.status(400).json({ error: 'employeeUid is required.' });
      return;
    }

    const relativePath = toTrimmedString(req.query?.path || req.query?.relativePath);

    try {
      const employee = await getUserProfile(employeeUid);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const result = await listEmployeeFolderContents(sharePointConfig, employee, { relativePath });

      res.status(200).json({
        configured: true,
        employeeName: employee.fullName || '',
        folderName: result.folderName,
        employeeRoot: result.employeeRoot,
        employeeFolderPath: result.employeeFolderPath,
        disciplinaryFolderPath: result.disciplinaryFolderPath,
        employeeFolderExists: Boolean(result.employeeFolderExists),
        currentPath: result.currentPath || result.employeeFolderPath,
        relativePath: result.relativePath || '',
        breadcrumbs: result.breadcrumbs || [],
        folders: result.folders || [],
        documents: result.documents || [],
        items: result.items || [],
        folderExists: Boolean(result.employeeFolderExists),
        isConfirmed: result.isConfirmed,
        usesMappedFolder: result.usesMappedFolder,
      });
    } catch (error) {
      console.error('getEmployeeSharePointDocuments failed', error);
      const status = error.status === 400 || error.status === 404 ? error.status : 500;
      res.status(status).json({ error: error.message || 'Failed to load SharePoint documents.' });
    }
  }),
);

// GET → suggest SharePoint employee folders that may match this profile name.
exports.getSharePointFolderSuggestions = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canViewAllEmployeeProfiles(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Insufficient access.' });
      return;
    }

    const sharePointConfig = getSharePointConfig();
    if (!isSharePointConfigured(sharePointConfig)) {
      res.status(503).json({
        configured: false,
        error: 'SharePoint integration is not configured yet.',
      });
      return;
    }

    const employeeUid = toTrimmedString(req.query?.employeeUid);
    if (!employeeUid) {
      res.status(400).json({ error: 'employeeUid is required.' });
      return;
    }

    try {
      const employee = await getUserProfile(employeeUid);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const paths = resolveEmployeeSharePointPaths(employee);
      const suggestions = await suggestEmployeeFolders(sharePointConfig, {
        fullName: employee.fullName || '',
        isActive: employee.isActive !== false,
      });

      res.status(200).json({
        employeeName: employee.fullName || '',
        currentFolderName: paths.folderName,
        currentEmployeeRoot: paths.employeeRoot,
        isConfirmed: paths.isConfirmed,
        usesMappedFolder: paths.usesMappedFolder,
        suggestions,
      });
    } catch (error) {
      console.error('getSharePointFolderSuggestions failed', error);
      res.status(500).json({ error: error.message || 'Failed to load SharePoint folder suggestions.' });
    }
  }),
);

// POST → confirm which SharePoint employee folder belongs to this profile.
exports.confirmSharePointFolderMapping = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canViewAllEmployeeProfiles(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Insufficient access.' });
      return;
    }

    const sharePointConfig = getSharePointConfig();
    if (!isSharePointConfigured(sharePointConfig)) {
      res.status(503).json({ error: 'SharePoint integration is not configured yet.' });
      return;
    }

    const employeeUid = toTrimmedString(req.body?.employeeUid);
    const folderName = toTrimmedString(req.body?.folderName);
    const employeeRoot = toTrimmedString(req.body?.employeeRoot);

    if (!employeeUid || !folderName || !employeeRoot) {
      res.status(400).json({ error: 'employeeUid, folderName, and employeeRoot are required.' });
      return;
    }

    if (!['Current Employees', 'Previous Employees'].includes(employeeRoot)) {
      res.status(400).json({ error: 'employeeRoot must be Current Employees or Previous Employees.' });
      return;
    }

    try {
      const employee = await getUserProfile(employeeUid);
      if (!employee) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const validated = await validateEmployeeFolder(sharePointConfig, {
        folderName,
        employeeRoot,
      });

      const now = admin.firestore.FieldValue.serverTimestamp();
      await db.collection('users').doc(employeeUid).set({
        sharePointFolderName: validated.folderName,
        sharePointEmployeeRoot: validated.employeeRoot,
        sharePointFolderConfirmedAt: now,
        sharePointFolderConfirmedByUid: session.profile.uid,
        updatedAt: now,
      }, { merge: true });

      const documents = await listEmployeeFolderContents(sharePointConfig, {
        ...employee,
        sharePointFolderName: validated.folderName,
        sharePointEmployeeRoot: validated.employeeRoot,
        sharePointFolderConfirmedAt: new Date(),
      });

      res.status(200).json({
        message: 'SharePoint folder mapping saved.',
        folderName: validated.folderName,
        employeeRoot: validated.employeeRoot,
        employeeFolderPath: validated.employeeFolderPath,
        disciplinaryFolderPath: validated.disciplinaryFolderPath,
        folderExists: Boolean(documents.employeeFolderExists),
        documents: documents.documents || [],
        folders: documents.folders || [],
        items: documents.items || [],
        currentPath: documents.currentPath || validated.employeeFolderPath,
        relativePath: documents.relativePath || '',
        breadcrumbs: documents.breadcrumbs || [],
      });
    } catch (error) {
      console.error('confirmSharePointFolderMapping failed', error);
      res.status(500).json({ error: error.message || 'Failed to save SharePoint folder mapping.' });
    }
  }),
);

/**
 * Resolve a playable day for Fun games.
 * Past days are practice-only (no leaderboard / streak writes).
 * Admins may optionally preview a limited window of future days (also practice-only).
 */
const FUN_DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const FUN_ARCHIVE_MAX_DAYS = 366;
const FUN_FUTURE_PREVIEW_MAX_DAYS = 60;

function resolvePlayableDayKey(requested, todayKey = getLondonDayKey(), options = {}) {
  const allowFuturePreview = Boolean(options.allowFuturePreview);
  const maxFutureDays = Number.isFinite(options.maxFutureDays)
    ? options.maxFutureDays
    : FUN_FUTURE_PREVIEW_MAX_DAYS;
  const sandbox = Boolean(options.sandbox);
  const raw = String(requested || '').trim();
  if (!raw || raw === todayKey) {
    return { dayKey: todayKey, practice: sandbox, todayKey, preview: false, sandbox };
  }
  if (!FUN_DAY_KEY_RE.test(raw)) {
    throw Object.assign(new Error('Invalid dayKey. Use YYYY-MM-DD.'), { status: 400 });
  }

  const todayMs = Date.parse(`${todayKey}T12:00:00Z`);
  const requestedMs = Date.parse(`${raw}T12:00:00Z`);
  if (!Number.isFinite(todayMs) || !Number.isFinite(requestedMs)) {
    throw Object.assign(new Error('Invalid dayKey.'), { status: 400 });
  }

  if (raw > todayKey) {
    if (!allowFuturePreview && !sandbox) {
      throw Object.assign(new Error('Cannot play future days.'), { status: 400 });
    }
    const futureDays = Math.round((requestedMs - todayMs) / 86400000);
    if (futureDays > maxFutureDays) {
      throw Object.assign(new Error(`Future preview is limited to ${maxFutureDays} days.`), { status: 400 });
    }
    return { dayKey: raw, practice: true, todayKey, preview: true, sandbox };
  }

  const diffDays = Math.round((todayMs - requestedMs) / 86400000);
  if (diffDays > FUN_ARCHIVE_MAX_DAYS) {
    throw Object.assign(new Error('That day is too far back to play.'), { status: 400 });
  }
  return { dayKey: raw, practice: true, todayKey, preview: false, sandbox };
}

function parseSandboxFlag(req) {
  const raw = req.query?.sandbox
    ?? req.body?.sandbox
    ?? req.query?.adminSandbox
    ?? req.body?.adminSandbox;
  return raw === true || raw === '1' || raw === 'true';
}

/** Soft-launch unlock (O×5 on Fun) — competitive play before STACK_WALK_LIVE_FROM. */
function parseStackWalkPreviewFlag(req) {
  const raw = req.query?.preview ?? req.body?.preview;
  return raw === true || raw === '1' || raw === 'true';
}

function isStackWalkSecretPreviewDay(dayKey) {
  const key = String(dayKey || '');
  return key >= STACK_WALK_PREVIEW_FROM && key < STACK_WALK_LIVE_FROM;
}

/**
 * Enforce weekday rotation for competitive play.
 * Sandbox / practice / admin preview skip the gate.
 * Soft GETs return a closed payload for weekends and sit-outs instead of throwing.
 */
async function enforceFunGameAccess(gameKey, { dayKey, practice, sandbox, preview }, { softWeekend = false } = {}) {
  const settings = await loadFunRotationSettings(db);
  if (sandbox || practice || preview) {
    return { closed: false, rotation: getFunRotationForDay(dayKey, settings) };
  }
  try {
    const result = assertFunGamePlayable(gameKey, dayKey, { adminBypass: false, settings });
    return { closed: false, rotation: result.rotation };
  } catch (error) {
    if (
      softWeekend
      && (error.code === 'fun_weekend' || error.code === 'fun_rotation')
    ) {
      return { closed: true, rotation: error.rotation || getFunRotationForDay(dayKey, settings), error };
    }
    throw error;
  }
}

function funAccessClosedPayload(dayKey, access) {
  const rotation = access.rotation || getFunRotationForDay(dayKey);
  const weekend = access.error?.code === 'fun_weekend' || rotation.closed;
  const sittingOut = access.error?.code === 'fun_rotation';
  return {
    dayKey,
    practice: true,
    weekend,
    sittingOut,
    rotation,
    message:
      access.error?.message
      || rotation.message
      || (weekend ? 'Fun games come back Monday.' : 'This game isn’t in today’s Fun rotation.'),
    puzzle: null,
    game: null,
    leaderboard: [],
  };
}

async function resolveTriviaQuestion(dayKey) {
  const custom = await findPublishedForDay(db, 'trivia', dayKey);
  if (custom) return triviaFromContent(custom, dayKey);
  return resolveBankQuestion(db, dayKey, admin.firestore.FieldValue);
}

async function resolveConnectionsPuzzle(dayKey) {
  const custom = await findPublishedForDay(db, 'connections', dayKey);
  if (custom) return connectionsFromContent(custom, dayKey, CONNECTIONS_DIFFICULTIES);
  return getConnectionsPuzzleForDay(dayKey);
}

async function resolveSokobanPuzzle(dayKey) {
  const custom = await findPublishedForDay(db, 'sokoban', dayKey);
  if (custom) return sokobanFromContent(custom, dayKey);
  return getSokobanPuzzleForDay(dayKey);
}

function triviaAnswerIsSubmitted(data) {
  if (!data || typeof data !== 'object') return false;
  return Number.isInteger(data.selectedIndex) && data.selectedIndex >= 0 && data.selectedIndex <= 3;
}

function serializeTriviaMyAnswer(data) {
  if (!data || !triviaAnswerIsSubmitted(data)) return null;
  return {
    selectedIndex: data.selectedIndex,
    correct: Boolean(data.correct),
    answeredAt: data.answeredAt?.toDate?.()?.toISOString?.() || data.answeredAt || null,
    revealedAt: data.revealedAt?.toDate?.()?.toISOString?.() || data.revealedAt || null,
    elapsedMs: Number.isFinite(Number(data.elapsedMs)) ? Math.max(0, Math.floor(Number(data.elapsedMs))) : null,
  };
}

async function buildTriviaLeaderboard(dayKey) {
  const snap = await db
    .collection('trivia_answers')
    .where('dayKey', '==', dayKey)
    .limit(FUN_LEADERBOARD_LIMIT)
    .get();

  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    const submitted = triviaAnswerIsSubmitted(data);
    return {
      uid: data.uid || doc.id.split('_').slice(1).join('_') || doc.id,
      fullName: data.fullName || 'Colleague',
      correct: submitted ? Boolean(data.correct) : false,
      answeredAt: data.answeredAt?.toDate?.()?.toISOString?.() || null,
      elapsedMs: submitted && Number.isFinite(Number(data.elapsedMs))
        ? Math.max(0, Math.floor(Number(data.elapsedMs)))
        : null,
    };
  }).filter((row) => row.answeredAt);

  const wins = rows.filter((row) => row.correct);
  const fails = rows.filter((row) => !row.correct);

  const sortByElapsed = (a, b) => {
    const aElapsed = typeof a.elapsedMs === 'number' ? a.elapsedMs : null;
    const bElapsed = typeof b.elapsedMs === 'number' ? b.elapsedMs : null;
    if (aElapsed != null && bElapsed != null) return aElapsed - bElapsed;
    if (aElapsed != null) return -1;
    if (bElapsed != null) return 1;
    const aTime = a.answeredAt ? new Date(a.answeredAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.answeredAt ? new Date(b.answeredAt).getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  };

  wins.sort(sortByElapsed);
  fails.sort(sortByElapsed);

  assignJointRanks(wins, (a, b) => {
    if (typeof a.elapsedMs === 'number' && typeof b.elapsedMs === 'number') {
      return a.elapsedMs === b.elapsedMs;
    }
    const aSec = a.answeredAt ? Math.floor(new Date(a.answeredAt).getTime() / 1000) : -1;
    const bSec = b.answeredAt ? Math.floor(new Date(b.answeredAt).getTime() / 1000) : -2;
    return aSec === bSec;
  });
  fails.forEach((row) => {
    row.rank = null;
    row.joint = false;
    row.medal = null;
    row.failed = true;
    row.rankLabel = '💩';
  });

  return [...wins, ...fails].map((row) => ({
    rank: row.rank,
    joint: Boolean(row.joint),
    medal: row.medal || null,
    failed: Boolean(row.failed),
    rankLabel: row.rankLabel || (row.rank ? ordinal(row.rank) : '💩'),
    uid: row.uid,
    fullName: row.fullName,
    correct: row.correct,
    answeredAt: row.answeredAt,
    elapsedMs: row.elapsedMs,
    resultLabel: row.correct
      ? (typeof row.elapsedMs === 'number' ? formatTriviaElapsed(row.elapsedMs) : 'Correct')
      : '💩 Wrong',
  }));
}

// GET → today's trivia question, whether the user has answered, and today's leaderboard.
exports.getDailyTrivia = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLondonDayKey();
      const sandbox = parseSandboxFlag(req);
      const isAdmin = canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox: sandbox && isAdmin,
        allowFuturePreview: sandbox && isAdmin,
      });
      const access = await enforceFunGameAccess('trivia', {
        dayKey,
        practice,
        sandbox: sandbox && isAdmin,
      }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          question: null,
          answered: false,
          myAnswer: null,
          achievements: serializeAchievements(
            await loadFunStreaks(db, session.profile.uid, {
              todayKey,
              fullName: session.profile.fullName || session.profile.email || '',
              email: session.profile.email || '',
              FieldValue: admin.firestore.FieldValue,
            }),
            todayKey,
          ),
        });
        return;
      }

      const question = await resolveTriviaQuestion(dayKey);
      const leaderboard = practice ? [] : await buildTriviaLeaderboard(dayKey);

      let answered = false;
      let revealed = false;
      let revealedAt = null;
      let myAnswer = null;
      if (!practice) {
        const answerId = `${dayKey}_${session.profile.uid}`;
        const answerSnap = await db.collection('trivia_answers').doc(answerId).get();
        const answerData = answerSnap.exists ? answerSnap.data() || {} : null;
        answered = triviaAnswerIsSubmitted(answerData);
        revealed = answered || Boolean(answerData?.revealedAt);
        revealedAt = answerData?.revealedAt?.toDate?.()?.toISOString?.() || null;
        myAnswer = serializeTriviaMyAnswer(answerData);
      }

      const streaks = await loadFunStreaks(db, session.profile.uid, {
        todayKey,
        fullName: session.profile.fullName || session.profile.email || '',
        email: session.profile.email || '',
        FieldValue: admin.firestore.FieldValue,
      });
      res.status(200).json({
        dayKey,
        practice,
        weekend: false,
        rotation: access.rotation,
        question: (practice || revealed || answered) ? publicQuestion(question) : hiddenQuestion(question),
        revealed: practice ? false : revealed,
        revealedAt: practice ? null : revealedAt,
        answered,
        myAnswer,
        correctIndex: answered ? question.correctIndex : null,
        leaderboard: practice ? [] : leaderboard,
        totalCorrect: practice ? 0 : leaderboard.filter((r) => r.correct).length,
        totalFailed: practice ? 0 : leaderboard.filter((r) => !r.correct).length,
        achievements: serializeAchievements(streaks, todayKey),
      });
    } catch (error) {
      console.error('getDailyTrivia failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load daily trivia.' });
    }
  }),
);

// POST { selectedIndex } → submit today's trivia answer (one attempt per day).
exports.submitTriviaAnswer = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const selectedIndex = Number(req.body?.selectedIndex);
    if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
      res.status(400).json({ error: 'selectedIndex must be 0–3.' });
      return;
    }

    try {
      const todayKey = getLondonDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('trivia', { dayKey, practice, sandbox });
      const question = await resolveTriviaQuestion(dayKey);

      // Past-day practice: grade only — never write leaderboard/streak data.
      if (practice) {
        const correct = selectedIndex === question.correctIndex;
        res.status(200).json({
          alreadyAnswered: false,
          dayKey,
          practice: true,
          question: publicQuestion(question),
          correctIndex: question.correctIndex,
          myAnswer: {
            selectedIndex,
            correct,
            answeredAt: new Date().toISOString(),
          },
          leaderboard: [],
          totalCorrect: 0,
          achievements: null,
        });
        return;
      }

      const answerId = `${dayKey}_${session.profile.uid}`;
      const answerRef = db.collection('trivia_answers').doc(answerId);
      const existing = await answerRef.get();

      if (existing.exists && triviaAnswerIsSubmitted(existing.data() || {})) {
        const data = existing.data() || {};
        const leaderboard = await buildTriviaLeaderboard(dayKey);
        res.status(200).json({
          alreadyAnswered: true,
          dayKey,
          practice: false,
          revealed: true,
          question: publicQuestion(question),
          correctIndex: question.correctIndex,
          myAnswer: serializeTriviaMyAnswer(data),
          leaderboard,
          totalCorrect: leaderboard.filter((r) => r.correct).length,
          totalFailed: leaderboard.filter((r) => !r.correct).length,
        });
        return;
      }

      const existingData = existing.exists ? existing.data() || {} : {};
      const revealedAtRaw = existingData.revealedAt;
      if (!revealedAtRaw) {
        res.status(409).json({
          error: 'Reveal the question and start the timer first.',
          needReveal: true,
        });
        return;
      }

      const revealedAtDate = revealedAtRaw.toDate ? revealedAtRaw.toDate() : new Date(revealedAtRaw);
      const answeredNow = new Date();
      const elapsedMs = Math.max(0, answeredNow.getTime() - revealedAtDate.getTime());

      const correct = selectedIndex === question.correctIndex;
      const answeredAt = admin.firestore.FieldValue.serverTimestamp();
      await answerRef.set({
        dayKey,
        questionId: question.questionId,
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        selectedIndex,
        correct,
        elapsedMs,
        answeredAt,
        createdAt: existingData.createdAt || answeredAt,
      }, { merge: true });

      let achievements = null;
      if (correct) {
        await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || 'Colleague',
          email: session.profile.email || '',
          gameKey: 'trivia',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
      } else {
        await recordFunStreakFail(db, {
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || 'Colleague',
          email: session.profile.email || '',
          gameKey: 'trivia',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
      }
      {
        const streaks = await loadFunStreaks(db, session.profile.uid, {
          todayKey,
          fullName: session.profile.fullName || session.profile.email || '',
          email: session.profile.email || '',
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements(streaks, todayKey);
      }

      const leaderboard = await buildTriviaLeaderboard(dayKey);
      res.status(201).json({
        alreadyAnswered: false,
        dayKey,
        practice: false,
        revealed: true,
        question: publicQuestion(question),
        correctIndex: question.correctIndex,
        myAnswer: {
          selectedIndex,
          correct,
          answeredAt: answeredNow.toISOString(),
          revealedAt: revealedAtDate.toISOString(),
          elapsedMs,
        },
        leaderboard,
        totalCorrect: leaderboard.filter((r) => r.correct).length,
        totalFailed: leaderboard.filter((r) => !r.correct).length,
        achievements,
      });
    } catch (error) {
      console.error('submitTriviaAnswer failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit trivia answer.' });
    }
  }),
);

// POST { dayKey? } → reveal today's trivia question and start the answer timer.
exports.startTriviaRound = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLondonDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('trivia', { dayKey, practice, sandbox });

      if (practice) {
        res.status(200).json({
          practice: true,
          dayKey,
          revealed: true,
          revealedAt: new Date().toISOString(),
        });
        return;
      }

      const question = await resolveTriviaQuestion(dayKey);
      const answerId = `${dayKey}_${session.profile.uid}`;
      const answerRef = db.collection('trivia_answers').doc(answerId);
      const existing = await answerRef.get();
      const existingData = existing.exists ? existing.data() || {} : null;

      if (existingData && triviaAnswerIsSubmitted(existingData)) {
        res.status(200).json({
          alreadyAnswered: true,
          dayKey,
          revealed: true,
          revealedAt: existingData.revealedAt?.toDate?.()?.toISOString?.() || null,
          question: publicQuestion(question),
        });
        return;
      }

      if (existingData?.revealedAt) {
        res.status(200).json({
          dayKey,
          revealed: true,
          revealedAt: existingData.revealedAt?.toDate?.()?.toISOString?.() || null,
          question: publicQuestion(question),
        });
        return;
      }

      const revealedAt = admin.firestore.FieldValue.serverTimestamp();
      await answerRef.set({
        dayKey,
        questionId: question.questionId,
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        revealedAt,
        createdAt: revealedAt,
      }, { merge: true });

      const snap = await answerRef.get();
      const data = snap.data() || {};
      res.status(201).json({
        dayKey,
        revealed: true,
        revealedAt: data.revealedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
        question: publicQuestion(question),
      });
    } catch (error) {
      console.error('startTriviaRound failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to start trivia round.' });
    }
  }),
);

const SUGGESTION_STATUSES = new Set(['new', 'reviewing', 'done']);
const SUGGESTION_CATEGORIES = new Set(['portal', 'workplace', 'training', 'other']);

function canModerateSuggestions(profile) {
  // Master admins and HR managers/admins can see the private inbox.
  return canManagePortalAccess(profile)
    || canViewAllEmployeeProfiles(profile, getEffectivePortalRole);
}

function serializeSuggestion(doc) {
  const data = doc.data() || {};
  return {
    id: doc.id,
    title: data.title || '',
    body: data.body || '',
    category: data.category || 'other',
    status: data.status || 'new',
    adminNote: data.adminNote || '',
    authorUid: data.authorUid || '',
    authorName: data.authorName || 'Colleague',
    authorEmail: data.authorEmail || '',
    createdAt: data.createdAt?.toDate?.()?.toISOString?.() || null,
    updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || null,
    statusUpdatedByName: data.statusUpdatedByName || '',
  };
}

// GET → suggestion inbox (admins / managers). Non-moderators get an empty private response.
exports.getSuggestions = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const canModerate = canModerateSuggestions(session.profile);
      if (!canModerate) {
        res.status(200).json({
          suggestions: [],
          canModerate: false,
          newCount: 0,
        });
        return;
      }

      const snap = await db.collection('suggestions').orderBy('createdAt', 'desc').limit(150).get();
      const suggestions = snap.docs.map(serializeSuggestion);
      const newCount = suggestions.filter((item) => item.status === 'new').length;
      res.status(200).json({
        suggestions,
        canModerate: true,
        newCount,
      });
    } catch (error) {
      console.error('getSuggestions failed', error);
      res.status(500).json({ error: 'Failed to load suggestions.' });
    }
  }),
);

// GET → lightweight badge for Suggestions tab (admins / managers).
exports.getSuggestionBadge = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const canModerate = canModerateSuggestions(session.profile);
      if (!canModerate) {
        res.status(200).json({ canModerate: false, newCount: 0, latestId: null });
        return;
      }

      const snap = await db.collection('suggestions')
        .where('status', '==', 'new')
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get();

      res.status(200).json({
        canModerate: true,
        newCount: snap.size,
        latestId: snap.empty ? null : snap.docs[0].id,
        latestTitle: snap.empty ? null : (snap.docs[0].data()?.title || 'New suggestion'),
      });
    } catch (error) {
      // Fallback if composite index is missing: count without orderBy.
      try {
        const canModerate = canModerateSuggestions(session.profile);
        if (!canModerate) {
          res.status(200).json({ canModerate: false, newCount: 0, latestId: null });
          return;
        }
        const snap = await db.collection('suggestions').where('status', '==', 'new').limit(50).get();
        res.status(200).json({
          canModerate: true,
          newCount: snap.size,
          latestId: snap.empty ? null : snap.docs[0].id,
          latestTitle: snap.empty ? null : (snap.docs[0].data()?.title || 'New suggestion'),
        });
      } catch (fallbackError) {
        console.error('getSuggestionBadge failed', error, fallbackError);
        res.status(500).json({ error: 'Failed to load suggestion badge.' });
      }
    }
  }),
);

// POST { title, body, category } → create a suggestion.
exports.createSuggestion = onRequest(
  {
    region: 'europe-west2',
    secrets: [gmailUser, gmailPass],
  },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    const category = String(req.body?.category || 'other').trim();

    if (title.length < 3 || title.length > 120) {
      res.status(400).json({ error: 'Title must be 3–120 characters.' });
      return;
    }
    if (body.length < 5 || body.length > 1000) {
      res.status(400).json({ error: 'Details must be 5–1000 characters.' });
      return;
    }
    if (!SUGGESTION_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Invalid category.' });
      return;
    }

    try {
      const now = admin.firestore.FieldValue.serverTimestamp();
      const authorName = session.profile.fullName || session.profile.email || 'Colleague';
      const authorEmail = session.profile.email || '';
      const ref = await db.collection('suggestions').add({
        title,
        body,
        category,
        status: 'new',
        adminNote: '',
        authorUid: session.profile.uid,
        authorName,
        authorEmail,
        createdAt: now,
        updatedAt: now,
        statusUpdatedByUid: '',
        statusUpdatedByName: '',
      });
      const snap = await ref.get();

      // Best-effort email alert — never fail the submission if mail breaks.
      try {
        const nodemailer = require('nodemailer');
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: {
            user: gmailUser.value(),
            pass: gmailPass.value(),
          },
        });
        const portalUrl = 'https://employee.countrylion.co.uk/dashboard/profile';
        await transporter.sendMail({
          from: `"Country Lion Portal" <${gmailUser.value()}>`,
          to: hrNotificationEmail.value(),
          subject: `New suggestion: ${title}`,
          text: [
            'A new suggestion was submitted in the Employee Portal.',
            '',
            `From: ${authorName}${authorEmail ? ` (${authorEmail})` : ''}`,
            `Category: ${category}`,
            `Title: ${title}`,
            '',
            body,
            '',
            `Open Suggestions: ${portalUrl}`,
          ].join('\n'),
          html: `
            <p>A new suggestion was submitted in the Employee Portal.</p>
            <p><strong>From:</strong> ${authorName}${authorEmail ? ` (${authorEmail})` : ''}<br/>
            <strong>Category:</strong> ${category}<br/>
            <strong>Title:</strong> ${title}</p>
            <p>${String(body).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>
            <p><a href="${portalUrl}">Open Suggestions in Employee Portal</a></p>
          `,
        });
      } catch (mailError) {
        console.warn('createSuggestion email alert failed', mailError?.message || mailError);
      }

      let coinsAwarded = [];
      try {
        const dayKey = getLondonDayKey();
        const weekKey = getLondonWeekKey(dayKey);
        const result = await awardCoins(db, {
          uid: session.profile.uid,
          amount: COIN_AMOUNTS.suggestion,
          reason: 'suggestion',
          idempotencyKey: `suggestion:${weekKey}:${session.profile.uid}`,
          FieldValue: admin.firestore.FieldValue,
          fullName: authorName,
          meta: { refType: 'suggestion', refId: ref.id, dayKey },
        });
        const award = toCoinAward(result);
        if (award) coinsAwarded = [award];
      } catch (coinError) {
        console.warn('createSuggestion coin award failed', coinError?.message || coinError);
      }

      res.status(201).json(withCoinAwards({ suggestion: serializeSuggestion(snap) }, coinsAwarded));
    } catch (error) {
      console.error('createSuggestion failed', error);
      res.status(500).json({ error: 'Failed to create suggestion.' });
    }
  }),
);

// GET → lightweight colleague list for kudos recipient picker (active users only).
exports.listColleagueDirectory = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canIssueKudos(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Only managers and admins can browse colleagues for kudos.' });
      return;
    }

    try {
      const snapshot = await db.collection('users').get();
      const colleagues = snapshot.docs
        .map((doc) => {
          const data = doc.data() || {};
          if (data.isActive === false) return null;
          if (doc.id === session.profile.uid) return null;
          const fullName = String(data.fullName || '').trim();
          if (!fullName) return null;
          return {
            uid: doc.id,
            fullName,
            department: data.employeeProfile?.department || data.department || '',
            jobRole: data.employeeProfile?.jobRole || data.jobRole || '',
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.fullName.localeCompare(b.fullName));

      res.status(200).json({ colleagues });
    } catch (error) {
      console.error('listColleagueDirectory failed', error);
      res.status(500).json({ error: 'Failed to load colleagues.' });
    }
  }),
);

// GET → my kudos received/sent today + badge catalogue.
exports.getMyKudos = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const dayKey = getLondonDayKey();
      const issuer = canIssueKudos(session.profile, getEffectivePortalRole);
      const [received, sent, history, gifs] = await Promise.all([
        loadKudosForRecipient(db, session.profile.uid, dayKey),
        issuer ? loadKudosSentBy(db, session.profile.uid, dayKey) : Promise.resolve([]),
        loadKudosHistoryForRecipient(db, session.profile.uid, { limit: 40 }),
        issuer ? loadKudosGifLibrary(db, { limit: 60 }) : Promise.resolve([]),
      ]);
      res.status(200).json({
        dayKey,
        canIssue: issuer,
        badges: listBadgeTypes(),
        received,
        sent,
        history,
        gifs,
        remainingToday: issuer ? Math.max(0, MAX_KUDOS_PER_DAY - sent.length) : 0,
      });
    } catch (error) {
      console.error('getMyKudos failed', error);
      res.status(500).json({ error: 'Failed to load kudos.' });
    }
  }),
);

// POST { toUid | toUids, badgeType, message, gifBase64?, gifMimeType?, gifUrl? }
// → send kudos to one or more colleagues (visible on recipient profiles today).
// gifUrl reuses a GIF already in the shared manager library (kudos_gifs).
exports.sendKudos = onRequest(
  {
    region: 'europe-west2',
    memory: '512MiB',
    timeoutSeconds: 60,
  },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canIssueKudos(session.profile, getEffectivePortalRole)) {
      res.status(403).json({ error: 'Only managers and admins can issue kudos.' });
      return;
    }

    const toUids = normalizeRecipientUids(req.body || {});
    const badgeType = String(req.body?.badgeType || '').trim();
    const message = normalizeMessage(req.body?.message);
    const reusedGifUrl = String(req.body?.gifUrl || '').trim();

    if (!toUids.length) {
      res.status(400).json({ error: 'Please choose at least one colleague.' });
      return;
    }
    if (toUids.length > MAX_KUDOS_RECIPIENTS_PER_SEND) {
      res.status(400).json({
        error: `You can send to at most ${MAX_KUDOS_RECIPIENTS_PER_SEND} colleagues at once.`,
      });
      return;
    }
    if (toUids.includes(session.profile.uid)) {
      res.status(400).json({ error: 'You cannot send kudos to yourself.' });
      return;
    }
    if (!isValidBadgeType(badgeType)) {
      res.status(400).json({ error: 'Please choose a valid badge.' });
      return;
    }
    if (message.length < 3 || message.length > MAX_MESSAGE_LENGTH) {
      res.status(400).json({ error: `Message must be 3–${MAX_MESSAGE_LENGTH} characters.` });
      return;
    }

    let gifPayload = null;
    try {
      if (req.body?.gifBase64 || req.body?.contentBase64) {
        gifPayload = decodeGifPayload(
          req.body.gifBase64 || req.body.contentBase64,
          req.body.gifMimeType || req.body.mimeType || 'image/gif',
        );
      }
    } catch (error) {
      res.status(error.status || 400).json({ error: error.message || 'Invalid GIF.' });
      return;
    }

    if (gifPayload && reusedGifUrl) {
      res.status(400).json({ error: 'Choose either a new GIF upload or a library GIF, not both.' });
      return;
    }

    try {
      const dayKey = getLondonDayKey();
      const sentToday = await countKudosSentToday(db, session.profile.uid, dayKey);
      const remaining = Math.max(0, MAX_KUDOS_PER_DAY - sentToday);
      if (toUids.length > remaining) {
        res.status(429).json({
          error: remaining <= 0
            ? `You can send up to ${MAX_KUDOS_PER_DAY} kudos per day.`
            : `You only have ${remaining} kudos left today, but selected ${toUids.length}.`,
        });
        return;
      }

      const recipients = [];
      for (const toUid of toUids) {
        const recipient = await getUserProfile(toUid);
        if (!recipient || recipient.isActive === false) {
          res.status(404).json({ error: 'One or more selected colleagues were not found.' });
          return;
        }
        recipients.push({
          toUid,
          toName: recipient.fullName || recipient.email || 'Colleague',
        });
      }

      const fromName = session.profile.fullName || session.profile.email || 'Colleague';
      let gifUrl = null;

      if (reusedGifUrl) {
        const libraryGif = await findKudosGifByUrl(db, reusedGifUrl);
        if (!libraryGif?.url) {
          res.status(400).json({ error: 'That GIF is not in the shared library. Upload it again or pick another.' });
          return;
        }
        gifUrl = libraryGif.url;
      } else if (gifPayload) {
        const bucket = admin.storage().bucket();
        const token = crypto.randomUUID();
        const objectPath = `kudos/${dayKey}/${session.profile.uid}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.gif`;
        const file = bucket.file(objectPath);
        await file.save(gifPayload.buffer, {
          resumable: false,
          metadata: {
            contentType: gifPayload.mimeType,
            metadata: {
              firebaseStorageDownloadTokens: token,
              fromUid: session.profile.uid,
              dayKey,
            },
          },
        });
        gifUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(objectPath)}?alt=media&token=${token}`;
        await saveKudosGifToLibrary(db, {
          url: gifUrl,
          storagePath: objectPath,
          fileName: 'kudos.gif',
          uploadedByUid: session.profile.uid,
          uploadedByName: fromName,
          FieldValue: admin.firestore.FieldValue,
        });
      }

      const now = admin.firestore.FieldValue.serverTimestamp();
      const batch = db.batch();
      const refs = recipients.map(() => db.collection('kudos').doc());
      refs.forEach((ref, index) => {
        const recipient = recipients[index];
        batch.set(ref, {
          fromUid: session.profile.uid,
          fromName,
          toUid: recipient.toUid,
          toName: recipient.toName,
          badgeType,
          message,
          gifUrl: gifUrl || null,
          dayKey,
          createdAt: now,
        });
      });
      await batch.commit();

      const FieldValue = admin.firestore.FieldValue;
      const coinsAwarded = [];
      // Coin reward capped once per London day for send + receive (not per kudos doc).
      try {
        const sendResult = await awardCoins(db, {
          uid: session.profile.uid,
          amount: COIN_AMOUNTS.kudos_send,
          reason: 'kudos_send',
          idempotencyKey: `kudos_send:${dayKey}:${session.profile.uid}`,
          FieldValue,
          fullName: fromName,
          meta: { refType: 'kudos', dayKey },
        });
        const sendAward = toCoinAward(sendResult);
        if (sendAward) coinsAwarded.push(sendAward);

        for (const recipient of recipients) {
          await awardCoins(db, {
            uid: recipient.toUid,
            amount: COIN_AMOUNTS.kudos_receive,
            reason: 'kudos_receive',
            idempotencyKey: `kudos_receive:${dayKey}:${recipient.toUid}`,
            FieldValue,
            fullName: recipient.toName,
            meta: { refType: 'kudos', dayKey },
          });
        }
      } catch (coinError) {
        console.warn('sendKudos coin award failed', coinError?.message || coinError);
      }

      const snaps = await Promise.all(refs.map((ref) => ref.get()));
      const kudosList = snaps.map(serializeKudos);
      res.status(201).json(withCoinAwards({
        kudos: kudosList.length === 1 ? kudosList[0] : kudosList,
        sent: kudosList,
        remainingToday: Math.max(0, MAX_KUDOS_PER_DAY - sentToday - kudosList.length),
      }, coinsAwarded));
    } catch (error) {
      console.error('sendKudos failed', error);
      const messageText = String(error?.message || '');
      if (/bucket|storage/i.test(messageText)) {
        res.status(500).json({
          error: 'GIF storage is not available right now. Try again without a GIF, or ask an admin to enable Firebase Storage.',
        });
        return;
      }
      res.status(500).json({ error: 'Failed to send kudos.' });
    }
  }),
);

// POST { id, status, adminNote? } → HR/admin status updates.
exports.updateSuggestionStatus = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canModerateSuggestions(session.profile)) {
      res.status(403).json({ error: 'Insufficient access to update suggestions.' });
      return;
    }

    const id = String(req.body?.id || '').trim();
    const status = String(req.body?.status || '').trim();
    const adminNote = typeof req.body?.adminNote === 'string'
      ? req.body.adminNote.trim().slice(0, 500)
      : undefined;

    if (!id) {
      res.status(400).json({ error: 'id is required.' });
      return;
    }
    if (!SUGGESTION_STATUSES.has(status)) {
      res.status(400).json({ error: 'status must be new, reviewing, or done.' });
      return;
    }

    try {
      const ref = db.collection('suggestions').doc(id);
      const existing = await ref.get();
      if (!existing.exists) {
        res.status(404).json({ error: 'Suggestion not found.' });
        return;
      }

      const patch = {
        status,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        statusUpdatedByUid: session.profile.uid,
        statusUpdatedByName: session.profile.fullName || session.profile.email || 'Admin',
      };
      if (adminNote !== undefined) patch.adminNote = adminNote;

      await ref.update(patch);
      const snap = await ref.get();
      res.status(200).json({ suggestion: serializeSuggestion(snap) });
    } catch (error) {
      console.error('updateSuggestionStatus failed', error);
      res.status(500).json({ error: 'Failed to update suggestion.' });
    }
  }),
);

function encodeWordleEvaluation(evaluation) {
  return Array.isArray(evaluation) ? evaluation.join(',') : String(evaluation || '');
}

function countLeaderboardRows(rows, status) {
  return (rows || []).filter((row) => row.status === status).length;
}

const SOKOBAN_ASSIST_CAP_START_DAY = '2026-07-31';
const SOKOBAN_MAX_ASSISTS = 5;

/** From this day onward, resets and undos are each capped (same limit). */
function getSokobanAssistLimit(dayKey) {
  return String(dayKey || '') >= SOKOBAN_ASSIST_CAP_START_DAY ? SOKOBAN_MAX_ASSISTS : null;
}

function decodeWordleEvaluation(value) {
  if (Array.isArray(value)) {
    // Legacy / in-memory array form
    if (value.length && typeof value[0] === 'string' && !value[0].includes(',')) {
      return value;
    }
  }
  return String(value || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function serializeWordleGame(data = {}, { includeAnswer = false, answer = '' } = {}) {
  const status = data.status || 'in_progress';
  const finished = status === 'won' || status === 'lost';
  const evaluations = Array.isArray(data.evaluations)
    ? data.evaluations.map(decodeWordleEvaluation)
    : [];
  return {
    dayKey: data.dayKey || '',
    guesses: Array.isArray(data.guesses) ? data.guesses : [],
    evaluations,
    status,
    maxGuesses: MAX_GUESSES,
    guessCount: Array.isArray(data.guesses) ? data.guesses.length : 0,
    answer: includeAnswer && finished ? answer || data.answer || null : null,
    failReason: data.failReason || null,
    completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
  };
}

function isWordleSuspectProfile(profile = {}) {
  return profile?.funFlags?.wordleSuspect === true;
}

function isToolboxPunishedProfile(profile = {}) {
  return profile?.funFlags?.toolboxPunished === true;
}

async function listWordleSuspectRecords() {
  const snap = await db.collection('fun_wordle_suspects').limit(200).get().catch(() => ({ docs: [] }));
  return snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      email: data.email || '',
      markedAt: data.markedAt?.toDate?.()?.toISOString?.() || data.markedAt || null,
      markedByUid: data.markedByUid || '',
      markedByName: data.markedByName || '',
    };
  }).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
}

async function listToolboxPunishmentRecords() {
  const snap = await db.collection('fun_toolbox_punishments').limit(200).get().catch(() => ({ docs: [] }));
  return snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      email: data.email || '',
      markedAt: data.markedAt?.toDate?.()?.toISOString?.() || data.markedAt || null,
      markedByUid: data.markedByUid || '',
      markedByName: data.markedByName || '',
    };
  }).sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)));
}

async function listWordleSuspectUids() {
  const records = await listWordleSuspectRecords();
  return records.map((row) => row.uid).filter(Boolean);
}

/**
 * Resolve the answer this player should be scored against.
 * Suspects get a trap word; lock it onto the game doc once play starts.
 */
function resolveWordlePlayAnswer({ dayKey, uid, profile, existingGame = null, practice = false, sandbox = false }) {
  const realAnswer = getAnswerForDay(dayKey);
  if (practice || sandbox) {
    return {
      answer: realAnswer,
      realAnswer,
      isSuspect: false,
      isTrapGame: false,
    };
  }
  if (existingGame?.effectiveAnswer && String(existingGame.effectiveAnswer).length === 5) {
    const locked = normalizeWord(existingGame.effectiveAnswer);
    return {
      answer: locked,
      realAnswer,
      isSuspect: Boolean(existingGame.isSuspectGame),
      isTrapGame: Boolean(existingGame.isSuspectGame) || locked !== realAnswer,
    };
  }
  // Already started against the public word before trap locking existed / before flagging.
  const priorGuesses = Array.isArray(existingGame?.guesses) ? existingGame.guesses.length : 0;
  if (priorGuesses > 0) {
    return {
      answer: realAnswer,
      realAnswer,
      isSuspect: false,
      isTrapGame: false,
    };
  }
  const isSuspect = isWordleSuspectProfile(profile);
  if (!isSuspect) {
    return {
      answer: realAnswer,
      realAnswer,
      isSuspect: false,
      isTrapGame: false,
    };
  }
  const trapAnswer = getTrapAnswerForDay(dayKey, uid);
  return {
    answer: trapAnswer,
    realAnswer,
    isSuspect: true,
    isTrapGame: true,
  };
}

async function buildWordleForbiddenGuesses(dayKey, uid, realAnswer) {
  const forbidden = new Set([normalizeWord(realAnswer)]);
  const suspectUids = await listWordleSuspectUids();
  for (const otherUid of suspectUids) {
    if (!otherUid || otherUid === uid) continue;
    forbidden.add(getTrapAnswerForDay(dayKey, otherUid));
  }
  return forbidden;
}

async function buildWordleLeaderboard(dayKey) {
  const snap = await db
    .collection('wordle_games')
    .where('dayKey', '==', dayKey)
    .limit(FUN_LEADERBOARD_LIMIT)
    .get();

  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'in_progress',
      guessCount: Array.isArray(data.guesses) ? data.guesses.length : data.guessCount || 6,
      failReason: data.failReason || null,
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
      updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won' || row.status === 'lost');

  const wins = rows.filter((row) => row.status === 'won');
  const fails = rows.filter((row) => row.status === 'lost');

  wins.sort((a, b) => {
    if (a.guessCount !== b.guessCount) return a.guessCount - b.guessCount;
    const aTime = a.completedAt
      ? new Date(a.completedAt).getTime()
      : (a.updatedAt ? new Date(a.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    const bTime = b.completedAt
      ? new Date(b.completedAt).getTime()
      : (b.updatedAt ? new Date(b.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    return aTime - bTime;
  });
  fails.sort((a, b) => {
    const aTime = a.completedAt
      ? new Date(a.completedAt).getTime()
      : (a.updatedAt ? new Date(a.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    const bTime = b.completedAt
      ? new Date(b.completedAt).getTime()
      : (b.updatedAt ? new Date(b.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    return aTime - bTime;
  });

  assignJointRanks(wins, (a, b) => a.guessCount === b.guessCount);
  fails.forEach((row) => {
    row.rank = null;
    row.joint = false;
    row.medal = null;
    row.failed = true;
    row.rankLabel = '💩';
  });

  return [...wins, ...fails].map((row) => ({
    rank: row.rank,
    joint: Boolean(row.joint),
    medal: row.medal || null,
    failed: Boolean(row.failed),
    rankLabel: row.rankLabel || (row.rank ? ordinal(row.rank) : '💩'),
    uid: row.uid,
    fullName: row.fullName,
    status: row.status,
    guessCount: row.guessCount,
    failReason: row.failReason || null,
    completedAt: row.completedAt,
    resultLabel: row.status === 'won'
      ? `${row.guessCount}/6`
      : (row.failReason === 'cheat_caught' ? '💩 Caught' : '💩 Failed'),
  }));
}

// GET → today's Wordle state + solvers leaderboard.
exports.getDailyWordle = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getWordleDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const access = await enforceFunGameAccess('wordle', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          totalSolved: 0,
          totalFailed: 0,
        });
        return;
      }
      const leaderboard = practice ? [] : await buildWordleLeaderboard(dayKey);

      let data = {
        dayKey,
        guesses: [],
        evaluations: [],
        status: 'in_progress',
      };

      if (!practice) {
        const gameId = `${dayKey}_${session.profile.uid}`;
        const snap = await db.collection('wordle_games').doc(gameId).get();
        if (snap.exists) data = snap.data();
      }

      const play = resolveWordlePlayAnswer({
        dayKey,
        uid: session.profile.uid,
        profile: session.profile,
        existingGame: data,
        practice,
        sandbox,
      });

      res.status(200).json({
        practice,
        weekend: false,
        rotation: access.rotation,
        game: serializeWordleGame(data, { includeAnswer: true, answer: play.answer }),
        leaderboard,
        totalSolved: countLeaderboardRows(leaderboard, 'won'),
        totalFailed: countLeaderboardRows(leaderboard, 'lost'),
      });
    } catch (error) {
      console.error('getDailyWordle failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load daily Wordle.' });
    }
  }),
);

// POST { guess } → submit a Wordle guess for today.
exports.submitWordleGuess = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const guess = normalizeWord(req.body?.guess);
    if (!isValidGuess(guess)) {
      res.status(400).json({ error: 'Not in word list.' });
      return;
    }

    try {
      const todayKey = getWordleDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('wordle', { dayKey, practice, sandbox });

      // Practice: client holds board state via priorGuesses — no Firestore writes.
      // Sandbox/practice always uses the public shared word.
      if (practice) {
        const answer = getAnswerForDay(dayKey);
        const priorGuesses = Array.isArray(req.body?.priorGuesses)
          ? req.body.priorGuesses.map(normalizeWord).filter((word) => word.length === 5)
          : [];
        if (priorGuesses.includes(guess)) {
          res.status(400).json({ error: 'Already guessed that word.' });
          return;
        }
        if (priorGuesses.length >= MAX_GUESSES) {
          res.status(400).json({ error: 'No guesses remaining.' });
          return;
        }
        const guesses = [...priorGuesses, guess];
        const evaluations = guesses.map((word) => encodeWordleEvaluation(evaluateGuess(word, answer)));
        const won = guess === answer;
        const lost = !won && guesses.length >= MAX_GUESSES;
        const status = won ? 'won' : lost ? 'lost' : 'in_progress';
        const next = {
          dayKey,
          guesses,
          evaluations,
          status,
          guessCount: guesses.length,
          answer: won || lost ? answer : '',
        };
        res.status(200).json({
          alreadyFinished: false,
          practice: true,
          game: serializeWordleGame(next, { includeAnswer: true, answer }),
          leaderboard: [],
          totalSolved: 0,
          achievements: null,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('wordle_games').doc(gameId);
      const existing = await ref.get();
      const current = existing.exists
        ? existing.data()
        : {
            dayKey,
            uid: session.profile.uid,
            fullName: session.profile.fullName || session.profile.email || 'Colleague',
            guesses: [],
            evaluations: [],
            status: 'in_progress',
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          };

      const play = resolveWordlePlayAnswer({
        dayKey,
        uid: session.profile.uid,
        profile: session.profile,
        existingGame: current,
        practice: false,
        sandbox,
      });
      const answer = play.answer;
      const realAnswer = play.realAnswer;

      if (current.status === 'won' || current.status === 'lost') {
        const leaderboard = await buildWordleLeaderboard(dayKey);
        res.status(200).json({
          alreadyFinished: true,
          practice: false,
          game: serializeWordleGame(current, { includeAnswer: true, answer }),
          leaderboard,
          totalSolved: countLeaderboardRows(leaderboard, 'won'),
          totalFailed: countLeaderboardRows(leaderboard, 'lost'),
        });
        return;
      }

      const guesses = Array.isArray(current.guesses) ? [...current.guesses] : [];
      if (guesses.includes(guess)) {
        res.status(400).json({ error: 'Already guessed that word.' });
        return;
      }
      if (guesses.length >= MAX_GUESSES) {
        res.status(400).json({ error: 'No guesses remaining.' });
        return;
      }

      let cheatCaught = false;
      if (play.isSuspect || play.isTrapGame) {
        const forbidden = await buildWordleForbiddenGuesses(dayKey, session.profile.uid, realAnswer);
        // Own trap is the real win condition — never treat it as forbidden.
        forbidden.delete(answer);
        if (forbidden.has(guess)) {
          cheatCaught = true;
        }
      }

      const evaluation = evaluateGuess(guess, answer);
      guesses.push(guess);
      const previousEvaluations = Array.isArray(current.evaluations)
        ? current.evaluations.map(encodeWordleEvaluation)
        : [];
      const evaluations = [...previousEvaluations, encodeWordleEvaluation(evaluation)];
      const won = !cheatCaught && guess === answer;
      const lost = cheatCaught || (!won && guesses.length >= MAX_GUESSES);
      const status = won ? 'won' : lost ? 'lost' : 'in_progress';

      const next = {
        dayKey,
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        guesses,
        evaluations,
        status,
        guessCount: guesses.length,
        effectiveAnswer: answer,
        isSuspectGame: Boolean(play.isTrapGame),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (!existing.exists) {
        next.createdAt = admin.firestore.FieldValue.serverTimestamp();
      }
      if (cheatCaught) {
        next.failReason = 'cheat_caught';
        next.cheatCaughtGuess = guess;
      }
      if (won || lost) {
        next.completedAt = admin.firestore.FieldValue.serverTimestamp();
        next.answer = answer;
      }

      await ref.set(next, { merge: true });
      await awardFunGameCoins({
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        gameKey: 'wordle',
        dayKey,
      });
      let achievements = null;
      if (won) {
        await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || 'Colleague',
          email: session.profile.email || '',
          gameKey: 'wordle',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const streaks = await loadFunStreaks(db, session.profile.uid, {
          todayKey,
          fullName: session.profile.fullName || session.profile.email || '',
          email: session.profile.email || '',
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements(streaks, todayKey);
      } else if (lost) {
        await recordFunStreakFail(db, {
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || 'Colleague',
          email: session.profile.email || '',
          gameKey: 'wordle',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const streaks = await loadFunStreaks(db, session.profile.uid, {
          todayKey,
          fullName: session.profile.fullName || session.profile.email || '',
          email: session.profile.email || '',
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements(streaks, todayKey);
      }
      const leaderboard = await buildWordleLeaderboard(dayKey);
      res.status(200).json({
        alreadyFinished: false,
        practice: false,
        game: serializeWordleGame(next, { includeAnswer: true, answer }),
        leaderboard,
        totalSolved: countLeaderboardRows(leaderboard, 'won'),
        totalFailed: countLeaderboardRows(leaderboard, 'lost'),
        achievements,
      });
    } catch (error) {
      console.error('submitWordleGuess failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit guess.' });
    }
  }),
);

async function buildSokobanLeaderboard(dayKey) {
  const snap = await db
    .collection('sokoban_games')
    .where('dayKey', '==', dayKey)
    .limit(FUN_LEADERBOARD_LIMIT)
    .get();

  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'in_progress',
      moveCount: Number.isFinite(data.moveCount)
        ? data.moveCount
        : (Array.isArray(data.moves) ? data.moves.length : Number.MAX_SAFE_INTEGER),
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
      updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won');

  rows.sort((a, b) => {
    if (a.moveCount !== b.moveCount) return a.moveCount - b.moveCount;
    const aTime = a.completedAt
      ? new Date(a.completedAt).getTime()
      : (a.updatedAt ? new Date(a.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    const bTime = b.completedAt
      ? new Date(b.completedAt).getTime()
      : (b.updatedAt ? new Date(b.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    return aTime - bTime;
  });

  assignJointRanks(rows, (a, b) => a.moveCount === b.moveCount);

  return rows.map((row) => ({
    rank: row.rank,
    joint: Boolean(row.joint),
    medal: row.medal || null,
    failed: false,
    rankLabel: row.rankLabel || ordinal(row.rank),
    uid: row.uid,
    fullName: row.fullName,
    status: row.status,
    moveCount: row.moveCount,
    completedAt: row.completedAt,
    resultLabel: `${row.moveCount} move${row.moveCount === 1 ? '' : 's'}`,
  }));
}

function applySokobanAction(puzzle, priorMoves, action, direction) {
  const engine = puzzleEngine(puzzle);
  const normalizedAction = String(action || 'move').trim().toLowerCase();

  if (normalizedAction === 'reset') {
    const initial = createInitialSokobanGame(puzzle, puzzle.dayKey);
    return { game: initial, alreadyFinished: false };
  }

  if (normalizedAction === 'sync') {
    const moves = Array.isArray(priorMoves)
      ? priorMoves.map(normalizeSokobanDirection).filter(Boolean)
      : [];
    const { state, moves: applied } = replaySokobanMoves(engine, moves);
    // Reject if client sent moves that break mid-sequence.
    if (applied.length !== moves.length) {
      const err = new Error('Move sequence is invalid for this puzzle.');
      err.status = 400;
      throw err;
    }
    const won = isSokobanSolved(state, engine.targets);
    return {
      game: {
        dayKey: puzzle.dayKey,
        puzzleId: puzzle.puzzleId,
        title: puzzle.title,
        difficulty: puzzle.difficulty,
        player: state.player,
        boxes: state.boxes,
        moves: applied,
        moveCount: applied.length,
        status: won ? 'won' : 'in_progress',
      },
      alreadyFinished: false,
    };
  }

  let moves = Array.isArray(priorMoves)
    ? priorMoves.map(normalizeSokobanDirection).filter(Boolean)
    : [];

  if (normalizedAction === 'undo') {
    if (!moves.length) {
      const err = new Error('Nothing to undo.');
      err.status = 400;
      throw err;
    }
    moves = moves.slice(0, -1);
  } else {
    const dir = normalizeSokobanDirection(direction);
    if (!dir) {
      const err = new Error('Move with up, down, left, or right.');
      err.status = 400;
      throw err;
    }
    const replayed = replaySokobanMoves(engine, moves);
    const result = applySokobanMove(engine, replayed.state, dir);
    if (!result.ok) {
      return {
        game: {
          dayKey: puzzle.dayKey,
          puzzleId: puzzle.puzzleId,
          title: puzzle.title,
          difficulty: puzzle.difficulty,
          player: replayed.state.player,
          boxes: replayed.state.boxes,
          moves: replayed.moves,
          moveCount: replayed.moves.length,
          status: isSokobanSolved(replayed.state, engine.targets) ? 'won' : 'in_progress',
        },
        alreadyFinished: false,
        blocked: true,
      };
    }
    moves = [...replayed.moves, dir];
  }

  const { state } = replaySokobanMoves(engine, moves);
  const won = isSokobanSolved(state, engine.targets);
  return {
    game: {
      dayKey: puzzle.dayKey,
      puzzleId: puzzle.puzzleId,
      title: puzzle.title,
      difficulty: puzzle.difficulty,
      player: state.player,
      boxes: state.boxes,
      moves,
      moveCount: moves.length,
      status: won ? 'won' : 'in_progress',
    },
    alreadyFinished: false,
  };
}

// GET → today's Sokoban state + solvers leaderboard.
exports.getDailySokoban = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getSokobanDayKey();
      const isAdmin = canManagePortalAccess(session.profile);
      const sandbox = parseSandboxFlag(req) && isAdmin;
      const { dayKey, practice, preview } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        allowFuturePreview: isAdmin,
        sandbox,
      });
      const access = await enforceFunGameAccess('sokoban', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json(funAccessClosedPayload(dayKey, access));
        return;
      }
      const puzzle = await resolveSokobanPuzzle(dayKey);
      const leaderboard = practice ? [] : await buildSokobanLeaderboard(dayKey);
      const maxAssists = getSokobanAssistLimit(dayKey);

      let data = createInitialSokobanGame(puzzle, dayKey);
      data.maxResets = maxAssists;
      data.maxUndos = maxAssists;

      if (!practice) {
        const gameId = `${dayKey}_${session.profile.uid}`;
        const snap = await db.collection('sokoban_games').doc(gameId).get();
        if (snap.exists) {
          const saved = snap.data() || {};
          // Drop progress if the daily puzzle rotated to a different level.
          if (!saved.puzzleId || saved.puzzleId === puzzle.puzzleId) {
            data = {
              ...saved,
              resetCount: Number.isFinite(saved.resetCount) ? saved.resetCount : 0,
              undoCount: Number.isFinite(saved.undoCount) ? saved.undoCount : 0,
              maxResets: maxAssists,
              maxUndos: maxAssists,
            };
          }
        }
      }

      res.status(200).json({
        practice,
        preview: Boolean(preview),
        canPreviewFuture: isAdmin,
        puzzle: publicSokobanPuzzle(puzzle),
        game: serializeSokobanGame(data, { puzzle }),
        leaderboard,
        totalSolved: leaderboard.length,
      });
    } catch (error) {
      console.error('getDailySokoban failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load daily Sokoban.' });
    }
  }),
);

// GET → admin preview of upcoming Sokoban puzzles.
exports.getSokobanPreview = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Master admin access is required.' });
      return;
    }

    try {
      const todayKey = getSokobanDayKey();
      const days = Math.max(1, Math.min(60, Number(req.query?.days) || 21));
      const schedule = listUpcomingSokobanPuzzles(todayKey, days);
      res.status(200).json({
        todayKey,
        days,
        schedule,
      });
    } catch (error) {
      console.error('getSokobanPreview failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Sokoban preview.' });
    }
  }),
);

// POST { action:'sync', moves } → validate client play and save progress / win.
exports.submitSokobanMove = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getSokobanDayKey();
      const isAdmin = canManagePortalAccess(session.profile);
      const sandbox = parseSandboxFlag(req) && isAdmin;
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        allowFuturePreview: isAdmin,
        sandbox,
      });
      await enforceFunGameAccess('sokoban', { dayKey, practice, sandbox });
      const puzzle = await resolveSokobanPuzzle(dayKey);
      const action = String(req.body?.action || 'sync').trim().toLowerCase();
      const direction = req.body?.direction;
      const clientMoves = Array.isArray(req.body?.moves)
        ? req.body.moves
        : (Array.isArray(req.body?.priorMoves) ? req.body.priorMoves : null);

      if (practice) {
        const priorMoves = clientMoves || [];
        const applied = action === 'sync'
          ? applySokobanAction(puzzle, priorMoves, 'sync')
          : applySokobanAction(puzzle, priorMoves, action, direction);
        res.status(200).json({
          alreadyFinished: false,
          practice: true,
          puzzle: publicSokobanPuzzle(puzzle),
          game: serializeSokobanGame(applied.game, { puzzle }),
          leaderboard: [],
          totalSolved: 0,
          achievements: null,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('sokoban_games').doc(gameId);
      const existing = await ref.get();
      const current = existing.exists
        ? existing.data()
        : {
            ...createInitialSokobanGame(puzzle, dayKey),
            uid: session.profile.uid,
            fullName: session.profile.fullName || session.profile.email || 'Colleague',
            email: session.profile.email || '',
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          };

      if (current.status === 'won') {
        const leaderboard = await buildSokobanLeaderboard(dayKey);
        res.status(200).json({
          alreadyFinished: true,
          practice: false,
          puzzle: publicSokobanPuzzle(puzzle),
          game: serializeSokobanGame(current, { puzzle }),
          leaderboard,
          totalSolved: leaderboard.length,
        });
        return;
      }

      const applied = action === 'sync'
        ? applySokobanAction(puzzle, clientMoves || current.moves || [], 'sync')
        : applySokobanAction(puzzle, current.moves || [], action, direction);

      const maxAssists = getSokobanAssistLimit(dayKey);
      const currentResetCount = Number.isFinite(current.resetCount) ? current.resetCount : 0;
      const currentUndoCount = Number.isFinite(current.undoCount) ? current.undoCount : 0;

      if (action === 'reset') {
        if (Number.isFinite(maxAssists) && currentResetCount >= maxAssists) {
          const leaderboard = await buildSokobanLeaderboard(dayKey);
          res.status(200).json({
            alreadyFinished: false,
            practice: false,
            blocked: true,
            message: `Reset limit reached (${maxAssists}/${maxAssists}).`,
            puzzle: publicSokobanPuzzle(puzzle),
            game: serializeSokobanGame({
              ...current,
              maxResets: maxAssists,
              maxUndos: maxAssists,
            }, { puzzle }),
            leaderboard,
            totalSolved: leaderboard.length,
          });
          return;
        }

        const initial = createInitialSokobanGame(puzzle, dayKey);
        const next = {
          ...current,
          player: initial.player,
          boxes: initial.boxes,
          moves: [],
          // Each reset starts a fresh attempt — move count goes back to zero.
          moveCount: 0,
          status: 'in_progress',
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || current.fullName || 'Colleague',
          email: session.profile.email || current.email || '',
          resetCount: currentResetCount + 1,
          undoCount: currentUndoCount,
          maxResets: maxAssists,
          maxUndos: maxAssists,
          completedAt: null,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        if (!existing.exists) {
          next.createdAt = admin.firestore.FieldValue.serverTimestamp();
        }

        await ref.set(next, { merge: true });

        const leaderboard = await buildSokobanLeaderboard(dayKey);
        res.status(200).json({
          alreadyFinished: false,
          practice: false,
          message: Number.isFinite(maxAssists)
            ? `Board reset (${next.resetCount}/${maxAssists}) — move count restarted.`
            : 'Board reset — move count restarted.',
          puzzle: publicSokobanPuzzle(puzzle),
          game: serializeSokobanGame(next, { puzzle }),
          leaderboard,
          totalSolved: leaderboard.length,
        });
        return;
      }

      if (action === 'undo') {
        if (!(Array.isArray(current.moves) && current.moves.length)) {
          res.status(400).json({ error: 'Nothing to undo.' });
          return;
        }
        if (Number.isFinite(maxAssists) && currentUndoCount >= maxAssists) {
          const leaderboard = await buildSokobanLeaderboard(dayKey);
          res.status(200).json({
            alreadyFinished: false,
            practice: false,
            blocked: true,
            message: `Undo limit reached (${maxAssists}/${maxAssists}).`,
            puzzle: publicSokobanPuzzle(puzzle),
            game: serializeSokobanGame({
              ...current,
              maxResets: maxAssists,
              maxUndos: maxAssists,
            }, { puzzle }),
            leaderboard,
            totalSolved: leaderboard.length,
          });
          return;
        }

        const undoApplied = applySokobanAction(puzzle, current.moves || [], 'undo');
        const next = {
          ...current,
          ...undoApplied.game,
          moveCount: Array.isArray(undoApplied.game.moves) ? undoApplied.game.moves.length : 0,
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || current.fullName || 'Colleague',
          email: session.profile.email || current.email || '',
          resetCount: currentResetCount,
          undoCount: currentUndoCount + 1,
          maxResets: maxAssists,
          maxUndos: maxAssists,
          completedAt: null,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };

        if (!existing.exists) {
          next.createdAt = admin.firestore.FieldValue.serverTimestamp();
        }

        await ref.set(next, { merge: true });

        const leaderboard = await buildSokobanLeaderboard(dayKey);
        res.status(200).json({
          alreadyFinished: false,
          practice: false,
          message: Number.isFinite(maxAssists)
            ? `Undid one move (${next.undoCount}/${maxAssists}).`
            : 'Undid one move.',
          puzzle: publicSokobanPuzzle(puzzle),
          game: serializeSokobanGame(next, { puzzle }),
          leaderboard,
          totalSolved: leaderboard.length,
        });
        return;
      }

      if (applied.blocked) {
        const leaderboard = await buildSokobanLeaderboard(dayKey);
        res.status(200).json({
          alreadyFinished: false,
          practice: false,
          blocked: true,
          puzzle: publicSokobanPuzzle(puzzle),
          game: serializeSokobanGame({
            ...current,
            maxResets: maxAssists,
            maxUndos: maxAssists,
          }, { puzzle }),
          leaderboard,
          totalSolved: leaderboard.length,
        });
        return;
      }

      const nextMoveCount = Array.isArray(applied.game.moves) ? applied.game.moves.length : 0;

      const next = {
        ...current,
        ...applied.game,
        moveCount: nextMoveCount,
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || current.fullName || 'Colleague',
        email: session.profile.email || current.email || '',
        resetCount: currentResetCount,
        undoCount: currentUndoCount,
        maxResets: maxAssists,
        maxUndos: maxAssists,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };

      if (applied.game.status === 'won') {
        next.completedAt = admin.firestore.FieldValue.serverTimestamp();
      }

      await ref.set(next, { merge: true });

      await awardFunGameCoins({
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || '',
        gameKey: 'sokoban',
        dayKey,
      });

      let achievements = null;
      if (applied.game.status === 'won') {
        await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || '',
          email: session.profile.email || '',
          gameKey: 'sokoban',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const streaks = await loadFunStreaks(db, session.profile.uid, {
          todayKey,
          fullName: session.profile.fullName || session.profile.email || '',
          email: session.profile.email || '',
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements(streaks, todayKey);
      }

      const leaderboard = await buildSokobanLeaderboard(dayKey);
      res.status(200).json({
        alreadyFinished: false,
        practice: false,
        puzzle: publicSokobanPuzzle(puzzle),
        game: serializeSokobanGame({ ...next, completedAt: applied.game.status === 'won' ? new Date().toISOString() : null }, { puzzle }),
        leaderboard,
        totalSolved: leaderboard.length,
        achievements,
      });
    } catch (error) {
      console.error('submitSokobanMove failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit Sokoban move.' });
    }
  }),
);

async function buildNonogramLeaderboard(dayKey) {
  const snap = await db
    .collection('nonogram_games')
    .where('dayKey', '==', dayKey)
    .limit(FUN_LEADERBOARD_LIMIT)
    .get();

  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'in_progress',
      durationMs: Number.isFinite(data.durationMs) ? data.durationMs : Number.MAX_SAFE_INTEGER,
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
      updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won' || row.status === 'lost');

  const wins = rows.filter((row) => row.status === 'won');
  const fails = rows.filter((row) => row.status === 'lost');

  wins.sort((a, b) => {
    if (a.durationMs !== b.durationMs) return a.durationMs - b.durationMs;
    const aTime = a.completedAt
      ? new Date(a.completedAt).getTime()
      : (a.updatedAt ? new Date(a.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    const bTime = b.completedAt
      ? new Date(b.completedAt).getTime()
      : (b.updatedAt ? new Date(b.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    return aTime - bTime;
  });
  fails.sort((a, b) => {
    const aTime = a.completedAt
      ? new Date(a.completedAt).getTime()
      : (a.updatedAt ? new Date(a.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    const bTime = b.completedAt
      ? new Date(b.completedAt).getTime()
      : (b.updatedAt ? new Date(b.updatedAt).getTime() : Number.MAX_SAFE_INTEGER);
    return aTime - bTime;
  });

  assignJointRanks(wins, (a, b) => a.durationMs === b.durationMs);
  fails.forEach((row) => {
    row.rank = null;
    row.joint = false;
    row.medal = null;
    row.failed = true;
    row.rankLabel = '💩';
  });

  return [...wins, ...fails].map((row) => ({
    rank: row.rank,
    joint: Boolean(row.joint),
    medal: row.medal || null,
    failed: Boolean(row.failed),
    rankLabel: row.rankLabel || (row.rank ? ordinal(row.rank) : '💩'),
    uid: row.uid,
    fullName: row.fullName,
    status: row.status,
    durationMs: row.durationMs,
    durationLabel: row.status === 'won' ? formatDuration(row.durationMs) : '💩 Failed',
    completedAt: row.completedAt,
    resultLabel: row.status === 'won' ? formatDuration(row.durationMs) : '💩 Failed',
  }));
}

// GET → today's Nonogram puzzle + saved marks + solvers leaderboard.
exports.getDailyNonogram = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getNonogramDayKey();
      const requestedPuzzleId = String(req.query?.puzzleId || '').trim();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const resolved = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const practice = resolved.practice || Boolean(requestedPuzzleId);
      const dayKey = resolved.dayKey;
      const access = await enforceFunGameAccess('nonogram', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json(funAccessClosedPayload(dayKey, access));
        return;
      }
      const puzzle = await resolveDailyPuzzle(db, dayKey, {
        puzzleId: requestedPuzzleId || undefined,
        practice,
      });
      const leaderboard = practice ? [] : await buildNonogramLeaderboard(dayKey);

      let data = {
        dayKey,
        size: puzzle.size,
        marks: normalizeMarks(null, puzzle.size),
        status: 'in_progress',
        maxLives: NONOGRAM_MAX_LIVES,
        livesRemaining: NONOGRAM_MAX_LIVES,
        mistakes: 0,
      };

      if (!practice) {
        const gameId = `${dayKey}_${session.profile.uid}`;
        const snap = await db.collection('nonogram_games').doc(gameId).get();
        if (snap.exists) data = snap.data();
      }

      res.status(200).json({
        practice,
        puzzle: publicPuzzle(puzzle),
        // Used client-side for instant wrong-fill detection while playing.
        solution: puzzle.solution,
        game: serializeNonogramGame(data, {
          includeSolution: true,
          solution: puzzle.solution,
        }),
        leaderboard,
        totalSolved: countLeaderboardRows(leaderboard, 'won'),
        totalFailed: countLeaderboardRows(leaderboard, 'lost'),
      });
    } catch (error) {
      console.error('getDailyNonogram failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load daily Nonogram.' });
    }
  }),
);

// GET → admin-only view of curated nonogram puzzles.
exports.getNonogramCatalog = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Master admin access is required.' });
      return;
    }

    try {
      const puzzles = await listStoredCatalog(db, {
        includeValidation: true,
        includeSolution: true,
      });
      res.status(200).json({
        puzzles,
        palette: NONOGRAM_PIXEL_PALETTE,
        sizeRange: { min: NONOGRAM_MIN_SIZE, max: NONOGRAM_MAX_SIZE },
      });
    } catch (error) {
      console.error('getNonogramCatalog failed', error);
      res.status(500).json({ error: 'Failed to load Nonogram catalog.' });
    }
  }),
);

// POST { title, size, colorGrid, scheduledFor? } → create curated pixel-art puzzle.
exports.createNonogramPuzzle = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Master admin access is required.' });
      return;
    }

    try {
      const puzzle = await createStoredPuzzle(db, {
        title: req.body?.title,
        subject: req.body?.subject,
        difficulty: req.body?.difficulty,
        colorGrid: req.body?.colorGrid,
        scheduledFor: req.body?.scheduledFor,
      }, session.profile);
      res.status(201).json({ puzzle });
    } catch (error) {
      console.error('createNonogramPuzzle failed', error);
      res.status(error.status || 500).json({
        error: error.message || 'Failed to create puzzle.',
        validation: error.validation || null,
      });
    }
  }),
);

// POST { puzzleId } → soft-delete a curated puzzle.
exports.deleteNonogramPuzzle = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Master admin access is required.' });
      return;
    }

    try {
      const result = await deleteStoredPuzzle(db, req.body?.puzzleId);
      res.status(200).json(result);
    } catch (error) {
      console.error('deleteNonogramPuzzle failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to delete puzzle.' });
    }
  }),
);

// POST { puzzleId, scheduledFor } → schedule / clear schedule for a puzzle.
exports.scheduleNonogramPuzzle = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Master admin access is required.' });
      return;
    }

    try {
      const puzzle = await scheduleStoredPuzzle(db, req.body?.puzzleId, req.body?.scheduledFor);
      res.status(200).json({ puzzle });
    } catch (error) {
      console.error('scheduleNonogramPuzzle failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to schedule puzzle.' });
    }
  }),
);

// POST { marks } → save progress / complete today's Nonogram.
exports.submitNonogramState = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getNonogramDayKey();
      const requestedPuzzleId = String(req.body?.puzzleId || '').trim();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const resolved = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const practice = resolved.practice || Boolean(requestedPuzzleId);
      const dayKey = resolved.dayKey;
      await enforceFunGameAccess('nonogram', { dayKey, practice, sandbox });

      // Past-day practice never syncs to the competitive leaderboard / streaks.
      if (practice) {
        res.status(200).json({
          alreadyFinished: false,
          practice: true,
          correct: false,
          countedMistake: false,
          wrongCells: [],
          message: 'Practice play — not saved to the leaderboard.',
          leaderboard: [],
          totalSolved: 0,
          achievements: null,
        });
        return;
      }

      const puzzle = await resolveDailyPuzzle(db, dayKey, {
        puzzleId: requestedPuzzleId || undefined,
        practice,
      });
      const marksGrid = normalizeMarks(req.body?.marks, puzzle.size || NONOGRAM_SIZE);
      // Never persist incorrect fills — clear them server-side as a safety net.
      const wrongCells = findWrongFills(marksGrid, puzzle.solution);
      for (const cell of wrongCells) {
        marksGrid[cell.row][cell.col] = 0;
      }
      const marksFlat = flattenMarks(marksGrid, puzzle.size || NONOGRAM_SIZE);
      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('nonogram_games').doc(gameId);
      const existing = await ref.get();
      const current = existing.exists ? existing.data() : null;

      if (current?.status === 'won' || current?.status === 'lost') {
        const leaderboard = await buildNonogramLeaderboard(dayKey);
        res.status(200).json({
          alreadyFinished: true,
          correct: current.status === 'won',
          wrongCells: [],
          solution: puzzle.solution,
          puzzle: publicPuzzle(puzzle),
          game: serializeNonogramGame(current, {
            includeSolution: true,
            solution: puzzle.solution,
          }),
          leaderboard,
          totalSolved: countLeaderboardRows(leaderboard, 'won'),
          totalFailed: countLeaderboardRows(leaderboard, 'lost'),
        });
        return;
      }

      const maxLives = current?.maxLives || NONOGRAM_MAX_LIVES;
      let mistakes = Number.isFinite(current?.mistakes) ? current.mistakes : 0;
      let livesRemaining = Number.isFinite(current?.livesRemaining)
        ? current.livesRemaining
        : Math.max(0, maxLives - mistakes);

      // Count an explicit wrong-fill click (live detection from the client).
      const mistake = req.body?.mistake;
      const mistakeRow = Number(mistake?.row);
      const mistakeCol = Number(mistake?.col);
      let countedMistake = false;
      if (
        Number.isInteger(mistakeRow)
        && Number.isInteger(mistakeCol)
        && mistakeRow >= 0
        && mistakeCol >= 0
        && mistakeRow < puzzle.size
        && mistakeCol < puzzle.size
        && puzzle.solution[mistakeRow][mistakeCol] !== 1
      ) {
        mistakes += 1;
        livesRemaining = Math.max(0, maxLives - mistakes);
        countedMistake = true;
        wrongCells.push({ row: mistakeRow, col: mistakeCol });
      }

      const won = isSolved(marksGrid, puzzle.solution);
      const lost = !won && livesRemaining <= 0;
      const nowTs = admin.firestore.Timestamp.now();
      const startedAt = current?.startedAt || nowTs;
      const status = won ? 'won' : lost ? 'lost' : 'in_progress';
      const next = {
        dayKey,
        size: puzzle.size,
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        marks: marksFlat,
        maxLives,
        livesRemaining,
        mistakes,
        status,
        startedAt,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };

      if (!existing.exists) {
        next.createdAt = admin.firestore.FieldValue.serverTimestamp();
      }

      if (won || lost) {
        const clientDuration = Number(req.body?.durationMs);
        const startedMs = startedAt?.toMillis?.()
          || startedAt?.toDate?.()?.getTime?.()
          || (typeof startedAt === 'string' ? new Date(startedAt).getTime() : Date.now());
        next.completedAt = nowTs;
        next.durationMs = Number.isFinite(clientDuration) && clientDuration >= 0
          ? clientDuration
          : Math.max(0, Date.now() - startedMs);
      }

      await ref.set(next, { merge: true });
      let achievements = null;
      if (won) {
        await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || 'Colleague',
          email: session.profile.email || '',
          gameKey: 'nonogram',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const streaks = await loadFunStreaks(db, session.profile.uid, {
          todayKey,
          fullName: session.profile.fullName || session.profile.email || '',
          email: session.profile.email || '',
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements(streaks, todayKey);
      } else if (lost) {
        await recordFunStreakFail(db, {
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || 'Colleague',
          email: session.profile.email || '',
          gameKey: 'nonogram',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const streaks = await loadFunStreaks(db, session.profile.uid, {
          todayKey,
          fullName: session.profile.fullName || session.profile.email || '',
          email: session.profile.email || '',
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements(streaks, todayKey);
      }
      const saved = (await ref.get()).data() || next;
      const leaderboard = await buildNonogramLeaderboard(dayKey);

      res.status(200).json({
        alreadyFinished: false,
        correct: won,
        countedMistake,
        wrongCells,
        solution: puzzle.solution,
        message: won
          ? 'Solved — well done.'
          : lost
            ? 'Out of lives — better luck tomorrow.'
            : countedMistake
              ? `Wrong fill — ${livesRemaining} ${livesRemaining === 1 ? 'life' : 'lives'} left.`
              : 'Progress saved.',
        puzzle: publicPuzzle(puzzle),
        game: serializeNonogramGame(saved, {
          includeSolution: true,
          solution: puzzle.solution,
        }),
        leaderboard,
        totalSolved: countLeaderboardRows(leaderboard, 'won'),
        totalFailed: countLeaderboardRows(leaderboard, 'lost'),
        achievements,
      });
    } catch (error) {
      console.error('submitNonogramState failed', error);
      res.status(error.status || 500).json({
        error: error.message || 'Failed to save Nonogram.',
        code: error.code || undefined,
      });
    }
  }),
);

async function buildBoggleLeaderboard(dayKey) {
  const snap = await db.collection('boggle_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'in_progress',
      score: Number.isFinite(data.score) ? data.score : 0,
      wordCount: Number.isFinite(data.wordCount) ? data.wordCount : 0,
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won' || row.status === 'lost');

  rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.wordCount !== a.wordCount) return b.wordCount - a.wordCount;
    const aTime = a.completedAt ? new Date(a.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.completedAt ? new Date(b.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });

  assignJointRanks(rows, (a, b) => a.score === b.score && a.wordCount === b.wordCount);
  return rows.map((row) => ({
    rank: row.rank,
    joint: Boolean(row.joint),
    medal: row.medal || null,
    failed: row.status === 'lost',
    rankLabel: row.status === 'lost' && row.score <= 0
      ? '💩'
      : (row.rankLabel || (row.rank ? ordinal(row.rank) : '—')),
    uid: row.uid,
    fullName: row.fullName,
    status: row.status,
    score: row.score,
    wordCount: row.wordCount,
    completedAt: row.completedAt,
    resultLabel: `${row.score} pts · ${row.wordCount} words`,
  }));
}

async function buildConnectionsLeaderboard(dayKey) {
  const snap = await db.collection('connections_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'in_progress',
      mistakes: Number.isFinite(data.mistakes) ? data.mistakes : CONNECTIONS_MAX_MISTAKES,
      durationMs: Number.isFinite(data.durationMs) ? data.durationMs : Number.MAX_SAFE_INTEGER,
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won' || row.status === 'lost');

  const wins = rows.filter((row) => row.status === 'won');
  const fails = rows.filter((row) => row.status === 'lost');
  wins.sort((a, b) => {
    if (a.mistakes !== b.mistakes) return a.mistakes - b.mistakes;
    if (a.durationMs !== b.durationMs) return a.durationMs - b.durationMs;
    const aTime = a.completedAt ? new Date(a.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.completedAt ? new Date(b.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });
  fails.sort((a, b) => {
    if (a.durationMs !== b.durationMs) return a.durationMs - b.durationMs;
    const aTime = a.completedAt ? new Date(a.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.completedAt ? new Date(b.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });

  assignJointRanks(wins, (a, b) => a.mistakes === b.mistakes && a.durationMs === b.durationMs);
  fails.forEach((row) => {
    row.rank = null;
    row.joint = false;
    row.medal = null;
    row.failed = true;
    row.rankLabel = '💩';
  });

  return [...wins, ...fails].map((row) => {
    const hasDuration = Number.isFinite(row.durationMs) && row.durationMs < Number.MAX_SAFE_INTEGER;
    const durationLabel = hasDuration ? formatDuration(row.durationMs) : null;
    return {
      rank: row.rank,
      joint: Boolean(row.joint),
      medal: row.medal || null,
      failed: Boolean(row.failed),
      rankLabel: row.rankLabel || (row.rank ? ordinal(row.rank) : '💩'),
      uid: row.uid,
      fullName: row.fullName,
      status: row.status,
      mistakes: row.mistakes,
      durationMs: hasDuration ? row.durationMs : null,
      durationLabel,
      completedAt: row.completedAt,
      resultLabel: row.status === 'won'
        ? `${row.mistakes} mistake${row.mistakes === 1 ? '' : 's'}${durationLabel ? ` · ${durationLabel}` : ''}`
        : '💩 Failed',
    };
  });
}

// GET → daily Boggle board + saved result (play is local until submit).
exports.getDailyBoggle = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getBoggleDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const access = await enforceFunGameAccess('boggle', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          totalPlayed: 0,
        });
        return;
      }
      const puzzle = publicBogglePuzzle(dayKey);
      const leaderboard = practice ? [] : await buildBoggleLeaderboard(dayKey);

      let game = {
        dayKey,
        status: 'in_progress',
        score: 0,
        wordCount: 0,
        words: [],
      };

      if (!practice) {
        const snap = await db.collection('boggle_games').doc(`${dayKey}_${session.profile.uid}`).get();
        if (snap.exists) game = serializeBoggleGame(snap.data() || {});
      }

      res.status(200).json({
        practice,
        weekend: false,
        rotation: access.rotation,
        puzzle,
        dictionaryUrl: '/api/getBoggleDictionary',
        dictionaryVersion: puzzle.dictionaryVersion || 'v2',
        game,
        leaderboard,
        totalPlayed: leaderboard.length,
      });
    } catch (error) {
      console.error('getDailyBoggle failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Boggle.' });
    }
  }),
);

// GET → Boggle word list (same-origin; avoids Storage CORS blocking the browser).
exports.getBoggleDictionary = onRequest(
  {
    region: 'europe-west2',
    memory: '1GiB',
    timeoutSeconds: 60,
  },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const fs = require('fs');
      const path = require('path');
      const localPath = path.join(__dirname, 'data', 'funDictionary-v2.txt');
      let text = '';
      if (fs.existsSync(localPath)) {
        text = fs.readFileSync(localPath, 'utf8');
      } else {
        const bucket = admin.storage().bucket();
        const [buf] = await bucket.file('boggle/dictionary-v2.txt').download();
        text = buf.toString('utf8');
      }
      res.set('Cache-Control', 'private, max-age=86400');
      res.set('Content-Type', 'text/plain; charset=utf-8');
      res.set('X-Dictionary-Version', 'v2');
      res.status(200).send(text);
    } catch (error) {
      console.error('getBoggleDictionary failed', error);
      res.status(500).json({ error: 'Failed to load dictionary.' });
    }
  }),
);

// POST { words, durationMs?, dayKey? } → one write; server re-scores locally computed words.
exports.submitBoggleResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getBoggleDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('boggle', { dayKey, practice, sandbox });
      const puzzle = publicBogglePuzzle(dayKey);
      const bucket = admin.storage().bucket();
      // Warm/cache dictionary once per instance; validates submit against Storage-backed set.
      await ensureBoggleWordSet(bucket);
      const evaluated = await evaluateBoggleWords(puzzle.board, req.body?.words || [], { bucket });
      const durationMs = Number.isFinite(Number(req.body?.durationMs))
        ? Math.max(0, Math.min(BOGGLE_ROUND_SECONDS * 1000, Math.floor(Number(req.body.durationMs))))
        : null;
      const status = evaluated.score > 0 ? 'won' : 'lost';

      if (practice) {
        res.status(200).json({
          practice: true,
          game: {
            dayKey,
            status,
            score: evaluated.score,
            wordCount: evaluated.wordCount,
            words: evaluated.accepted,
            durationMs,
            completedAt: new Date().toISOString(),
          },
          leaderboard: [],
          totalPlayed: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('boggle_games').doc(gameId);
      const existing = await ref.get();
      if (existing.exists) {
        const prev = serializeBoggleGame(existing.data() || {});
        if (prev.status === 'won' || prev.status === 'lost') {
          const leaderboard = await buildBoggleLeaderboard(dayKey);
          res.status(200).json({
            practice: false,
            game: prev,
            leaderboard,
            totalPlayed: leaderboard.length,
          });
          return;
        }
      }

      const payload = {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        dayKey,
        status,
        score: evaluated.score,
        wordCount: evaluated.wordCount,
        words: evaluated.accepted,
        durationMs,
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await ref.set(payload, { merge: true });

      let achievements = [];
      if (status === 'won') {
        const streaks = await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName: payload.fullName,
          email: payload.email,
          gameKey: 'boggle',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName: payload.fullName,
          email: payload.email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, boggle: streaks }, dayKey);
      } else if (status === 'lost') {
        const streaks = await recordFunStreakFail(db, {
          uid: session.profile.uid,
          fullName: payload.fullName,
          email: payload.email,
          gameKey: 'boggle',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName: payload.fullName,
          email: payload.email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, boggle: streaks }, dayKey);
      }

      const snap = await ref.get();
      const leaderboard = await buildBoggleLeaderboard(dayKey);
      await syncDayMedals(db, {
        gameKey: 'boggle',
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });
      res.status(200).json({
        practice: false,
        game: serializeBoggleGame(snap.data() || {}),
        leaderboard,
        totalPlayed: leaderboard.length,
        achievements,
      });
    } catch (error) {
      console.error('submitBoggleResult failed', error);
      res.status(500).json({ error: 'Failed to submit Boggle.' });
    }
  }),
);

// GET → daily Connections words + group hashes (titles included; word→group mapping is not).
exports.getDailyConnections = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getConnectionsDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const access = await enforceFunGameAccess('connections', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          totalPlayed: 0,
        });
        return;
      }
      const puzzle = await resolveConnectionsPuzzle(dayKey);
      const leaderboard = practice ? [] : await buildConnectionsLeaderboard(dayKey);

      let gameData = { dayKey, status: 'in_progress', mistakes: 0, solved: [] };
      if (!practice) {
        const snap = await db.collection('connections_games').doc(`${dayKey}_${session.profile.uid}`).get();
        if (snap.exists) gameData = snap.data() || gameData;
      }

      const finished = gameData.status === 'won' || gameData.status === 'lost';
      res.status(200).json({
        practice,
        weekend: false,
        rotation: access.rotation,
        puzzle: publicConnectionsPuzzle(puzzle, { reveal: finished }),
        game: serializeConnectionsGame(gameData, puzzle),
        leaderboard,
        totalPlayed: leaderboard.length,
      });
    } catch (error) {
      console.error('getDailyConnections failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Connections.' });
    }
  }),
);

// POST { guesses, startedAt?, durationMs?, dayKey? } → one write after local play finishes.
exports.submitConnectionsResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getConnectionsDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('connections', { dayKey, practice, sandbox });
      const puzzle = await resolveConnectionsPuzzle(dayKey);
      const evaluated = evaluateConnectionsGuesses(puzzle, req.body?.guesses || []);

      if (evaluated.status === 'in_progress') {
        res.status(400).json({ error: 'Finish the puzzle (solve all groups or use all mistakes) before submitting.' });
        return;
      }

      const clientDuration = Number(req.body?.durationMs);
      const clientStartedAt = typeof req.body?.startedAt === 'string' ? req.body.startedAt : null;
      const durationMs = Number.isFinite(clientDuration) && clientDuration >= 0
        ? Math.floor(clientDuration)
        : null;

      if (practice) {
        res.status(200).json({
          practice: true,
          game: serializeConnectionsGame({
            dayKey,
            status: evaluated.status,
            mistakes: evaluated.mistakes,
            solved: evaluated.solved,
            startedAt: clientStartedAt,
            durationMs,
            completedAt: new Date().toISOString(),
          }, puzzle),
          leaderboard: [],
          totalPlayed: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('connections_games').doc(gameId);
      const existing = await ref.get();
      if (existing.exists) {
        const prev = existing.data() || {};
        if (prev.status === 'won' || prev.status === 'lost') {
          const leaderboard = await buildConnectionsLeaderboard(dayKey);
          res.status(200).json({
            practice: false,
            game: serializeConnectionsGame(prev, puzzle),
            leaderboard,
            totalPlayed: leaderboard.length,
          });
          return;
        }
      }

      const payload = {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        dayKey,
        puzzleId: puzzle.id,
        status: evaluated.status,
        mistakes: evaluated.mistakes,
        solved: evaluated.solved,
        startedAt: clientStartedAt || null,
        durationMs,
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await ref.set(payload, { merge: true });

      let achievements = [];
      if (evaluated.status === 'won') {
        const streaks = await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName: payload.fullName,
          email: payload.email,
          gameKey: 'connections',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName: payload.fullName,
          email: payload.email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, connections: streaks }, dayKey);
      } else if (evaluated.status === 'lost') {
        const streaks = await recordFunStreakFail(db, {
          uid: session.profile.uid,
          fullName: payload.fullName,
          email: payload.email,
          gameKey: 'connections',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName: payload.fullName,
          email: payload.email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, connections: streaks }, dayKey);
      }

      const snap = await ref.get();
      const leaderboard = await buildConnectionsLeaderboard(dayKey);
      await syncDayMedals(db, {
        gameKey: 'connections',
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });
      res.status(200).json({
        practice: false,
        game: serializeConnectionsGame(snap.data() || {}, puzzle),
        leaderboard,
        totalPlayed: leaderboard.length,
        achievements,
      });
    } catch (error) {
      console.error('submitConnectionsResult failed', error);
      res.status(500).json({ error: 'Failed to submit Connections.' });
    }
  }),
);

// GET → daily Enclose puzzle + saved result / leaderboard.
exports.getDailyEnclose = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getEncloseDayKey();
      if (todayKey < ENCLOSE_LIVE_FROM && !(parseSandboxFlag(req) && canManagePortalAccess(session.profile))) {
        res.status(403).json({
          error: `Enclose goes live ${ENCLOSE_LIVE_FROM}. Today is practice-only (seed levels on the Fun tab).`,
          encloseLiveFrom: ENCLOSE_LIVE_FROM,
        });
        return;
      }
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const access = await enforceFunGameAccess('enclose', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          totalPlayed: 0,
        });
        return;
      }
      const puzzle = await resolveEnclosePuzzle(dayKey);
      const leaderboard = practice ? [] : await buildEncloseLeaderboard(dayKey);

      let gameData = { dayKey, status: 'in_progress', score: 0, walls: [] };
      if (!practice) {
        const snap = await db.collection('enclose_games').doc(`${dayKey}_${session.profile.uid}`).get();
        if (snap.exists) gameData = snap.data() || gameData;
      }

      res.status(200).json({
        practice,
        weekend: false,
        rotation: access.rotation,
        puzzle: publicEnclosePuzzle(puzzle),
        game: serializeEncloseGame(gameData),
        leaderboard,
        totalPlayed: leaderboard.length,
      });
    } catch (error) {
      console.error('getDailyEnclose failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Enclose.' });
    }
  }),
);

// POST { walls, startedAt?, durationMs?, dayKey? } → one write after enclose submit.
exports.submitEncloseResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getEncloseDayKey();
      if (todayKey < ENCLOSE_LIVE_FROM && !(parseSandboxFlag(req) && canManagePortalAccess(session.profile))) {
        res.status(403).json({
          error: `Enclose goes live ${ENCLOSE_LIVE_FROM}. Practice scores are not submitted.`,
          encloseLiveFrom: ENCLOSE_LIVE_FROM,
        });
        return;
      }
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('enclose', { dayKey, practice, sandbox });
      const puzzle = await resolveEnclosePuzzle(dayKey);
      const evaluated = evaluateEncloseSubmission(puzzle, req.body?.walls || []);

      const clientDuration = Number(req.body?.durationMs);
      const clientStartedAt = typeof req.body?.startedAt === 'string' ? req.body.startedAt : null;
      const durationMs = Number.isFinite(clientDuration) && clientDuration >= 0
        ? Math.floor(clientDuration)
        : null;

      if (practice) {
        res.status(200).json({
          practice: true,
          game: serializeEncloseGame({
            dayKey,
            status: evaluated.status,
            score: evaluated.score,
            escaped: evaluated.escaped,
            walls: evaluated.walls,
            breakdown: evaluated.breakdown,
            startedAt: clientStartedAt,
            durationMs,
            completedAt: new Date().toISOString(),
          }),
          leaderboard: [],
          totalPlayed: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('enclose_games').doc(gameId);
      const existing = await ref.get();
      if (existing.exists) {
        const prev = existing.data() || {};
        if (prev.status === 'won' || prev.status === 'lost') {
          const leaderboard = await buildEncloseLeaderboard(dayKey);
          res.status(200).json({
            practice: false,
            game: serializeEncloseGame(prev),
            leaderboard,
            totalPlayed: leaderboard.length,
          });
          return;
        }
      }

      const payload = {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        dayKey,
        puzzleId: puzzle.id,
        status: evaluated.status,
        score: evaluated.score,
        escaped: evaluated.escaped,
        walls: evaluated.walls,
        breakdown: evaluated.breakdown,
        startedAt: clientStartedAt || null,
        durationMs,
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await ref.set(payload, { merge: true });

      let achievements = [];
      if (evaluated.status === 'won') {
        const streaks = await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName: payload.fullName,
          email: payload.email,
          gameKey: 'enclose',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName: payload.fullName,
          email: payload.email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, enclose: streaks }, dayKey);
      } else if (evaluated.status === 'lost') {
        const streaks = await recordFunStreakFail(db, {
          uid: session.profile.uid,
          fullName: payload.fullName,
          email: payload.email,
          gameKey: 'enclose',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName: payload.fullName,
          email: payload.email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, enclose: streaks }, dayKey);
      }

      const snap = await ref.get();
      const leaderboard = await buildEncloseLeaderboard(dayKey);
      await syncDayMedals(db, {
        gameKey: 'enclose',
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });
      res.status(200).json({
        practice: false,
        game: serializeEncloseGame(snap.data() || {}),
        leaderboard,
        totalPlayed: leaderboard.length,
        achievements,
      });
    } catch (error) {
      console.error('submitEncloseResult failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit Enclose.' });
    }
  }),
);

// GET → daily Letter Box puzzle + saved result / leaderboard.
exports.getDailyLetterbox = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLetterboxDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < LETTERBOX_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Letter Box goes live ${LETTERBOX_LIVE_FROM}. Practice is available on the Fun tab and Fun Admin Dev tab.`,
          letterboxLiveFrom: LETTERBOX_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const access = await enforceFunGameAccess('letterbox', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          totalSolved: 0,
        });
        return;
      }

      const puzzle = getLetterboxPuzzleForDay(dayKey);
      const leaderboard = practice ? [] : await buildLetterboxLeaderboard(dayKey);

      let gameData = {
        dayKey,
        status: 'in_progress',
        words: [],
        wordCount: 0,
        letterCount: 0,
        par: puzzle.par,
      };
      if (!practice) {
        const snap = await db.collection('letterbox_games').doc(`${dayKey}_${session.profile.uid}`).get();
        if (snap.exists) gameData = snap.data() || gameData;
      }

      const won = gameData.status === 'won';
      res.status(200).json({
        practice,
        weekend: false,
        rotation: access.rotation,
        letterboxLiveFrom: LETTERBOX_LIVE_FROM,
        puzzle: publicLetterboxPuzzle(puzzle, { reveal: won }),
        game: serializeLetterboxGame(gameData, { includeSolution: won, puzzle }),
        leaderboard,
        totalSolved: leaderboard.length,
      });
    } catch (error) {
      console.error('getDailyLetterbox failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Letter Box.' });
    }
  }),
);

// POST { words, startedAt?, durationMs?, dayKey?, sandbox? } → submit Letter Box chain (win on full cover).
exports.submitLetterboxResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLetterboxDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < LETTERBOX_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Letter Box goes live ${LETTERBOX_LIVE_FROM}. Practice scores are not submitted.`,
          letterboxLiveFrom: LETTERBOX_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('letterbox', { dayKey, practice, sandbox });

      const puzzle = getLetterboxPuzzleForDay(dayKey);
      const bucket = admin.storage().bucket();
      const evaluated = await evaluateLetterboxChain(puzzle, req.body?.words || [], { bucket });

      if (evaluated.status === 'invalid') {
        res.status(400).json({
          error: evaluated.reason === 'dictionary'
            ? 'That word is not in the dictionary.'
            : evaluated.reason === 'sides'
              ? 'Consecutive letters cannot share a side.'
              : evaluated.reason === 'chain'
                ? 'Each word must start with the previous word’s last letter.'
                : 'Invalid word chain.',
          reason: evaluated.reason,
        });
        return;
      }

      if (!evaluated.solved) {
        res.status(400).json({
          error: 'Use every letter on the square at least once to solve.',
          game: serializeLetterboxGame({
            dayKey,
            status: 'in_progress',
            words: evaluated.words,
            wordCount: evaluated.wordCount,
            letterCount: evaluated.letterCount,
            usedLetters: evaluated.usedLetters,
            par: puzzle.par,
          }),
        });
        return;
      }

      const clientDuration = Number(req.body?.durationMs);
      const clientStartedAt = typeof req.body?.startedAt === 'string' ? req.body.startedAt : null;
      const durationMs = Number.isFinite(clientDuration) && clientDuration >= 0
        ? Math.floor(clientDuration)
        : null;

      if (practice || sandbox) {
        res.status(200).json({
          practice: true,
          sandbox: Boolean(sandbox),
          game: serializeLetterboxGame({
            dayKey,
            status: 'won',
            words: evaluated.words,
            wordCount: evaluated.wordCount,
            letterCount: evaluated.letterCount,
            usedLetters: evaluated.usedLetters,
            par: puzzle.par,
            startedAt: clientStartedAt,
            durationMs,
            completedAt: new Date().toISOString(),
          }, { includeSolution: true, puzzle }),
          puzzle: publicLetterboxPuzzle(puzzle, { reveal: true }),
          leaderboard: [],
          totalSolved: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('letterbox_games').doc(gameId);
      const existing = await ref.get();
      if (existing.exists && existing.data()?.status === 'won') {
        const leaderboard = await buildLetterboxLeaderboard(dayKey);
        res.status(200).json({
          practice: false,
          game: serializeLetterboxGame(existing.data() || {}, { includeSolution: true, puzzle }),
          puzzle: publicLetterboxPuzzle(puzzle, { reveal: true }),
          leaderboard,
          totalSolved: leaderboard.length,
        });
        return;
      }

      const payload = {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        dayKey,
        puzzleId: puzzle.id,
        status: 'won',
        words: evaluated.words,
        wordCount: evaluated.wordCount,
        letterCount: evaluated.letterCount,
        usedLetters: evaluated.usedLetters,
        par: puzzle.par,
        atOrUnderPar: Boolean(evaluated.atOrUnderPar),
        startedAt: clientStartedAt || null,
        durationMs,
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await ref.set(payload, { merge: true });

      const streaks = await recordFunStreakWin(db, {
        uid: session.profile.uid,
        fullName: payload.fullName,
        email: payload.email,
        gameKey: 'letterbox',
        dayKey,
        FieldValue: admin.firestore.FieldValue,
      });
      const all = await loadFunStreaks(db, session.profile.uid, {
        todayKey: dayKey,
        fullName: payload.fullName,
        email: payload.email,
        FieldValue: admin.firestore.FieldValue,
      });
      const achievements = serializeAchievements({ ...all, letterbox: streaks }, dayKey);

      const snap = await ref.get();
      const leaderboard = await buildLetterboxLeaderboard(dayKey);
      await syncDayMedals(db, {
        gameKey: 'letterbox',
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });

      res.status(200).json({
        practice: false,
        game: serializeLetterboxGame(snap.data() || {}, { includeSolution: true, puzzle }),
        puzzle: publicLetterboxPuzzle(puzzle, { reveal: true }),
        leaderboard,
        totalSolved: leaderboard.length,
        achievements,
      });
    } catch (error) {
      console.error('submitLetterboxResult failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit Letter Box.' });
    }
  }),
);

// GET → daily Pipes puzzle + saved result / leaderboard.
exports.getDailyPipes = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getPipesDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < PIPES_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Pipes goes live ${PIPES_LIVE_FROM}.`,
          pipesLiveFrom: PIPES_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const access = await enforceFunGameAccess('pipes', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          totalSolved: 0,
        });
        return;
      }

      const puzzle = getPipesPuzzleForDay(dayKey);
      const leaderboard = practice ? [] : await buildPipesLeaderboard(dayKey);

      let gameData = {
        dayKey,
        status: 'in_progress',
        moves: 0,
      };
      if (!practice) {
        const snap = await db.collection('pipes_games').doc(`${dayKey}_${session.profile.uid}`).get();
        if (snap.exists) gameData = snap.data() || gameData;
      }

      const won = gameData.status === 'won';
      res.status(200).json({
        practice,
        weekend: false,
        rotation: access.rotation,
        pipesLiveFrom: PIPES_LIVE_FROM,
        puzzle: publicPipesPuzzle(puzzle),
        game: serializePipesGame(gameData, { includeRotations: won }),
        leaderboard,
        totalSolved: leaderboard.length,
      });
    } catch (error) {
      console.error('getDailyPipes failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Pipes.' });
    }
  }),
);

// POST { rotations, moves?, startedAt?, durationMs?, dayKey?, sandbox? } → win when every tile is filled.
exports.submitPipesResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getPipesDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < PIPES_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Pipes goes live ${PIPES_LIVE_FROM}. Practice scores are not submitted.`,
          pipesLiveFrom: PIPES_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('pipes', { dayKey, practice, sandbox });

      const puzzle = getPipesPuzzleForDay(dayKey);
      const evaluated = evaluatePipesRotations(puzzle, req.body?.rotations || []);
      if (!evaluated.solved) {
        res.status(400).json({
          error: 'Fill every tile with water — rotate until the whole board is one connected network.',
          filledTiles: evaluated.filledTiles,
          totalTiles: evaluated.totalTiles,
        });
        return;
      }

      const clientDuration = Number(req.body?.durationMs);
      const clientStartedAt = typeof req.body?.startedAt === 'string' ? req.body.startedAt : null;
      const durationMs = Number.isFinite(clientDuration) && clientDuration >= 0
        ? Math.floor(clientDuration)
        : null;
      const moves = Math.max(0, Math.floor(Number(req.body?.moves) || 0));

      if (practice || sandbox) {
        res.status(200).json({
          practice: true,
          sandbox: Boolean(sandbox),
          game: serializePipesGame({
            dayKey,
            status: 'won',
            moves,
            rotations: evaluated.rotations,
            startedAt: clientStartedAt,
            durationMs,
            completedAt: new Date().toISOString(),
          }, { includeRotations: true }),
          puzzle: publicPipesPuzzle(puzzle),
          leaderboard: [],
          totalSolved: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('pipes_games').doc(gameId);
      const existing = await ref.get();
      if (existing.exists && existing.data()?.status === 'won') {
        const leaderboard = await buildPipesLeaderboard(dayKey);
        res.status(200).json({
          practice: false,
          game: serializePipesGame(existing.data() || {}, { includeRotations: true }),
          puzzle: publicPipesPuzzle(puzzle),
          leaderboard,
          totalSolved: leaderboard.length,
        });
        return;
      }

      const payload = {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        dayKey,
        puzzleId: puzzle.id,
        status: 'won',
        moves,
        rotations: evaluated.rotations,
        startedAt: clientStartedAt || null,
        durationMs,
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await ref.set(payload, { merge: true });

      const streaks = await recordFunStreakWin(db, {
        uid: session.profile.uid,
        fullName: payload.fullName,
        email: payload.email,
        gameKey: 'pipes',
        dayKey,
        FieldValue: admin.firestore.FieldValue,
      });
      const all = await loadFunStreaks(db, session.profile.uid, {
        todayKey: dayKey,
        fullName: payload.fullName,
        email: payload.email,
        FieldValue: admin.firestore.FieldValue,
      });
      const achievements = serializeAchievements({ ...all, pipes: streaks }, dayKey);

      const snap = await ref.get();
      const leaderboard = await buildPipesLeaderboard(dayKey);
      await syncDayMedals(db, {
        gameKey: 'pipes',
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });

      res.status(200).json({
        practice: false,
        game: serializePipesGame(snap.data() || {}, { includeRotations: true }),
        puzzle: publicPipesPuzzle(puzzle),
        leaderboard,
        totalSolved: leaderboard.length,
        achievements,
      });
    } catch (error) {
      console.error('submitPipesResult failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit Pipes.' });
    }
  }),
);

// GET → daily Toolbox Kick saved result / leaderboard (one round per day).
exports.getDailyToolboxKick = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getToolboxKickDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < TOOLBOX_KICK_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Little Dicks Toolbox goes live ${TOOLBOX_KICK_LIVE_FROM}.`,
          toolboxKickLiveFrom: TOOLBOX_KICK_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const access = await enforceFunGameAccess('toolboxkick', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          totalSolved: 0,
        });
        return;
      }

      const { leaderboard, allTimeRecord, allTimeTop10, personalBests } = practice
        ? { leaderboard: [], allTimeRecord: null, allTimeTop10: [], personalBests: new Map() }
        : await buildToolboxKickLeaderboardBundle(dayKey);
      let gameData = {
        dayKey,
        status: 'ready',
        distanceM: 0,
      };
      const punished = isToolboxPunishedProfile(session.profile);
      if (!practice) {
        const ref = db.collection('toolbox_kick_games').doc(`${dayKey}_${session.profile.uid}`);
        const snap = await ref.get();
        if (snap.exists) {
          gameData = snap.data() || gameData;
          const freshBonusReopen = Boolean(
            gameData.bonusReopenReason
            && (!Array.isArray(gameData.attempts) || gameData.attempts.length === 0),
          );
          // Mid-round reload: log an extra run for investigation — do NOT auto-punish.
          // Fresh bonus-reopened rounds should NOT count as reloads.
          const midRound = !freshBonusReopen && (
            gameData.status === 'in_progress'
            || (gameData.status === 'won' && gameData.roundComplete === false)
          );
          if (midRound) {
            const runPatch = markToolboxKickExtraRun(gameData, {
              FieldValue: admin.firestore.FieldValue,
              reason: 'reload',
            });
            const punishPatch = punished || gameData.punished ? { punished: true } : {};
            await ref.set({ ...runPatch, ...punishPatch }, { merge: true });
            gameData = { ...gameData, ...runPatch, ...punishPatch };
          } else if (punished && !gameData.punished) {
            await ref.set({ punished: true }, { merge: true });
            gameData = { ...gameData, punished: true };
          }
        }
      }

      const powerSnap = await db.collection(SUPER_RAGE_COLLECTION).doc(session.profile.uid).get();
      const superRage = getSuperRageStatus(
        powerSnap.exists ? powerSnap.data() || {} : {},
        dayKey,
      );
      const wallet = await getWallet(db, session.profile.uid);
      const cosmeticsSnap = await db.collection(TOOLBOX_COSMETICS_COLLECTION).doc(session.profile.uid).get();
      const cosmetics = normalizeToolboxCosmetics(cosmeticsSnap.exists ? cosmeticsSnap.data() || {} : {});
      const yardForecast = getDailyYardForecast(dayKey);
      const bounties = getDailyBounties(dayKey);
      const bountyLedgerSnaps = await Promise.all(
        bounties.map((b) => db.collection('coin_ledger').doc(
          sanitizeIdempotencyKey(`toolboxkick:bounty:${dayKey}:${session.profile.uid}:${b.id}`),
        ).get()),
      );
      const claimedBounties = bounties
        .filter((_, idx) => bountyLedgerSnaps[idx]?.exists)
        .map((b) => b.id);

      res.status(200).json({
        practice,
        weekend: false,
        rotation: access.rotation,
        toolboxKickLiveFrom: TOOLBOX_KICK_LIVE_FROM,
        game: serializeToolboxKickGame({
          ...gameData,
          punished: Boolean(gameData.punished) || punished,
        }),
        punished,
        leaderboard,
        allTimeRecord: practice ? null : allTimeRecord,
        personalBestM: practice ? 0 : (Number(personalBests?.get(session.profile.uid)?.distanceM) || 0),
        allTimeTop10: practice ? [] : allTimeTop10,
        totalSolved: leaderboard.length,
        superRage,
        walletBalance: wallet.balance,
        doubleSpeedCost: 250,
        yardForecast,
        bounties,
        claimedBounties,
        cosmetics,
      });
    } catch (error) {
      console.error('getDailyToolboxKick failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Little Dicks Toolbox.' });
    }
  }),
);

// POST { mode, distanceM, attempts?, dayKey?, sandbox? } → one competitive round per day.
exports.submitToolboxKickResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getToolboxKickDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < TOOLBOX_KICK_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Little Dicks Toolbox goes live ${TOOLBOX_KICK_LIVE_FROM}. Practice scores are not submitted.`,
          toolboxKickLiveFrom: TOOLBOX_KICK_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('toolboxkick', { dayKey, practice, sandbox });

      const mode = normalizeToolboxKickMode(req.body?.mode);
      const distanceM = clampToolboxKickDistance(req.body?.distanceM);
      const attempts = Array.isArray(req.body?.attempts)
        ? req.body.attempts.map((n) => clampToolboxKickDistance(n)).slice(0, 3)
        : [distanceM];
      const energyDrinkUsed = req.body?.energyDrinkUsed === true || req.body?.energyDrinkUsed === 'true';
      if (!Number.isFinite(Number(req.body?.distanceM))) {
        res.status(400).json({ error: 'Need a valid distance.' });
        return;
      }

      if (practice || sandbox) {
        res.status(200).json({
          practice: true,
          sandbox: Boolean(sandbox),
          game: serializeToolboxKickGame({
            dayKey,
            status: 'won',
            mode,
            distanceM,
            attempts,
            energyDrinkUsed,
            completedAt: new Date().toISOString(),
          }),
          leaderboard: [],
          totalSolved: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('toolbox_kick_games').doc(gameId);
      const existing = await ref.get();
      const existingData = existing.exists ? existing.data() || {} : {};
      const punished = Boolean(existingData.punished) || isToolboxPunishedProfile(session.profile);
      const incomingHighlights = sanitizeToolboxHighlights(req.body?.highlights);
      const existingHighlights = existingData.highlights
        ? sanitizeToolboxHighlights(existingData.highlights)
        : null;
      const prevMaxFlash = Number(existingHighlights?.maxFlashMph) || 0;
      const incMaxFlash = Number(incomingHighlights?.maxFlashMph) || 0;
      const mergedMaxFlashMph = Math.max(prevMaxFlash, incMaxFlash);
      const mergedFlashLocation = incMaxFlash >= prevMaxFlash && incomingHighlights?.flashLocation
        ? incomingHighlights.flashLocation
        : (existingHighlights?.flashLocation || incomingHighlights?.flashLocation || '');
      const bonusGoGranted = Boolean(existingData.bonusGoGranted)
        || (Boolean(req.body?.bonusGoGranted) && mergedMaxFlashMph > 250);
      const maxAttempts = (mode === 'allOrNothing' ? 1 : 3) + (bonusGoGranted ? 1 : 0);
      // Honour client finalize; also finalize once all attempts are in.
      // Do NOT force-finalize non-tracked games — every attempt is saved as a partial.
      const finalize = req.body?.finalize === true
        || req.body?.finalize === 'true'
        || attempts.length >= maxAttempts;
      const fullyDone = isToolboxKickRoundFullyDone(existingData);

      if (existing.exists && fullyDone) {
        const { leaderboard, allTimeRecord, allTimeTop10 } = await buildToolboxKickLeaderboardBundle(dayKey);
        res.status(200).json({
          practice: false,
          game: serializeToolboxKickGame(existingData),
          leaderboard,
          allTimeRecord,
          allTimeTop10,
          totalSolved: leaderboard.length,
          alreadySubmitted: true,
        });
        return;
      }

      const midRoundOpen = existingData.status === 'in_progress'
        || (existingData.status === 'won' && existingData.roundComplete === false);
      if (!existing.exists || !midRoundOpen) {
        res.status(409).json({
          error: 'Start your round first by picking a mode.',
          needStart: true,
        });
        return;
      }

      const prevBest = clampToolboxKickDistance(existingData.distanceM);
      const bestDistance = Math.max(prevBest, distanceM);
      const mergedAttempts = attempts.length
        ? attempts
        : (Array.isArray(existingData.attempts) ? existingData.attempts : []);
      const baseHighlights = (incomingHighlights && (distanceM >= prevBest || !existingHighlights))
        ? incomingHighlights
        : existingHighlights;
      const speedTicketReward = bonusGoGranted
        ? 'bonus_go'
        : (mergedMaxFlashMph > 0 ? 'coins' : '');
      const nextHighlights = (baseHighlights || mergedMaxFlashMph > 0)
        ? {
          ...(baseHighlights || { peakMph: 0, peakAltM: 0, maxCombo: 0, landmark: '', badges: [] }),
          ...(mergedMaxFlashMph > 0 ? { maxFlashMph: mergedMaxFlashMph } : {}),
          ...(mergedFlashLocation ? { flashLocation: mergedFlashLocation } : {}),
          ...(speedTicketReward ? { speedTicketReward } : {}),
        }
        : null;

      const payload = {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        dayKey,
        status: 'won',
        mode,
        distanceM: bestDistance,
        attempts: mergedAttempts,
        energyDrinkUsed: Boolean(energyDrinkUsed || existingData.energyDrinkUsed),
        bonusGoGranted,
        caughtCheating: false,
        punished,
        roundComplete: finalize,
        runCount: Math.max(1, Math.floor(Number(existingData.runCount) || 1)),
        reloadCount: Math.max(0, Math.floor(Number(existingData.reloadCount) || 0)),
        forfeited: false,
        forfeitReason: null,
        ...(nextHighlights ? { highlights: nextHighlights } : {}),
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await ref.set(payload, { merge: true });

      let achievements = undefined;
      if (finalize) {
        const streaks = await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName: payload.fullName,
          email: payload.email,
          gameKey: 'toolboxkick',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName: payload.fullName,
          email: payload.email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, toolboxkick: streaks }, dayKey);
      }

      const snap = await ref.get();
      const { leaderboard, allTimeRecord, allTimeTop10 } = await buildToolboxKickLeaderboardBundle(dayKey);
      await syncDayMedals(db, {
        gameKey: 'toolboxkick',
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });

      res.status(200).json({
        practice: false,
        game: serializeToolboxKickGame(snap.data() || {}),
        leaderboard,
        allTimeRecord,
        allTimeTop10,
        totalSolved: leaderboard.length,
        partial: !finalize,
        ...(achievements ? { achievements } : {}),
        superRage: getSuperRageStatus(
          (await db.collection(SUPER_RAGE_COLLECTION).doc(session.profile.uid).get()).data() || {},
          dayKey,
        ),
      });
    } catch (error) {
      console.error('submitToolboxKickResult failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit Little Dicks Toolbox.' });
    }
  }),
);

/**
 * POST { slot, dayKey?, amount? }
 * Mid-flight coin pickup (Dick's Toolbox 2.0). Idempotent per day+slot.
 */
exports.claimToolboxKickFlightCoin = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const todayKey = getToolboxKickDayKey();
      const dayKey = String(req.body?.dayKey || todayKey).slice(0, 20) || todayKey;
      const slot = Math.floor(Number(req.body?.slot));
      if (!Number.isFinite(slot) || slot < 0 || slot > 200) {
        res.status(400).json({ error: 'Invalid coin slot.' });
        return;
      }
      const rawSource = String(req.body?.source || '').trim();
      const reason = rawSource === 'socket_10mm'
        ? 'toolbox_socket_10mm'
        : rawSource === 'speed_cam'
          ? 'toolbox_speed_cam'
          : 'toolbox_flight_coin';
      const amount = Math.min(15, Math.max(1, Math.floor(Number(req.body?.amount) || 5)));
      const uid = session.profile.uid;
      const result = await awardCoins(db, {
        uid,
        amount,
        reason,
        idempotencyKey: `toolboxkick:${reason}:${dayKey}:${uid}:${slot}`,
        FieldValue: admin.firestore.FieldValue,
        fullName: session.profile.fullName || session.profile.email || '',
        meta: {
          gameKey: 'toolboxkick',
          dayKey,
          source: rawSource || 'flight_pickup',
          refType: reason,
          refId: `${dayKey}:${slot}`,
        },
      });
      res.status(200).json({
        awarded: Boolean(result.awarded),
        amount: result.awarded ? result.amount : 0,
        balance: result.balance,
        coinsAwarded: result.awarded
          ? [{ amount: result.amount, reason: result.reason }]
          : [],
      });
    } catch (error) {
      console.error('claimToolboxKickFlightCoin failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to claim flight coin.' });
    }
  }),
);

// POST { mode, dayKey? } → lock today's competitive round (reload mid-round = caught cheating).
exports.startToolboxKickRound = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getToolboxKickDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < TOOLBOX_KICK_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Little Dicks Toolbox goes live ${TOOLBOX_KICK_LIVE_FROM}.`,
          toolboxKickLiveFrom: TOOLBOX_KICK_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('toolboxkick', { dayKey, practice, sandbox });

      const mode = normalizeToolboxKickMode(req.body?.mode);

      if (practice || sandbox) {
        res.status(200).json({
          practice: true,
          sandbox: Boolean(sandbox),
          game: serializeToolboxKickGame({
            dayKey,
            status: 'in_progress',
            mode,
            distanceM: 0,
            startedAt: new Date().toISOString(),
          }),
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('toolbox_kick_games').doc(gameId);
      const existing = await ref.get();
      const existingData = existing.exists ? existing.data() || {} : null;
      const punished = isToolboxPunishedProfile(session.profile)
        || Boolean(existingData?.punished);

      if (existingData && isToolboxKickRoundFullyDone(existingData)) {
        const { leaderboard, allTimeRecord, allTimeTop10 } = await buildToolboxKickLeaderboardBundle(dayKey);
        res.status(200).json({
          practice: false,
          game: serializeToolboxKickGame({ ...existingData, punished }),
          leaderboard,
          allTimeRecord,
          allTimeTop10,
          totalSolved: leaderboard.length,
          alreadySubmitted: true,
          punished,
        });
        return;
      }

      // Already locked / mid round (usually after F5) → log extra run, resume without nerf.
      // Fresh bonus-reopened players can pick mode cleanly without incrementing reloadCount.
      const midRound = existingData?.status === 'in_progress'
        || (existingData?.status === 'won' && existingData?.roundComplete === false);
      if (midRound) {
        const freshBonusReopen = Boolean(
          existingData?.bonusReopenReason
          && (!Array.isArray(existingData.attempts) || existingData.attempts.length === 0),
        );
        if (freshBonusReopen) {
          await ref.set({
            punished: Boolean(punished || existingData.punished),
            mode,
            status: clampToolboxKickDistance(existingData.distanceM) !== 0 || existingData.status === 'won'
              ? 'won'
              : 'in_progress',
            roundComplete: false,
            bonusReopenReason: null,
            bonusReopenUsed: true,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          }, { merge: true });
          const snap = await ref.get();
          res.status(200).json({
            practice: false,
            game: serializeToolboxKickGame(snap.data() || { ...existingData, mode, punished }),
            locked: true,
            bonusRound: true,
            punished,
          });
          return;
        }
        const runPatch = markToolboxKickExtraRun(existingData, {
          FieldValue: admin.firestore.FieldValue,
          reason: 'restart',
        });
        await ref.set({
          ...runPatch,
          punished: Boolean(punished || existingData.punished),
          mode: normalizeToolboxKickMode(existingData.mode || mode),
          // Keep "won" if they already have a board score so the day leaderboard
          // still shows their best while roundComplete is false (extra goes).
          status: clampToolboxKickDistance(existingData.distanceM) !== 0 || existingData.status === 'won'
            ? 'won'
            : 'in_progress',
          roundComplete: false,
        }, { merge: true });
        const snap = await ref.get();
        res.status(200).json({
          practice: false,
          game: serializeToolboxKickGame(snap.data() || { ...existingData, ...runPatch, punished }),
          locked: true,
          extraRun: true,
          punished,
        });
        return;
      }

      const payload = {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        dayKey,
        status: 'in_progress',
        mode,
        distanceM: 0,
        attempts: [],
        energyDrinkUsed: false,
        caughtCheating: false,
        punished: Boolean(punished),
        roundComplete: false,
        runCount: 1,
        reloadCount: 0,
        runs: [{
          at: new Date().toISOString(),
          reason: 'start',
          distanceMAtTime: 0,
          attemptsAtTime: [],
        }],
        forfeited: false,
        startedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await ref.set(payload, { merge: true });
      const snap = await ref.get();

      res.status(200).json({
        practice: false,
        game: serializeToolboxKickGame(snap.data() || payload),
        locked: true,
        punished,
      });
    } catch (error) {
      console.error('startToolboxKickRound failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to start Little Dicks Toolbox.' });
    }
  }),
);

// POST → drink this week’s energy drink (one Super Rage; refills Monday).
exports.activateToolboxSuperRage = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getToolboxKickDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < TOOLBOX_KICK_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Little Dicks Toolbox goes live ${TOOLBOX_KICK_LIVE_FROM}.`,
          toolboxKickLiveFrom: TOOLBOX_KICK_LIVE_FROM,
        });
        return;
      }
      if (!sandbox) {
        await enforceFunGameAccess('toolboxkick', {
          dayKey: todayKey,
          practice: false,
          sandbox: false,
        });
      }

      const ref = db.collection(SUPER_RAGE_COLLECTION).doc(session.profile.uid);
      const result = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const data = snap.exists ? snap.data() || {} : {};
        const status = getSuperRageStatus(data, todayKey);
        if (!status.available) {
          const err = new Error(
            `Energy drink empty — everyone gets a fresh one Monday${status.refillDayKey ? ` (${status.refillDayKey})` : ''}.`,
          );
          err.status = 409;
          err.superRage = status;
          throw err;
        }
        const weekKey = status.weekKey;
        const payload = {
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || 'Colleague',
          email: session.profile.email || '',
          lastUsedAt: admin.firestore.FieldValue.serverTimestamp(),
          lastUsedDayKey: todayKey,
          lastUsedWeekKey: weekKey,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };
        tx.set(ref, payload, { merge: true });
        return getSuperRageStatus({
          lastUsedDayKey: todayKey,
          lastUsedWeekKey: weekKey,
          lastUsedAt: new Date(),
        }, todayKey);
      });

      res.status(200).json({
        ok: true,
        superRage: result,
      });
    } catch (error) {
      if (error.superRage) {
        res.status(error.status || 409).json({
          error: error.message || 'Energy drink already used this week.',
          superRage: error.superRage,
        });
        return;
      }
      console.error('activateToolboxSuperRage failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to activate energy drink.' });
    }
  }),
);

const TOOLBOX_DOUBLE_SPEED_COST = 250;

// POST { purchaseId } → spend 250 portal coins for ×2 launch speed on the next kick.
exports.buyToolboxKickDoubleSpeed = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getToolboxKickDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < TOOLBOX_KICK_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Little Dicks Toolbox goes live ${TOOLBOX_KICK_LIVE_FROM}.`,
          toolboxKickLiveFrom: TOOLBOX_KICK_LIVE_FROM,
        });
        return;
      }
      if (!sandbox) {
        await enforceFunGameAccess('toolboxkick', {
          dayKey: todayKey,
          practice: false,
          sandbox: false,
        });
      }

      const purchaseId = sanitizeIdempotencyKey(
        String(req.body?.purchaseId || '').trim() || `${Date.now()}`,
      );
      if (!purchaseId) {
        res.status(400).json({ error: 'purchaseId is required.' });
        return;
      }

      const uid = session.profile.uid;
      const spend = await spendCoins(db, {
        uid,
        amount: TOOLBOX_DOUBLE_SPEED_COST,
        reason: 'toolbox_double_speed',
        idempotencyKey: `toolboxkick:double_speed:${todayKey}:${uid}:${purchaseId}`,
        FieldValue: admin.firestore.FieldValue,
        fullName: session.profile.fullName || session.profile.email || '',
        meta: {
          gameKey: 'toolboxkick',
          source: 'double_speed_purchase',
          dayKey: todayKey,
          refType: 'toolbox_double_speed',
          refId: purchaseId,
        },
      });

      if (spend.error === 'insufficient_funds') {
        res.status(400).json({
          error: `Not enough coins — double speed costs ${TOOLBOX_DOUBLE_SPEED_COST}.`,
          walletBalance: spend.balance,
          cost: TOOLBOX_DOUBLE_SPEED_COST,
        });
        return;
      }
      if (!spend.spent && !spend.duplicate) {
        res.status(500).json({
          error: 'Could not spend coins for double speed.',
          walletBalance: spend.balance,
        });
        return;
      }

      res.status(200).json({
        ok: true,
        spent: Boolean(spend.spent),
        duplicate: Boolean(spend.duplicate),
        cost: TOOLBOX_DOUBLE_SPEED_COST,
        walletBalance: spend.balance,
        doubleSpeed: { armed: true },
      });
    } catch (error) {
      console.error('buyToolboxKickDoubleSpeed failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to buy double speed.' });
    }
  }),
);


// POST { bountyId, dayKey? } → claim a daily side bounty coin reward (idempotent).
exports.claimToolboxKickBounty = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const todayKey = getToolboxKickDayKey();
      const dayKey = String(req.body?.dayKey || todayKey).slice(0, 20) || todayKey;
      const bountyId = String(req.body?.bountyId || '').trim();
      const todayBounties = getDailyBounties(dayKey);
      const bounty = todayBounties.find((b) => b.id === bountyId);
      if (!bounty) {
        res.status(400).json({ error: 'Bounty not active today.' });
        return;
      }
      const uid = session.profile.uid;
      const result = await awardCoins(db, {
        uid,
        amount: bounty.coins,
        reason: 'toolbox_bounty',
        idempotencyKey: `toolboxkick:bounty:${dayKey}:${uid}:${bounty.id}`,
        FieldValue: admin.firestore.FieldValue,
        fullName: session.profile.fullName || session.profile.email || '',
        meta: {
          gameKey: 'toolboxkick',
          dayKey,
          source: 'daily_bounty',
          refType: 'toolbox_bounty',
          refId: `${dayKey}:${bounty.id}`,
        },
      });
      res.status(200).json({
        awarded: Boolean(result.awarded),
        amount: result.awarded ? result.amount : 0,
        balance: result.balance,
        bountyId: bounty.id,
        coinsAwarded: result.awarded
          ? [{ amount: result.amount, reason: result.reason }]
          : [],
      });
    } catch (error) {
      console.error('claimToolboxKickBounty failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to claim bounty.' });
    }
  }),
);

// POST { action: 'buy'|'equip', category: 'skin'|'trail', itemId } → cosmetic shop.
exports.toolboxKickCosmetics = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const uid = session.profile.uid;
      const action = String(req.body?.action || '').trim();
      const category = String(req.body?.category || '').trim();
      const itemId = String(req.body?.itemId || '').trim();
      const catalog = category === 'skin'
        ? TOOLBOX_SKINS_CATALOG
        : category === 'trail'
          ? TOOLBOX_TRAILS_CATALOG
          : null;
      if (!catalog || !catalog[itemId]) {
        res.status(400).json({ error: 'Unknown cosmetic item.' });
        return;
      }
      if (action !== 'buy' && action !== 'equip') {
        res.status(400).json({ error: 'Invalid action.' });
        return;
      }

      const item = catalog[itemId];
      const ref = db.collection(TOOLBOX_COSMETICS_COLLECTION).doc(uid);
      const snap = await ref.get();
      const current = normalizeToolboxCosmetics(snap.exists ? snap.data() || {} : {});
      const ownedField = category === 'skin' ? 'ownedSkins' : 'ownedTrails';
      const equippedField = category === 'skin' ? 'equippedSkin' : 'equippedTrail';
      const ownedList = [...current[ownedField]];
      let walletBalance = (await getWallet(db, uid)).balance;

      if (action === 'equip') {
        if (!ownedList.includes(itemId) && item.cost > 0) {
          res.status(403).json({ error: 'You do not own this item yet.' });
          return;
        }
        const nextOwned = [...new Set([...ownedList, itemId])];
        await ref.set({
          [ownedField]: nextOwned,
          [equippedField]: itemId,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
        res.status(200).json({
          ok: true,
          cosmetics: normalizeToolboxCosmetics({ ...current, [ownedField]: nextOwned, [equippedField]: itemId }),
          walletBalance,
        });
        return;
      }

      // action === 'buy'
      if (ownedList.includes(itemId) || item.cost === 0) {
        const nextOwned = [...new Set([...ownedList, itemId])];
        await ref.set({
          [ownedField]: nextOwned,
          [equippedField]: itemId,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
        res.status(200).json({
          ok: true,
          cosmetics: normalizeToolboxCosmetics({ ...current, [ownedField]: nextOwned, [equippedField]: itemId }),
          walletBalance,
        });
        return;
      }

      const spend = await spendCoins(db, {
        uid,
        amount: item.cost,
        reason: 'toolbox_cosmetic',
        idempotencyKey: `toolboxkick:cosmetic:${uid}:${category}:${itemId}`,
        FieldValue: admin.firestore.FieldValue,
        fullName: session.profile.fullName || session.profile.email || '',
        meta: {
          gameKey: 'toolboxkick',
          source: 'cosmetic_shop',
          refType: `toolbox_${category}`,
          refId: itemId,
        },
      });
      walletBalance = spend.balance;
      if (spend.error === 'insufficient_funds') {
        res.status(400).json({
          error: `Not enough coins — ${item.name} costs ${item.cost}.`,
          walletBalance,
        });
        return;
      }
      if (!spend.spent && !spend.duplicate) {
        res.status(500).json({ error: 'Could not purchase item.', walletBalance });
        return;
      }

      const nextOwned = [...new Set([...ownedList, itemId])];
      await ref.set({
        [ownedField]: nextOwned,
        [equippedField]: itemId,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });
      res.status(200).json({
        ok: true,
        spent: Boolean(spend.spent),
        cosmetics: normalizeToolboxCosmetics({ ...current, [ownedField]: nextOwned, [equippedField]: itemId }),
        walletBalance,
      });
    } catch (error) {
      console.error('toolboxKickCosmetics failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to update cosmetics.' });
    }
  }),
);

async function buildWantedChallengeLeaderboard(dayKey, challenge) {
  const challengeKey = normalizeWantedChallenge(challenge);
  const snap = await db.collection('wanted_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    const best = data[challengeKey] || null;
    if (!best || best.timeMs == null) return null;
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: 'won',
      challenge: challengeKey,
      timeMs: clampWantedTimeMs(best.timeMs),
      penalties: clampWantedPenalties(best.penalties),
      grade: best.grade || wantedGradeForTimeMs(best.timeMs),
      completedAt: best.completedAt?.toDate?.()?.toISOString?.() || best.completedAt || null,
    };
  }).filter(Boolean);

  rows.sort(compareWantedRows);
  assignJointRanks(rows, (a, b) => a.timeMs === b.timeMs && a.penalties === b.penalties);

  return rows.map((row) => ({
    uid: row.uid,
    fullName: row.fullName,
    status: row.status,
    challenge: row.challenge,
    timeMs: row.timeMs,
    penalties: row.penalties,
    grade: row.grade,
    rank: row.rank,
    joint: row.joint,
    medal: row.medal,
    completedAt: row.completedAt,
    resultLabel: wantedResultLabel(row),
  }));
}

async function buildWantedCombinedLeaderboard(dayKey) {
  const snap = await db.collection('wanted_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    const standard = data.standard;
    const impossible = data.impossible;
    if (!standard?.timeMs || !impossible?.timeMs) return null;
    const timeMs = clampWantedTimeMs(Number(standard.timeMs) + Number(impossible.timeMs));
    const penalties = clampWantedPenalties(
      (Number(standard.penalties) || 0) + (Number(impossible.penalties) || 0),
    );
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: 'won',
      timeMs,
      penalties,
      grade: wantedGradeForCombinedTimeMs(timeMs),
      completedAt: data.completedAt?.toDate?.()?.toISOString?.()
        || impossible.completedAt?.toDate?.()?.toISOString?.()
        || impossible.completedAt
        || null,
    };
  }).filter(Boolean);

  rows.sort(compareWantedRows);
  assignJointRanks(rows, (a, b) => a.timeMs === b.timeMs && a.penalties === b.penalties);

  return rows.map((row) => ({
    uid: row.uid,
    fullName: row.fullName,
    status: row.status,
    timeMs: row.timeMs,
    penalties: row.penalties,
    grade: row.grade,
    rank: row.rank,
    joint: row.joint,
    medal: row.medal,
    completedAt: row.completedAt,
    resultLabel: wantedResultLabel(row),
  }));
}

async function buildWantedLeaderboards(dayKey) {
  const [standard, impossible, combined] = await Promise.all([
    buildWantedChallengeLeaderboard(dayKey, 'standard'),
    buildWantedChallengeLeaderboard(dayKey, 'impossible'),
    buildWantedCombinedLeaderboard(dayKey),
  ]);
  return { standard, impossible, combined };
}

/** Combined LB for medals/reset — both challenges required. */
async function buildWantedLeaderboard(dayKey) {
  return buildWantedCombinedLeaderboard(dayKey);
}

// GET → Wanted state + dual challenge leaderboards for a London day.
exports.getDailyWanted = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getWantedDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < WANTED_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Wanted goes live ${WANTED_LIVE_FROM}.`,
          wantedLiveFrom: WANTED_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const access = await enforceFunGameAccess('wanted', { dayKey, practice, sandbox }, { softWeekend: true });
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          leaderboards: { standard: [], impossible: [], combined: [] },
          leaderboard: [],
          totalSolved: 0,
        });
        return;
      }

      const leaderboards = practice
        ? { standard: [], impossible: [], combined: [] }
        : await buildWantedLeaderboards(dayKey);
      let gameData = { dayKey, status: 'in_progress' };
      if (!practice) {
        const snap = await db.collection('wanted_games').doc(`${dayKey}_${session.profile.uid}`).get();
        if (snap.exists) gameData = snap.data() || gameData;
      }

      res.status(200).json({
        practice,
        weekend: false,
        rotation: access.rotation,
        wantedLiveFrom: WANTED_LIVE_FROM,
        game: serializeWantedGame(gameData),
        leaderboards,
        leaderboard: leaderboards.combined,
        totalSolved: leaderboards.combined.length,
      });
    } catch (error) {
      console.error('getDailyWanted failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Wanted.' });
    }
  }),
);

// POST { challenge, timeMs, penalties?, elapsedMs?, grade?, dayKey?, sandbox? }
exports.submitWantedResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getWantedDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      if (todayKey < WANTED_LIVE_FROM && !sandbox) {
        res.status(403).json({
          error: `Wanted goes live ${WANTED_LIVE_FROM}. Practice scores are not submitted.`,
          wantedLiveFrom: WANTED_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('wanted', { dayKey, practice, sandbox });

      const challenge = normalizeWantedChallenge(req.body?.challenge);
      const penalties = clampWantedPenalties(req.body?.penalties);
      let timeMs = clampWantedTimeMs(req.body?.timeMs);
      const elapsedMs = clampWantedTimeMs(
        req.body?.elapsedMs != null ? req.body.elapsedMs : timeMs - penalties * WANTED_PENALTY_MS,
      );
      // Prefer corrected time from client; re-derive if missing/inconsistent
      if (!Number.isFinite(Number(req.body?.timeMs))) {
        timeMs = clampWantedTimeMs(elapsedMs + penalties * WANTED_PENALTY_MS);
      }
      const grade = String(req.body?.grade || wantedGradeForTimeMs(timeMs)).slice(0, 2);

      if (!Number.isFinite(timeMs)) {
        res.status(400).json({ error: 'timeMs is required.' });
        return;
      }

      const challengeBest = {
        timeMs,
        penalties,
        elapsedMs,
        grade,
        completedAt: new Date().toISOString(),
      };

      if (practice || sandbox) {
        res.status(200).json({
          practice: true,
          sandbox: Boolean(sandbox),
          game: serializeWantedGame({
            dayKey,
            status: 'in_progress',
            [challenge]: challengeBest,
          }),
          leaderboards: { standard: [], impossible: [], combined: [] },
          leaderboard: [],
          totalSolved: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('wanted_games').doc(gameId);
      const existing = await ref.get();
      const prev = existing.exists ? existing.data() || {} : {};
      const prevChallenge = prev[challenge] || null;

      // One attempt per challenge for the leaderboard — first submit locks it in.
      if (prevChallenge?.timeMs != null) {
        const leaderboards = await buildWantedLeaderboards(dayKey);
        res.status(200).json({
          practice: false,
          game: serializeWantedGame(prev),
          leaderboards,
          leaderboard: leaderboards.combined,
          totalSolved: leaderboards.combined.length,
          alreadySubmitted: true,
        });
        return;
      }

      // Enforce flow: Impossible only after Standard exists
      if (challenge === 'impossible' && !(prev.standard?.timeMs != null)) {
        res.status(400).json({ error: 'Clear Standard before Impossible.' });
        return;
      }

      const nextChallenge = challengeBest;
      const nextStandard = challenge === 'standard' ? nextChallenge : (prev.standard || null);
      const nextImpossible = challenge === 'impossible' ? nextChallenge : (prev.impossible || null);
      const bothComplete = Boolean(nextStandard?.timeMs != null && nextImpossible?.timeMs != null);
      const hadBoth = Boolean(prev.standard?.timeMs != null && prev.impossible?.timeMs != null);
      const firstFullWin = bothComplete && !hadBoth;

      const payload = {
        dayKey,
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        standard: nextStandard,
        impossible: nextImpossible,
        status: bothComplete ? 'won' : 'in_progress',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (!existing.exists) {
        payload.createdAt = admin.firestore.FieldValue.serverTimestamp();
      }
      if (bothComplete && !prev.completedAt) {
        payload.completedAt = admin.firestore.FieldValue.serverTimestamp();
      }

      await ref.set(payload, { merge: true });

      let achievements = null;
      if (firstFullWin) {
        const streaks = await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName: payload.fullName,
          email: payload.email,
          gameKey: 'wanted',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName: payload.fullName,
          email: payload.email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, wanted: streaks }, dayKey);
      }

      const leaderboards = await buildWantedLeaderboards(dayKey);
      await syncDayMedals(db, {
        gameKey: 'wanted',
        dayKey,
        leaderboardRows: leaderboards.combined,
        FieldValue: admin.firestore.FieldValue,
      });

      const snap = await ref.get();
      res.status(200).json({
        practice: false,
        game: serializeWantedGame(snap.data() || {}),
        leaderboards,
        leaderboard: leaderboards.combined,
        totalSolved: leaderboards.combined.length,
        achievements,
      });
    } catch (error) {
      console.error('submitWantedResult failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit Wanted.' });
    }
  }),
);

// GET → O Dell's Amazon Run saved result / leaderboard (one walk per day).
exports.getDailyStackWalk = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getStackWalkDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const secretPreview = parseStackWalkPreviewFlag(req) && isStackWalkSecretPreviewDay(todayKey);
      if (todayKey < STACK_WALK_LIVE_FROM && !sandbox && !secretPreview) {
        res.status(403).json({
          error: `O Dell's Amazon Run goes live ${STACK_WALK_LIVE_FROM}.`,
          stackWalkLiveFrom: STACK_WALK_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      const access = await enforceFunGameAccess(
        'stackwalk',
        { dayKey, practice, sandbox, preview: secretPreview },
        { softWeekend: true },
      );
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          totalSolved: 0,
        });
        return;
      }

      const leaderboard = practice ? [] : await buildStackWalkLeaderboard(dayKey);
      let gameData = {
        dayKey,
        status: 'ready',
        distanceM: 0,
      };
      if (!practice) {
        const snap = await db.collection('stack_walk_games').doc(`${dayKey}_${session.profile.uid}`).get();
        if (snap.exists) gameData = snap.data() || gameData;
      }

      res.status(200).json({
        practice,
        preview: Boolean(secretPreview),
        weekend: false,
        rotation: access.rotation,
        stackWalkLiveFrom: STACK_WALK_LIVE_FROM,
        game: serializeStackWalkGame(gameData),
        leaderboard,
        totalSolved: leaderboard.length,
      });
    } catch (error) {
      console.error('getDailyStackWalk failed', error);
      res.status(error.status || 500).json({ error: error.message || "Failed to load O Dell's Amazon Run." });
    }
  }),
);

// POST { distanceM, durationMs?, startedAt?, dayKey?, sandbox? } → one competitive walk per day.
exports.submitStackWalkResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getStackWalkDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const secretPreview = parseStackWalkPreviewFlag(req) && isStackWalkSecretPreviewDay(todayKey);
      if (todayKey < STACK_WALK_LIVE_FROM && !sandbox && !secretPreview) {
        res.status(403).json({
          error: `O Dell's Amazon Run goes live ${STACK_WALK_LIVE_FROM}. Practice scores are not submitted.`,
          stackWalkLiveFrom: STACK_WALK_LIVE_FROM,
        });
        return;
      }
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });
      await enforceFunGameAccess('stackwalk', {
        dayKey,
        practice,
        sandbox,
        preview: secretPreview,
      });

      const distanceM = clampStackWalkDistance(req.body?.distanceM);
      if (!Number.isFinite(Number(req.body?.distanceM))) {
        res.status(400).json({ error: 'Need a valid distance.' });
        return;
      }
      const clientDuration = Number(req.body?.durationMs);
      const clientStartedAt = typeof req.body?.startedAt === 'string' ? req.body.startedAt : null;
      const durationMs = Number.isFinite(clientDuration) && clientDuration >= 0
        ? Math.floor(clientDuration)
        : null;

      if (practice || sandbox) {
        res.status(200).json({
          practice: true,
          sandbox: Boolean(sandbox),
          game: serializeStackWalkGame({
            dayKey,
            status: 'won',
            distanceM,
            durationMs,
            startedAt: clientStartedAt,
            completedAt: new Date().toISOString(),
          }),
          leaderboard: [],
          totalSolved: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('stack_walk_games').doc(gameId);
      const existing = await ref.get();
      const existingData = existing.exists ? existing.data() || {} : {};
      if (existing.exists && existingData.status === 'won') {
        const prev = clampStackWalkDistance(existingData.distanceM);
        if (distanceM <= prev) {
          const leaderboard = await buildStackWalkLeaderboard(dayKey);
          res.status(200).json({
            practice: false,
            game: serializeStackWalkGame(existingData),
            leaderboard,
            totalSolved: leaderboard.length,
            alreadySubmitted: true,
          });
          return;
        }
      }

      const payload = {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        dayKey,
        status: 'won',
        distanceM,
        durationMs,
        startedAt: clientStartedAt || existingData.startedAt || null,
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await ref.set(payload, { merge: true });

      const streaks = await recordFunStreakWin(db, {
        uid: session.profile.uid,
        fullName: payload.fullName,
        email: payload.email,
        gameKey: 'stackwalk',
        dayKey,
        FieldValue: admin.firestore.FieldValue,
      });
      const all = await loadFunStreaks(db, session.profile.uid, {
        todayKey: dayKey,
        fullName: payload.fullName,
        email: payload.email,
        FieldValue: admin.firestore.FieldValue,
      });
      const achievements = serializeAchievements({ ...all, stackwalk: streaks }, dayKey);

      const snap = await ref.get();
      const leaderboard = await buildStackWalkLeaderboard(dayKey);
      await syncDayMedals(db, {
        gameKey: 'stackwalk',
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });

      res.status(200).json({
        practice: false,
        game: serializeStackWalkGame(snap.data() || {}),
        leaderboard,
        totalSolved: leaderboard.length,
        achievements,
      });
    } catch (error) {
      console.error('submitStackWalkResult failed', error);
      res.status(error.status || 500).json({ error: error.message || "Failed to submit O Dell's Amazon Run." });
    }
  }),
);

// GET → Country Holes saved round / daily leaderboard (Profile tab; not Fun rotation).
exports.getDailyCountryHoles = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLondonDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });

      const leaderboard = practice ? [] : await buildCountryHolesLeaderboard(dayKey);
      let gameData = {
        uid: session.profile.uid,
        dayKey,
        status: 'ready',
        strokes: 0,
        par: 0,
        toPar: 0,
      };
      if (!practice) {
        const snap = await db.collection('country_holes_games').doc(`${dayKey}_${session.profile.uid}`).get();
        if (snap.exists) gameData = { ...gameData, ...(snap.data() || {}) };
      }

      const streaks = await loadFunStreaks(db, session.profile.uid, {
        todayKey: dayKey,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        FieldValue: admin.firestore.FieldValue,
      });
      const achievements = serializeAchievements(streaks, dayKey);

      res.status(200).json({
        practice,
        sandbox: Boolean(sandbox),
        uid: session.profile.uid,
        game: serializeCountryHolesGame(gameData),
        leaderboard,
        totalSolved: leaderboard.length,
        achievements,
      });
    } catch (error) {
      console.error('getDailyCountryHoles failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Country Holes.' });
    }
  }),
);

// POST { strokes, par, toPar, dayKey?, sandbox?, scorecard? } → one competitive round per day.
exports.submitCountryHolesResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLondonDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });

      if (!Number.isFinite(Number(req.body?.strokes))) {
        res.status(400).json({ error: 'Need a valid stroke count.' });
        return;
      }
      const strokes = clampCountryHolesStrokes(req.body?.strokes);
      const par = clampCountryHolesPar(req.body?.par);
      const toPar = clampCountryHolesToPar(req.body?.toPar, strokes, par);
      const scorecard = Array.isArray(req.body?.scorecard) ? req.body.scorecard.slice(0, 18) : null;

      if (practice || sandbox) {
        res.status(200).json({
          practice: Boolean(practice),
          sandbox: Boolean(sandbox),
          game: serializeCountryHolesGame({
            dayKey,
            status: 'won',
            strokes,
            par,
            toPar,
            scorecard,
            completedAt: new Date().toISOString(),
          }),
          leaderboard: [],
          totalSolved: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('country_holes_games').doc(gameId);
      const existing = await ref.get();
      const existingData = existing.exists ? existing.data() || {} : {};
      if (existing.exists && existingData.status === 'won') {
        const prev = clampCountryHolesStrokes(existingData.strokes);
        if (strokes >= prev) {
          const leaderboard = await buildCountryHolesLeaderboard(dayKey);
          res.status(200).json({
            practice: false,
            game: serializeCountryHolesGame(existingData),
            leaderboard,
            totalSolved: leaderboard.length,
            alreadySubmitted: true,
          });
          return;
        }
      }

      const payload = {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        dayKey,
        status: 'won',
        strokes,
        par,
        toPar,
        scorecard,
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (!existing.exists) {
        payload.createdAt = admin.firestore.FieldValue.serverTimestamp();
      }
      await ref.set(payload, { merge: true });

      const streaks = await recordFunStreakWin(db, {
        uid: session.profile.uid,
        fullName: payload.fullName,
        email: payload.email,
        gameKey: 'countryholes',
        dayKey,
        FieldValue: admin.firestore.FieldValue,
      });
      const all = await loadFunStreaks(db, session.profile.uid, {
        todayKey: dayKey,
        fullName: payload.fullName,
        email: payload.email,
        FieldValue: admin.firestore.FieldValue,
      });
      const achievements = serializeAchievements({ ...all, countryholes: streaks }, dayKey);

      const snap = await ref.get();
      const leaderboard = await buildCountryHolesLeaderboard(dayKey);
      await syncDayMedals(db, {
        gameKey: 'countryholes',
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });

      res.status(200).json({
        practice: false,
        game: serializeCountryHolesGame(snap.data() || {}),
        leaderboard,
        totalSolved: leaderboard.length,
        achievements,
      });
    } catch (error) {
      console.error('submitCountryHolesResult failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit Country Holes.' });
    }
  }),
);

// GET → Coach Park saved score / daily leaderboard.
exports.getDailyCoachPark = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLondonDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.query?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });

      const access = await enforceFunGameAccess(
        'coachpark',
        { dayKey, practice, sandbox },
        { softWeekend: true },
      );
      if (access.closed) {
        res.status(200).json({
          ...funAccessClosedPayload(dayKey, access),
          totalSolved: 0,
        });
        return;
      }

      const leaderboard = practice ? [] : await buildCoachParkLeaderboard(dayKey);
      let gameData = {
        uid: session.profile.uid,
        dayKey,
        status: 'ready',
        durationMs: 0,
        bumps: 0,
        scoreMs: 0,
        attempts: 0,
        triesUsed: 0,
        roundComplete: false,
        attemptHistory: [],
      };
      if (!practice) {
        const snap = await db.collection('coach_park_games').doc(`${dayKey}_${session.profile.uid}`).get();
        if (snap.exists) gameData = { ...gameData, ...(snap.data() || {}) };
      }

      const streaks = await loadFunStreaks(db, session.profile.uid, {
        todayKey: dayKey,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        FieldValue: admin.firestore.FieldValue,
      });
      const achievements = serializeAchievements(streaks, dayKey);

      res.status(200).json({
        practice,
        sandbox: Boolean(sandbox),
        uid: session.profile.uid,
        dayKey,
        weekend: false,
        rotation: access.rotation,
        game: serializeCoachParkGame(gameData),
        leaderboard,
        totalSolved: leaderboard.filter((r) => r.status === 'won').length,
        achievements,
      });
    } catch (error) {
      console.error('getDailyCoachPark failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Coach Park.' });
    }
  }),
);

// POST { dayKey?, sandbox? } → reserve one of today's 3 Coach Park tries (transaction-safe).
exports.startCoachParkTry = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLondonDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });

      await enforceFunGameAccess('coachpark', { dayKey, practice, sandbox });

      if (practice || sandbox) {
        res.status(200).json({
          ok: true,
          practice: Boolean(practice),
          sandbox: Boolean(sandbox),
          triesUsed: 0,
          triesRemaining: COACH_PARK_MAX_DAILY_TRIES,
          maxTries: COACH_PARK_MAX_DAILY_TRIES,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('coach_park_games').doc(gameId);
      const result = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const existingData = snap.exists ? snap.data() || {} : {};
        const serialized = snap.exists ? serializeCoachParkGame(existingData) : null;
        const currentTriesUsed = serialized ? serialized.triesUsed : 0;
        if (currentTriesUsed >= COACH_PARK_MAX_DAILY_TRIES) {
          return { limitReached: true, serialized };
        }
        const nextTriesUsed = currentTriesUsed + 1;
        const status = existingData.status === 'won' ? 'won' : 'in_progress';
        const payload = {
          uid: session.profile.uid,
          fullName: session.profile.fullName || session.profile.email || 'Colleague',
          email: session.profile.email || '',
          dayKey,
          status,
          triesUsed: nextTriesUsed,
          attempts: nextTriesUsed,
          activeTry: nextTriesUsed,
          roundComplete: false,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        };
        if (!snap.exists) {
          payload.createdAt = admin.firestore.FieldValue.serverTimestamp();
        }
        tx.set(ref, payload, { merge: true });
        return {
          limitReached: false,
          tryNumber: nextTriesUsed,
          serialized: serializeCoachParkGame({
            ...existingData,
            ...payload,
            roundComplete: false,
          }),
        };
      });

      if (result.limitReached) {
        res.status(403).json({
          error: 'All 3 daily tries have been used.',
          limitReached: true,
          game: result.serialized,
        });
        return;
      }

      res.status(200).json({
        ok: true,
        tryNumber: result.tryNumber,
        triesUsed: result.serialized.triesUsed,
        triesRemaining: result.serialized.triesRemaining,
        maxTries: COACH_PARK_MAX_DAILY_TRIES,
        game: result.serialized,
      });
    } catch (error) {
      console.error('startCoachParkTry failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to start Coach Park try.' });
    }
  }),
);

// POST { outcome?, durationMs, bumps, dayKey?, sandbox? } → record try result & best daily Coach Park time.
exports.submitCoachParkResult = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLondonDayKey();
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const { dayKey, practice } = resolvePlayableDayKey(req.body?.dayKey, todayKey, {
        sandbox,
        allowFuturePreview: sandbox,
      });

      await enforceFunGameAccess('coachpark', { dayKey, practice, sandbox });

      const outcome = req.body?.outcome === 'wrecked' ? 'wrecked' : 'parked';
      const rawDuration = Number(req.body?.durationMs ?? 0);
      if (outcome === 'parked') {
        if (
          !Number.isFinite(rawDuration)
          || rawDuration < COACH_PARK_MIN_DURATION_MS
          || rawDuration > COACH_PARK_MAX_DURATION_MS
        ) {
          res.status(400).json({ error: 'Need a valid completion time.' });
          return;
        }
      } else if (!Number.isFinite(rawDuration) || rawDuration < 0) {
        res.status(400).json({ error: 'Need a valid elapsed duration.' });
        return;
      }

      const rawBumps = outcome === 'wrecked'
        ? COACH_PARK_MAX_BUMPS
        : Number(req.body?.bumps ?? 0);
      if (outcome === 'parked') {
        if (!Number.isInteger(rawBumps) || rawBumps < 0 || rawBumps >= COACH_PARK_MAX_BUMPS) {
          res.status(400).json({ error: 'Need a valid bump count.' });
          return;
        }
      }

      const durationMs = clampCoachParkDurationMs(rawDuration);
      const bumps = clampCoachParkBumps(rawBumps);
      const scoreMs = outcome === 'parked' ? computeCoachParkScoreMs(durationMs, bumps) : 0;

      if (practice || sandbox) {
        res.status(200).json({
          practice: Boolean(practice),
          sandbox: Boolean(sandbox),
          improved: outcome === 'parked',
          game: serializeCoachParkGame({
            dayKey,
            status: outcome === 'parked' ? 'won' : 'lost',
            durationMs,
            bumps,
            scoreMs,
            triesUsed: 1,
            roundComplete: false,
            attemptHistory: [{ tryNumber: 1, outcome, durationMs, bumps, scoreMs }],
            completedAt: new Date().toISOString(),
          }),
          leaderboard: [],
          totalSolved: 0,
        });
        return;
      }

      const gameId = `${dayKey}_${session.profile.uid}`;
      const ref = db.collection('coach_park_games').doc(gameId);
      const existing = await ref.get();
      const existingData = existing.exists ? existing.data() || {} : {};
      const prevSerialized = existing.exists ? serializeCoachParkGame(existingData) : null;
      const rawHistory = normalizeCoachParkAttemptHistory(existingData.attemptHistory);
      const existingTriesUsed = prevSerialized ? prevSerialized.triesUsed : 0;

      if (
        existing.exists
        && existingTriesUsed >= COACH_PARK_MAX_DAILY_TRIES
        && (Boolean(existingData.roundComplete) || rawHistory.length >= COACH_PARK_MAX_DAILY_TRIES)
      ) {
        res.status(403).json({
          error: 'All 3 daily tries have been used.',
          limitReached: true,
          game: prevSerialized,
        });
        return;
      }

      const triesUsed = clampCoachParkTriesUsed(existingTriesUsed > 0 ? existingTriesUsed : 1);
      if (existing.exists && existingTriesUsed > 0 && rawHistory.length >= triesUsed) {
        res.status(409).json({
          error: 'Start your next try before submitting.',
          needStart: true,
          game: prevSerialized,
        });
        return;
      }

      const tryEntry = {
        tryNumber: triesUsed,
        outcome,
        durationMs,
        bumps,
        scoreMs,
      };
      const attemptHistory = [...rawHistory, tryEntry].slice(0, COACH_PARK_MAX_DAILY_TRIES);
      const roundComplete = triesUsed >= COACH_PARK_MAX_DAILY_TRIES;
      const fullName = session.profile.fullName || session.profile.email || 'Colleague';
      const email = session.profile.email || '';

      let improved = false;
      if (outcome === 'parked') {
        improved = !existing.exists || existingData.status !== 'won';
        if (!improved && prevSerialized) {
          if (scoreMs < prevSerialized.scoreMs) {
            improved = true;
          } else if (scoreMs === prevSerialized.scoreMs && bumps < prevSerialized.bumps) {
            improved = true;
          } else if (
            scoreMs === prevSerialized.scoreMs
            && bumps === prevSerialized.bumps
            && durationMs < prevSerialized.durationMs
          ) {
            improved = true;
          }
        }
      }

      const payload = {
        uid: session.profile.uid,
        fullName,
        email,
        dayKey,
        triesUsed,
        attempts: triesUsed,
        roundComplete,
        attemptHistory,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (!existing.exists) {
        payload.createdAt = admin.firestore.FieldValue.serverTimestamp();
      }

      if (outcome === 'parked') {
        payload.status = 'won';
        if (improved) {
          payload.durationMs = durationMs;
          payload.bumps = bumps;
          payload.scoreMs = scoreMs;
          payload.completedAt = admin.firestore.FieldValue.serverTimestamp();
        }
      } else {
        // Never overwrite an earlier clean/won park when a later try wrecks.
        if (existingData.status === 'won') {
          payload.status = 'won';
        } else if (roundComplete) {
          payload.status = 'lost';
          payload.completedAt = admin.firestore.FieldValue.serverTimestamp();
        } else {
          payload.status = 'in_progress';
        }
      }

      await ref.set(payload, { merge: true });

      let achievements;
      if (outcome === 'parked') {
        const streaks = await recordFunStreakWin(db, {
          uid: session.profile.uid,
          fullName,
          email,
          gameKey: 'coachpark',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName,
          email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, coachpark: streaks }, dayKey);
      } else if (payload.status === 'lost') {
        const streaks = await recordFunStreakFail(db, {
          uid: session.profile.uid,
          fullName,
          email,
          gameKey: 'coachpark',
          dayKey,
          FieldValue: admin.firestore.FieldValue,
        });
        const all = await loadFunStreaks(db, session.profile.uid, {
          todayKey: dayKey,
          fullName,
          email,
          FieldValue: admin.firestore.FieldValue,
        });
        achievements = serializeAchievements({ ...all, coachpark: streaks }, dayKey);
      }

      const snap = await ref.get();
      const leaderboard = await buildCoachParkLeaderboard(dayKey);
      await syncDayMedals(db, {
        gameKey: 'coachpark',
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });

      res.status(200).json({
        practice: false,
        improved,
        alreadySubmitted: outcome === 'parked' && !improved,
        game: serializeCoachParkGame(snap.data() || {}),
        leaderboard,
        totalSolved: leaderboard.filter((r) => r.status === 'won').length,
        ...(achievements ? { achievements } : {}),
      });
    } catch (error) {
      console.error('submitCoachParkResult failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to submit Coach Park score.' });
    }
  }),
);

async function loadCoachDepotState(uid) {
  const depotRef = db.collection('coach_depots').doc(uid);
  const depotSnap = await depotRef.get();
  let raw = depotSnap.exists ? depotSnap.data() : null;
  if (!raw) {
    const mapConfig = await loadCoachDepotMapConfig(db);
    raw = emptyCoachDepot(mapConfig);
  }
  const depot = normalizeCoachDepot(raw);
  const jobsSnap = await db.collection('coach_depot_jobs')
    .where('uid', '==', uid)
    .where('status', '==', 'active')
    .limit(40)
    .get();
  const jobs = jobsSnap.docs.map((doc) => serializeCoachDepotJob(doc));
  const wallet = await getWallet(db, uid);
  return { depot, depotRef, jobs, wallet };
}

async function persistCoachDepot(uid, depot, session) {
  const depotRef = db.collection('coach_depots').doc(uid);
  await depotRef.set({
    ...depot,
    uid,
    fullName: session.profile.fullName || session.profile.email || '',
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
}

/**
 * Auto-complete every active job whose readyAt is in the past.
 * Wall-clock timestamps — closing the browser for days is fine.
 * Idempotent coin awards via coach_depot:claim:{jobId}.
 */
async function settleReadyCoachDepotJobs(uid, session, { jobIds = null } = {}) {
  const jobsSnap = await db.collection('coach_depot_jobs')
    .where('uid', '==', uid)
    .where('status', '==', 'active')
    .limit(40)
    .get();
  const now = Date.now();
  const idFilter = Array.isArray(jobIds) && jobIds.length
    ? new Set(jobIds.map(String))
    : null;
  const readyDocs = jobsSnap.docs.filter((doc) => {
    if (idFilter && !idFilter.has(doc.id)) return false;
    const readyMs = Date.parse(doc.data()?.readyAt || '');
    return Number.isFinite(readyMs) && readyMs <= now;
  });
  if (!readyDocs.length) {
    return { settled: [], coinsAwarded: [] };
  }

  const depotRef = db.collection('coach_depots').doc(uid);
  const depotSnap = await depotRef.get();
  let depot = normalizeCoachDepot(depotSnap.exists ? depotSnap.data() : emptyCoachDepot());
  const coinsAwarded = [];
  const settled = [];

  for (const doc of readyDocs) {
    const job = doc.data() || {};
    const jobId = doc.id;
    const reward = Math.max(1, Math.floor(Number(job.reward) || 0));
    const award = await awardCoins(db, {
      uid,
      amount: reward,
      reason: 'coach_depot_job',
      idempotencyKey: `coach_depot:claim:${jobId}`,
      FieldValue: admin.firestore.FieldValue,
      fullName: session.profile.fullName || session.profile.email || '',
      meta: {
        gameKey: 'coachdepot',
        refType: 'coach_depot_job',
        refId: jobId,
        source: job.jobType || 'job',
      },
    });
    depot = {
      ...depot,
      jobsCompleted: (depot.jobsCompleted || 0) + 1,
    };
    depot = coachDepotApplyInspectionAfterClaim(depot, job.vehicleId || null);
    const contractResult = coachDepotApplyStaffContractAfterClaim(depot, job.staffId || null);
    depot = contractResult.depot;
    await doc.ref.set({
      status: 'claimed',
      claimedAt: admin.firestore.FieldValue.serverTimestamp(),
      coinsAwarded: award.awarded ? award.amount : 0,
    }, { merge: true });
    if (award.awarded) {
      coinsAwarded.push({ amount: award.amount, reason: award.reason });
    }
    settled.push({
      id: jobId,
      label: job.label || job.jobType || 'Job',
      reward,
      driverSlot: job.driverSlot ?? null,
      vehicleId: job.vehicleId || null,
      staffId: job.staffId || null,
      staffDeparted: contractResult.departed
        ? { id: contractResult.departed.id, name: contractResult.departed.name }
        : null,
    });
  }

  await persistCoachDepot(uid, depot, session);
  return { settled, coinsAwarded };
}

// GET → Coach Depot ages progression (portal coin wallet; no leaderboard).
exports.getCoachDepot = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const settled = await settleReadyCoachDepotJobs(session.profile.uid, session);
      const { depot, depotRef, jobs, wallet } = await loadCoachDepotState(session.profile.uid);
      // Persist migrated shape so next load is clean
      await depotRef.set({
        ...depot,
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || '',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });
      const [spriteAnchors, assetMap] = await Promise.all([
        loadCoachDepotSpriteAnchors(db),
        loadCoachDepotAssetMap(db),
      ]);
      res.status(200).json({
        depot: serializeCoachDepot(depot, {
          jobs,
          walletBalance: wallet.balance,
          sandbox,
        }),
        spriteAnchors,
        assetMap,
        settledJobs: settled.settled,
        coinsAwarded: settled.coinsAwarded,
      });
    } catch (error) {
      console.error('getCoachDepot failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load Coach Depot.' });
    }
  }),
);

// POST { jobType, staffId?, vehicleId? } → start a timed job.
exports.dispatchCoachDepotJob = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const uid = session.profile.uid;
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      const jobTypeKey = String(req.body?.jobType || '').trim();
      const jobType = COACH_DEPOT_JOB_TYPES[jobTypeKey];
      if (!jobType) {
        res.status(400).json({ error: 'Pick a valid job type.' });
        return;
      }

      const settledEarly = await settleReadyCoachDepotJobs(uid, session);
      const { depot, jobs } = await loadCoachDepotState(uid);
      const lock = coachDepotJobDispatchReadyReason(depot, jobType, jobs);
      if (lock) {
        res.status(400).json({ error: lock });
        return;
      }

      const picked = coachDepotPickDispatchAssets(depot, jobType, jobs, {
        staffId: req.body?.staffId || null,
        vehicleId: req.body?.vehicleId || null,
      });
      if (picked.error) {
        res.status(400).json({ error: picked.error });
        return;
      }

      const now = Date.now();
      const durationMs = computeCoachDepotJobDurationMs(depot, jobType);
      const reward = computeCoachDepotJobReward(depot, jobType, {
        vehicleTier: picked.vehicle?.tier,
      });
      const startedAt = new Date(now).toISOString();
      const readyAt = new Date(now + durationMs).toISOString();
      const jobRef = db.collection('coach_depot_jobs').doc();
      await jobRef.set({
        uid,
        fullName: session.profile.fullName || session.profile.email || '',
        jobType: jobType.key,
        label: jobType.label,
        driverSlot: picked.driverSlot,
        staffId: picked.staff.id,
        vehicleId: picked.vehicle.id,
        startedAt,
        readyAt,
        durationMs,
        reward,
        status: 'active',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      const next = await loadCoachDepotState(uid);
      res.status(200).json({
        job: serializeCoachDepotJob({
          id: jobRef.id,
          data: () => ({
            jobType: jobType.key,
            label: jobType.label,
            driverSlot: picked.driverSlot,
            staffId: picked.staff.id,
            vehicleId: picked.vehicle.id,
            startedAt,
            readyAt,
            durationMs,
            reward,
            status: 'active',
          }),
        }),
        depot: serializeCoachDepot(next.depot, {
          jobs: next.jobs,
          walletBalance: next.wallet.balance,
          sandbox,
        }),
        settledJobs: settledEarly.settled,
        coinsAwarded: settledEarly.coinsAwarded,
      });
    } catch (error) {
      console.error('dispatchCoachDepotJob failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to dispatch job.' });
    }
  }),
);

// POST { jobId? } → settle finished job(s) → award portal coins.
// Prefer auto-settle via getCoachDepot; this remains for backwards compatibility.
exports.claimCoachDepotJob = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const uid = session.profile.uid;
      const jobId = String(req.body?.jobId || '').trim();
      if (jobId) {
        const jobRef = db.collection('coach_depot_jobs').doc(jobId);
        const jobSnap = await jobRef.get();
        if (!jobSnap.exists) {
          res.status(404).json({ error: 'Job not found.' });
          return;
        }
        const job = jobSnap.data() || {};
        if (job.uid !== uid) {
          res.status(403).json({ error: 'Not your job.' });
          return;
        }
        if (job.status !== 'active') {
          res.status(400).json({ error: 'Job already claimed.' });
          return;
        }
        const readyMs = Date.parse(job.readyAt || '');
        if (!Number.isFinite(readyMs) || readyMs > Date.now()) {
          res.status(400).json({ error: 'Job is still on the road.' });
          return;
        }
      }

      const settled = await settleReadyCoachDepotJobs(
        uid,
        session,
        jobId ? { jobIds: [jobId] } : {},
      );
      if (jobId && !settled.settled.length) {
        res.status(400).json({ error: 'Nothing to claim.' });
        return;
      }

      const next = await loadCoachDepotState(uid);
      res.status(200).json({
        coinsAwarded: settled.coinsAwarded,
        settledJobs: settled.settled,
        depot: serializeCoachDepot(next.depot, { jobs: next.jobs, walletBalance: next.wallet.balance }),
      });
    } catch (error) {
      console.error('claimCoachDepotJob failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to claim job.' });
    }
  }),
);

// POST { kind, key?, grade?, tier? } → spend portal coins (age/plot/bay/office/building/staff/vehicle).
exports.buyCoachDepotUpgrade = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const uid = session.profile.uid;
      const sandbox = parseSandboxFlag(req) && canManagePortalAccess(session.profile);
      // Compat: old { upgradeKey: 'workshop' } → building
      let kind = String(req.body?.kind || '').trim();
      let key = String(req.body?.key || '').trim();
      const grade = String(req.body?.grade || '').trim();
      const tier = req.body?.tier;
      const x = req.body?.x;
      const y = req.body?.y;
      const legacyKey = String(req.body?.upgradeKey || '').trim();
      if (!kind && legacyKey) {
        if (legacyKey === 'land') kind = 'plot';
        else if (legacyKey === 'bay') kind = 'bay';
        else if (legacyKey === 'shed') kind = 'office';
        else if (legacyKey === 'coach') {
          kind = 'vehicle';
        } else {
          kind = 'building';
          key = legacyKey === 'engines' ? 'workshop' : legacyKey;
        }
      }

      const depotSnap = await db.collection('coach_depots').doc(uid).get();
      const depot = normalizeCoachDepot(depotSnap.exists ? depotSnap.data() : emptyCoachDepot());
      const vehicleId = req.body?.vehicleId || req.body?.id || null;
      if (kind === 'sellVehicle' && vehicleId) {
        const loaded = await loadCoachDepotState(uid);
        const onJob = (loaded.jobs || []).some((j) => (
          j.status === 'active' && j.vehicleId === vehicleId
        ));
        if (onJob) {
          res.status(400).json({ error: 'Cannot sell a coach that is out on a job.' });
          return;
        }
      }
      const placementId = String(req.body?.placementId || req.body?.id || '').trim();
      const facing = String(req.body?.facing || '').trim();
      const purchase = coachDepotApplyPurchase(depot, kind, {
        key,
        grade,
        tier,
        x,
        y,
        bayId: req.body?.bayId || null,
        staffId: req.body?.staffId || null,
        vehicleId,
        placementId,
        facing,
        sandbox,
      });
      if (purchase.error) {
        res.status(400).json({ error: purchase.error });
        return;
      }
      const cost = purchase.cost;
      let spent = 0;
      let refunded = 0;
      let balance = null;
      const clientPurchaseId = String(req.body?.purchaseId || '').trim().slice(0, 80);
      const moveTileKey = (kind === 'moveBuilding' || kind === 'move')
        ? `${Math.floor(Number(x))},${Math.floor(Number(y))}`
        : '';
      const purchaseIdem = (kind === 'moveBuilding' || kind === 'move')
        ? `coach_depot:move:${uid}:${key || req.body?.bayId || 'x'}:${moveTileKey}:${clientPurchaseId || `${depot.jobsCompleted}:${(depot.placements || []).map((p) => `${p.id}:${p.x},${p.y}`).join('|')}`}`
        : (kind === 'rotateDecoration' || kind === 'setDecorationFacing')
          ? `coach_depot:rotate:${uid}:${placementId}:${facing || 'next'}:${clientPurchaseId || Date.now()}`
          : (kind === 'sellPlacement' || kind === 'sellDecoration' || kind === 'sellRoad')
            ? `coach_depot:sell:${uid}:${placementId}:${depot.jobsCompleted}:${(depot.placements || []).length}`
            : `coach_depot:buy:${uid}:${kind}:${key || grade || tier || req.body?.staffId || req.body?.vehicleId || placementId || 'x'}:${facing || ''}:${cost}:${depot.jobsCompleted}:${depot.age}:${depot.bays}:${depot.plots}:${depot.staff.length}:${depot.fleet.length}:${depot.officeLevel}`;

      if (sandbox) {
        // Testing: show catalog prices in UI but do not deduct/award coins.
        const wallet = await loadCoachDepotState(uid);
        balance = wallet.wallet.balance;
      } else if (cost < 0) {
        const refund = Math.abs(cost);
        const sellRef = String(vehicleId || placementId || '');
        const award = await awardCoins(db, {
          uid,
          amount: refund,
          reason: 'coach_depot_sell',
          idempotencyKey: purchaseIdem,
          FieldValue: admin.firestore.FieldValue,
          fullName: session.profile.fullName || session.profile.email || '',
          meta: {
            gameKey: 'coachdepot',
            refType: 'coach_depot_sell',
            refId: sellRef,
            source: kind,
          },
        });
        refunded = award.awarded ? refund : 0;
        balance = award.balance;
      } else if (cost > 0) {
        const spend = await spendCoins(db, {
          uid,
          amount: cost,
          reason: 'coach_depot_upgrade',
          idempotencyKey: purchaseIdem,
          FieldValue: admin.firestore.FieldValue,
          fullName: session.profile.fullName || session.profile.email || '',
          meta: {
            gameKey: 'coachdepot',
            refType: 'coach_depot_upgrade',
            refId: `${kind}:${key || grade || tier || req.body?.staffId || moveTileKey || ''}`,
            source: kind,
          },
        });

        if (!spend.spent) {
          if (spend.error === 'insufficient_funds') {
            res.status(400).json({
              error: `Need ${cost} coins (you have ${spend.balance}).`,
              balance: spend.balance,
              cost,
            });
            return;
          }
          if (!spend.duplicate) {
            res.status(400).json({ error: 'Could not spend coins.' });
            return;
          }
        }
        spent = spend.spent ? cost : 0;
        balance = spend.balance;
      } else {
        const wallet = await loadCoachDepotState(uid);
        balance = wallet.wallet.balance;
      }

      await persistCoachDepot(uid, purchase.depot, session);
      const loaded = await loadCoachDepotState(uid);
      res.status(200).json({
        spent,
        refunded,
        balance: balance ?? loaded.wallet.balance,
        label: purchase.label,
        sandbox,
        depot: serializeCoachDepot(loaded.depot, {
          jobs: loaded.jobs,
          walletBalance: loaded.wallet.balance,
          sandbox,
        }),
      });
    } catch (error) {
      console.error('buyCoachDepotUpgrade failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to buy upgrade.' });
    }
  }),
);

// POST { jobId } → admin: set job readyAt to now.
exports.adminForceCoachDepotJob = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const uid = session.profile.uid;
      const jobId = String(req.body?.jobId || '').trim();
      if (!jobId) {
        res.status(400).json({ error: 'Missing jobId.' });
        return;
      }
      const jobRef = db.collection('coach_depot_jobs').doc(jobId);
      const snap = await jobRef.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'Job not found.' });
        return;
      }
      const job = snap.data() || {};
      if (job.uid !== uid) {
        res.status(403).json({ error: 'Not your job.' });
        return;
      }
      if (job.status !== 'active') {
        res.status(400).json({ error: 'Job is not active.' });
        return;
      }
      await jobRef.set({
        readyAt: new Date().toISOString(),
        forcedReadyAt: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });
      const settled = await settleReadyCoachDepotJobs(uid, session, { jobIds: [jobId] });
      const next = await loadCoachDepotState(uid);
      res.status(200).json({
        depot: serializeCoachDepot(next.depot, { jobs: next.jobs, walletBalance: next.wallet.balance }),
        settledJobs: settled.settled,
        coinsAwarded: settled.coinsAwarded,
      });
    } catch (error) {
      console.error('adminForceCoachDepotJob failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to force job.' });
    }
  }),
);

// POST { amount? } → admin: grant portal coins for depot testing.
exports.adminGrantCoachDepotCoins = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const amount = Math.min(50000, Math.max(1, Math.floor(Number(req.body?.amount) || 1000)));
      const stamp = Date.now();
      const award = await awardCoins(db, {
        uid: session.profile.uid,
        amount,
        reason: 'coach_depot_admin_grant',
        idempotencyKey: `coach_depot:admin_grant:${session.profile.uid}:${stamp}`,
        FieldValue: admin.firestore.FieldValue,
        fullName: session.profile.fullName || session.profile.email || '',
        meta: { gameKey: 'coachdepot', source: 'admin_sandbox' },
      });
      const next = await loadCoachDepotState(session.profile.uid);
      res.status(200).json({
        coinsAwarded: award.awarded ? [{ amount: award.amount, reason: award.reason }] : [],
        depot: serializeCoachDepot(next.depot, {
          jobs: next.jobs,
          walletBalance: next.wallet.balance,
          sandbox: true,
        }),
      });
    } catch (error) {
      console.error('adminGrantCoachDepotCoins failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to grant coins.' });
    }
  }),
);

// POST { all?: true } → admin: wipe depot progress + active jobs back to starter yard.
// all:true resets every coach_depots doc (balance economy wipe for all players).
exports.adminResetCoachDepot = onRequest(
  { region: 'europe-west2', invoker: 'public', timeoutSeconds: 300 },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const resetAll = Boolean(req.body?.all);
      const mapConfig = await loadCoachDepotMapConfig(db);
      const now = admin.firestore.FieldValue.serverTimestamp();

      if (resetAll) {
        let cancelledJobs = 0;
        let resetDepots = 0;

        // Cancel every active job (paged).
        let jobQuery = db.collection('coach_depot_jobs')
          .where('status', '==', 'active')
          .limit(400);
        for (;;) {
          const jobsSnap = await jobQuery.get();
          if (jobsSnap.empty) break;
          const batch = db.batch();
          jobsSnap.docs.forEach((doc) => {
            batch.update(doc.ref, {
              status: 'cancelled',
              cancelledAt: now,
              cancelReason: 'admin_reset_all',
            });
            cancelledJobs += 1;
          });
          await batch.commit();
          if (jobsSnap.size < 400) break;
          const last = jobsSnap.docs[jobsSnap.docs.length - 1];
          jobQuery = db.collection('coach_depot_jobs')
            .where('status', '==', 'active')
            .startAfter(last)
            .limit(400);
        }

        // Reset every depot doc (paged).
        let depotQuery = db.collection('coach_depots').limit(200);
        for (;;) {
          const depotSnap = await depotQuery.get();
          if (depotSnap.empty) break;
          const batch = db.batch();
          for (const doc of depotSnap.docs) {
            const data = doc.data() || {};
            const fresh = emptyCoachDepot(mapConfig);
            batch.set(doc.ref, {
              ...fresh,
              uid: data.uid || doc.id,
              fullName: data.fullName || '',
              updatedAt: now,
              resetAt: now,
              resetReason: 'admin_reset_all',
            });
            resetDepots += 1;
          }
          await batch.commit();
          if (depotSnap.size < 200) break;
          const last = depotSnap.docs[depotSnap.docs.length - 1];
          depotQuery = db.collection('coach_depots').startAfter(last).limit(200);
        }

        res.status(200).json({
          reset: true,
          all: true,
          cancelledJobs,
          resetDepots,
        });
        return;
      }

      const uid = session.profile.uid;
      const jobsSnap = await db.collection('coach_depot_jobs')
        .where('uid', '==', uid)
        .where('status', '==', 'active')
        .get();
      const batch = db.batch();
      jobsSnap.docs.forEach((doc) => {
        batch.update(doc.ref, {
          status: 'cancelled',
          cancelledAt: now,
          cancelReason: 'admin_reset',
        });
      });
      const fresh = emptyCoachDepot(mapConfig);
      batch.set(db.collection('coach_depots').doc(uid), {
        ...fresh,
        uid,
        fullName: session.profile.fullName || session.profile.email || '',
        updatedAt: now,
        resetAt: now,
      });
      await batch.commit();
      const next = await loadCoachDepotState(uid);
      res.status(200).json({
        reset: true,
        cancelledJobs: jobsSnap.size,
        depot: serializeCoachDepot(next.depot, {
          jobs: next.jobs,
          walletBalance: next.wallet.balance,
          sandbox: true,
        }),
        mapConfig: serializeCoachDepotMapConfig(mapConfig),
      });
    } catch (error) {
      console.error('adminResetCoachDepot failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to reset depot.' });
    }
  }),
);

// GET → admin: starter map template (owned / buildable / road / blocked).
exports.getCoachDepotMapConfig = onRequest(
  { region: 'europe-west2', invoker: 'public' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const mapConfig = await loadCoachDepotMapConfig(db);
      res.status(200).json({ mapConfig: serializeCoachDepotMapConfig(mapConfig) });
    } catch (error) {
      console.error('getCoachDepotMapConfig failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load map config.' });
    }
  }),
);

// POST → admin: save starter map template.
exports.saveCoachDepotMapConfig = onRequest(
  { region: 'europe-west2', invoker: 'public' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const body = req.body?.mapConfig || req.body || {};
      const mapConfig = await saveCoachDepotMapConfig(db, body, {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || '',
        FieldValue: admin.firestore.FieldValue,
      });
      res.status(200).json({ mapConfig: serializeCoachDepotMapConfig(mapConfig) });
    } catch (error) {
      console.error('saveCoachDepotMapConfig failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to save map config.' });
    }
  }),
);

// POST → admin: save per-sprite building anchors (scale / ox / oy).
exports.saveCoachDepotSpriteAnchors = onRequest(
  { region: 'europe-west2', invoker: 'public' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const anchors = await saveCoachDepotSpriteAnchors(db, req.body || {}, {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || '',
        FieldValue: admin.firestore.FieldValue,
      });
      res.status(200).json({ spriteAnchors: anchors });
    } catch (error) {
      console.error('saveCoachDepotSpriteAnchors failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to save sprite anchors.' });
    }
  }),
);

// GET → admin: current Coach Depot custom asset map (+ defaults if unset).
exports.getCoachDepotAssetMap = onRequest(
  { region: 'europe-west2', invoker: 'public' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const assetMap = await loadCoachDepotAssetMap(db);
      res.status(200).json({ assetMap });
    } catch (error) {
      console.error('getCoachDepotAssetMap failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to load asset map.' });
    }
  }),
);

// POST → admin: save Coach Depot custom asset map (buildings / decors / vehicles).
exports.saveCoachDepotAssetMap = onRequest(
  { region: 'europe-west2', invoker: 'public' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const assetMap = await saveCoachDepotAssetMap(db, req.body || {}, {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || '',
        FieldValue: admin.firestore.FieldValue,
      });
      res.status(200).json({ assetMap });
    } catch (error) {
      console.error('saveCoachDepotAssetMap failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to save asset map.' });
    }
  }),
);

const FUN_LEADERBOARD_LIMIT = 2000;

const FUN_GAME_COLLECTIONS = {
  trivia: 'trivia_answers',
  wordle: 'wordle_games',
  nonogram: 'nonogram_games',
  sokoban: 'sokoban_games',
  boggle: 'boggle_games',
  connections: 'connections_games',
  enclose: 'enclose_games',
  letterbox: 'letterbox_games',
  pipes: 'pipes_games',
  toolboxkick: 'toolbox_kick_games',
  wanted: 'wanted_games',
  stackwalk: 'stack_walk_games',
  countryholes: 'country_holes_games',
  coachpark: 'coach_park_games',
};

async function buildCountryHolesLeaderboard(dayKey) {
  const snap = await db.collection('country_holes_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    const strokes = clampCountryHolesStrokes(data.strokes);
    const par = clampCountryHolesPar(data.par);
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'ready',
      strokes,
      par,
      toPar: clampCountryHolesToPar(data.toPar, strokes, par),
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won');

  rows.sort(compareCountryHolesRows);
  assignJointRanks(rows, (a, b) => a.strokes === b.strokes && a.toPar === b.toPar);

  return rows.map((row) => ({
    uid: row.uid,
    fullName: row.fullName,
    status: row.status,
    strokes: row.strokes,
    par: row.par,
    toPar: row.toPar,
    rank: row.rank,
    joint: row.joint,
    medal: row.medal,
    completedAt: row.completedAt,
    resultLabel: countryHolesResultLabel(row),
  }));
}

async function buildCoachParkLeaderboard(dayKey) {
  const snap = await db.collection('coach_park_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const parsed = snap.docs.map((doc) => {
    const data = doc.data() || {};
    const durationMs = clampCoachParkDurationMs(data.durationMs);
    const bumps = clampCoachParkBumps(data.bumps);
    const rawScore = Number(data.scoreMs);
    const scoreMs = Number.isFinite(rawScore) && rawScore > 0
      ? Math.max(durationMs, Math.floor(rawScore))
      : computeCoachParkScoreMs(durationMs, bumps);
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'ready',
      durationMs,
      bumps,
      scoreMs,
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
    };
  });

  const wonRows = parsed.filter((row) => row.status === 'won');
  wonRows.sort(compareCoachParkRows);
  assignJointRanks(wonRows, (a, b) => a.scoreMs === b.scoreMs && a.bumps === b.bumps);

  const lostRows = parsed
    .filter((row) => row.status === 'lost')
    .sort((a, b) => String(a.completedAt || '').localeCompare(String(b.completedAt || '')));

  return [
    ...wonRows.map((row) => ({
      uid: row.uid,
      fullName: row.fullName,
      status: row.status,
      durationMs: row.durationMs,
      bumps: row.bumps,
      scoreMs: row.scoreMs,
      rank: row.rank,
      joint: row.joint,
      medal: row.medal,
      failed: false,
      completedAt: row.completedAt,
      resultLabel: coachParkResultLabel(row),
    })),
    ...lostRows.map((row) => ({
      uid: row.uid,
      fullName: row.fullName,
      status: row.status,
      durationMs: row.durationMs,
      bumps: row.bumps,
      scoreMs: row.scoreMs,
      rank: null,
      joint: false,
      medal: null,
      failed: true,
      completedAt: row.completedAt,
      resultLabel: coachParkResultLabel(row),
    })),
  ];
}

async function buildStackWalkLeaderboard(dayKey) {
  const snap = await db.collection('stack_walk_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'ready',
      distanceM: clampStackWalkDistance(data.distanceM),
      durationMs: Number.isFinite(data.durationMs) ? data.durationMs : null,
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won');

  rows.sort(compareStackWalkRows);
  assignJointRanks(rows, (a, b) => a.distanceM === b.distanceM);

  return rows.map((row) => ({
    uid: row.uid,
    fullName: row.fullName,
    status: row.status,
    distanceM: row.distanceM,
    durationMs: row.durationMs,
    rank: row.rank,
    joint: row.joint,
    medal: row.medal,
    completedAt: row.completedAt,
    resultLabel: stackWalkResultLabel(row),
  }));
}

async function buildPipesLeaderboard(dayKey) {
  const snap = await db.collection('pipes_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'in_progress',
      moves: Number(data.moves) || 0,
      durationMs: Number.isFinite(data.durationMs) ? data.durationMs : Number.MAX_SAFE_INTEGER,
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won');

  rows.sort(comparePipesRows);
  assignJointRanks(rows, (a, b) => a.durationMs === b.durationMs && a.moves === b.moves);

  return rows.map((row) => {
    const hasDuration = Number.isFinite(row.durationMs) && row.durationMs < Number.MAX_SAFE_INTEGER;
    const durationLabel = hasDuration ? formatDuration(row.durationMs) : null;
    return {
      uid: row.uid,
      fullName: row.fullName,
      status: row.status,
      moves: row.moves,
      rank: row.rank,
      joint: row.joint,
      medal: row.medal,
      durationMs: hasDuration ? row.durationMs : null,
      durationLabel,
      completedAt: row.completedAt,
      resultLabel: pipesResultLabel(row, formatDuration),
    };
  });
}

async function buildToolboxKickLeaderboardBundle(dayKey) {
  // Day board: query by dayKey so recent scores cannot fall outside a global won-limit.
  const daySnap = await db.collection('toolbox_kick_games')
    .where('dayKey', '==', dayKey)
    .limit(FUN_LEADERBOARD_LIMIT)
    .get();
  // All-time pool: won games (cap is high enough for current volume).
  const allSnap = await db.collection('toolbox_kick_games')
    .where('status', '==', 'won')
    .limit(FUN_LEADERBOARD_LIMIT)
    .get();
  const { worldRecord, personalBests } = collectToolboxKickRecords(allSnap.docs);
  const allTimeTop10 = collectToolboxKickAllTimeTop(allSnap.docs, 10);
  const wrDistance = worldRecord ? worldRecord.distanceM : null;

  const rows = daySnap.docs.map((doc) => {
    const data = doc.data() || {};
    const runCount = Math.max(1, Math.floor(Number(data.runCount) || 1));
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'in_progress',
      mode: normalizeToolboxKickMode(data.mode),
      distanceM: clampToolboxKickDistance(data.distanceM),
      energyDrinkUsed: Boolean(data.energyDrinkUsed),
      forfeited: Boolean(data.forfeited),
      caughtCheating: Boolean(data.caughtCheating),
      punished: Boolean(data.punished),
      runCount,
      investigate: runCount > 25,
      shameScore: Boolean(data.shameScore),
      resultLabelOverride: data.resultLabelOverride ? String(data.resultLabelOverride) : null,
      leaderboardGif: data.leaderboardGif ? String(data.leaderboardGif) : null,
      highlights: data.highlights ? sanitizeToolboxHighlights(data.highlights) : null,
      dayKey: data.dayKey || '',
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => (
    row.dayKey === dayKey
    && !row.forfeited
    && !row.shameScore
    && (
      row.status === 'won'
      // Mid-round / bonus-reopen with a kept best still belongs on today's board.
      || (row.status === 'in_progress' && Number(row.distanceM) !== 0)
    )
  ));

  // Shame scores always sink to the bottom; everyone else by distance.
  rows.sort((a, b) => {
    if (Boolean(a.shameScore) !== Boolean(b.shameScore)) {
      return a.shameScore ? 1 : -1;
    }
    return compareToolboxKickRows(a, b);
  });
  assignJointRanks(rows, (a, b) => (
    a.distanceM === b.distanceM
    && Boolean(a.forfeited) === Boolean(b.forfeited)
    && Boolean(a.shameScore) === Boolean(b.shameScore)
  ));

  const leaderboard = rows.map((row) => {
    const personalBest = personalBests.get(row.uid);
    const isPersonalBest = Boolean(
      !row.forfeited
      && !row.shameScore
      && personalBest
      && personalBest.distanceM === row.distanceM,
    );
    const isWorldRecord = Boolean(
      !row.forfeited
      && !row.shameScore
      && wrDistance != null
      && row.distanceM === wrDistance,
    );
    return {
      uid: row.uid,
      fullName: row.fullName,
      status: row.status,
      mode: row.mode,
      distanceM: row.distanceM,
      energyDrinkUsed: row.energyDrinkUsed,
      forfeited: row.forfeited,
      caughtCheating: row.caughtCheating,
      punished: row.punished,
      runCount: row.runCount,
      investigate: row.investigate,
      shameScore: row.shameScore,
      leaderboardGif: row.leaderboardGif,
      highlights: row.highlights || null,
      failed: row.forfeited || row.shameScore,
      rank: row.rank,
      joint: row.joint,
      medal: (row.forfeited || row.shameScore) ? null : row.medal,
      completedAt: row.completedAt,
      resultLabel: toolboxKickResultLabel(row),
      isPersonalBest,
      isWorldRecord,
    };
  });

  return { leaderboard, allTimeRecord: worldRecord, allTimeTop10, personalBests };
}

async function buildToolboxKickLeaderboard(dayKey) {
  const { leaderboard } = await buildToolboxKickLeaderboardBundle(dayKey);
  return leaderboard;
}


async function buildLetterboxLeaderboard(dayKey) {
  const snap = await db.collection('letterbox_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'in_progress',
      wordCount: Number(data.wordCount) || 0,
      letterCount: Number(data.letterCount) || 0,
      par: Number(data.par) || 0,
      durationMs: Number.isFinite(data.durationMs) ? data.durationMs : Number.MAX_SAFE_INTEGER,
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won');

  rows.sort(compareLetterboxRows);
  assignJointRanks(rows, (a, b) => (
    a.wordCount === b.wordCount
    && a.letterCount === b.letterCount
    && a.durationMs === b.durationMs
  ));

  return rows.map((row) => {
    const hasDuration = Number.isFinite(row.durationMs) && row.durationMs < Number.MAX_SAFE_INTEGER;
    const durationLabel = hasDuration ? formatDuration(row.durationMs) : null;
    return {
      uid: row.uid,
      fullName: row.fullName,
      status: row.status,
      wordCount: row.wordCount,
      letterCount: row.letterCount,
      par: row.par,
      rank: row.rank,
      joint: row.joint,
      medal: row.medal,
      durationMs: hasDuration ? row.durationMs : null,
      durationLabel,
      completedAt: row.completedAt,
      resultLabel: letterboxResultLabel(row),
    };
  });
}

async function buildEncloseLeaderboard(dayKey) {
  const snap = await db.collection('enclose_games').where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
  const rows = snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || doc.id,
      fullName: data.fullName || 'Colleague',
      status: data.status || 'in_progress',
      score: Number(data.score) || 0,
      durationMs: Number.isFinite(data.durationMs) ? data.durationMs : Number.MAX_SAFE_INTEGER,
      completedAt: data.completedAt?.toDate?.()?.toISOString?.() || null,
    };
  }).filter((row) => row.status === 'won' || row.status === 'lost');

  const wins = rows.filter((row) => row.status === 'won');
  const fails = rows.filter((row) => row.status === 'lost');
  wins.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.durationMs !== b.durationMs) return a.durationMs - b.durationMs;
    const aTime = a.completedAt ? new Date(a.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.completedAt ? new Date(b.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });
  fails.sort((a, b) => {
    if (a.durationMs !== b.durationMs) return a.durationMs - b.durationMs;
    const aTime = a.completedAt ? new Date(a.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bTime = b.completedAt ? new Date(b.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });

  assignJointRanks(wins, (a, b) => a.score === b.score && a.durationMs === b.durationMs);
  fails.forEach((row) => {
    row.rank = null;
    row.joint = false;
    row.medal = null;
    row.failed = true;
    row.rankLabel = '💩';
  });

  return [...wins, ...fails].map((row) => {
    const hasDuration = Number.isFinite(row.durationMs) && row.durationMs < Number.MAX_SAFE_INTEGER;
    const durationLabel = hasDuration ? formatDuration(row.durationMs) : null;
    return {
      rank: row.rank,
      joint: Boolean(row.joint),
      medal: row.medal || null,
      failed: Boolean(row.failed),
      rankLabel: row.rankLabel || (row.rank ? ordinal(row.rank) : '💩'),
      uid: row.uid,
      fullName: row.fullName,
      status: row.status,
      score: row.score,
      durationMs: hasDuration ? row.durationMs : null,
      durationLabel,
      completedAt: row.completedAt,
      resultLabel: row.status === 'won'
        ? `${row.score} pts${durationLabel ? ` · ${durationLabel}` : ''}`
        : '💩 Escaped',
    };
  });
}

async function buildLeaderboardForGame(gameKey, dayKey) {
  if (gameKey === 'trivia') return buildTriviaLeaderboard(dayKey);
  if (gameKey === 'wordle') return buildWordleLeaderboard(dayKey);
  if (gameKey === 'nonogram') return buildNonogramLeaderboard(dayKey);
  if (gameKey === 'sokoban') return buildSokobanLeaderboard(dayKey);
  if (gameKey === 'boggle') return buildBoggleLeaderboard(dayKey);
  if (gameKey === 'connections') return buildConnectionsLeaderboard(dayKey);
  if (gameKey === 'enclose') return buildEncloseLeaderboard(dayKey);
  if (gameKey === 'letterbox') return buildLetterboxLeaderboard(dayKey);
  if (gameKey === 'pipes') return buildPipesLeaderboard(dayKey);
  if (gameKey === 'toolboxkick') return buildToolboxKickLeaderboard(dayKey);
  if (gameKey === 'wanted') return buildWantedLeaderboard(dayKey);
  if (gameKey === 'stackwalk') return buildStackWalkLeaderboard(dayKey);
  if (gameKey === 'countryholes') return buildCountryHolesLeaderboard(dayKey);
  if (gameKey === 'coachpark') return buildCoachParkLeaderboard(dayKey);
  return [];
}

// GET → Fun weekday rotation schedule for a day (and upcoming week preview).
exports.getFunRotation = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const settings = await loadFunRotationSettings(db);
      const todayKey = getLondonDayKey();
      const dayKey = String(req.query?.dayKey || todayKey).trim() || todayKey;
      const rotation = getFunRotationForDay(dayKey, settings);
      const upcoming = [];
      let cursor = dayKey;
      for (let i = 0; i < 14; i += 1) {
        upcoming.push(getFunRotationForDay(cursor, settings));
        const [y, m, d] = cursor.split('-').map(Number);
        const date = new Date(Date.UTC(y, m - 1, d, 12));
        date.setUTCDate(date.getUTCDate() + 1);
        cursor = date.toISOString().slice(0, 10);
      }
      res.status(200).json({
        todayKey,
        rotationStart: ROTATION_START_DAY_KEY,
        games: FUN_GAME_ROSTER,
        settings,
        rotation,
        upcoming,
        achievements: serializeAchievements(
          await loadFunStreaks(db, session.profile.uid, {
            todayKey,
            fullName: session.profile.fullName || session.profile.email || '',
            email: session.profile.email || '',
            FieldValue: admin.firestore.FieldValue,
          }),
          todayKey,
        ),
      });
    } catch (error) {
      console.error('getFunRotation failed', error);
      res.status(500).json({ error: error.message || 'Failed to load Fun rotation.' });
    }
  }),
);

// Alias used by hosting rewrite /api/getFunSchedule
exports.getFunSchedule = exports.getFunRotation;

// GET → current Fun rotation settings (admin).
exports.adminGetFunRotationSettings = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const settings = await loadFunRotationSettings(db, { force: true });
      const todayKey = getLondonDayKey();
      const preview = [];
      let cursor = todayKey;
      for (let i = 0; i < 14; i += 1) {
        preview.push(getFunRotationForDay(cursor, settings));
        const [y, m, d] = cursor.split('-').map(Number);
        const date = new Date(Date.UTC(y, m - 1, d, 12));
        date.setUTCDate(date.getUTCDate() + 1);
        cursor = date.toISOString().slice(0, 10);
      }
      res.status(200).json({
        settings,
        defaults: getDefaultRotationSettings(),
        games: FUN_GAME_ROSTER,
        preview,
      });
    } catch (error) {
      console.error('adminGetFunRotationSettings failed', error);
      res.status(500).json({ error: error.message || 'Failed to load Fun rotation settings.' });
    }
  }),
);

// POST { permanentGameKeys, rotatedDailyCount } → save Fun rotation settings.
exports.adminSaveFunRotationSettings = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const settings = await saveFunRotationSettings(db, {
        permanentGameKeys: req.body?.permanentGameKeys,
        rotatedDailyCount: req.body?.rotatedDailyCount,
      }, {
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || '',
        FieldValue: admin.firestore.FieldValue,
      });
      const todayKey = getLondonDayKey();
      const preview = [];
      let cursor = todayKey;
      for (let i = 0; i < 14; i += 1) {
        preview.push(getFunRotationForDay(cursor, settings));
        const [y, m, d] = cursor.split('-').map(Number);
        const date = new Date(Date.UTC(y, m - 1, d, 12));
        date.setUTCDate(date.getUTCDate() + 1);
        cursor = date.toISOString().slice(0, 10);
      }
      res.status(200).json({
        settings,
        games: FUN_GAME_ROSTER,
        preview,
      });
    } catch (error) {
      console.error('adminSaveFunRotationSettings failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to save Fun rotation settings.' });
    }
  }),
);

// GET → list Wordle suspected cheaters (Fun Admin).
exports.adminListWordleSuspects = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const suspects = await listWordleSuspectRecords();
      res.status(200).json({ suspects });
    } catch (error) {
      console.error('adminListWordleSuspects failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to list Wordle suspects.' });
    }
  }),
);

// POST { uid, suspected } → mark / unmark a Wordle suspected cheater.
exports.adminSetWordleSuspect = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }

    const uid = String(req.body?.uid || '').trim();
    const suspected = Boolean(req.body?.suspected);
    if (!uid) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }

    try {
      const userRef = db.collection('users').doc(uid);
      const userSnap = await userRef.get();
      if (!userSnap.exists) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const userData = userSnap.data() || {};
      const fullName = userData.fullName || userData.email || 'Colleague';
      const email = userData.email || '';
      const suspectRef = db.collection('fun_wordle_suspects').doc(uid);

      if (suspected) {
        await userRef.set({
          funFlags: {
            ...(userData.funFlags || {}),
            wordleSuspect: true,
            wordleSuspectMarkedAt: admin.firestore.FieldValue.serverTimestamp(),
            wordleSuspectMarkedByUid: session.profile.uid,
          },
        }, { merge: true });
        await suspectRef.set({
          uid,
          fullName,
          email,
          markedAt: admin.firestore.FieldValue.serverTimestamp(),
          markedByUid: session.profile.uid,
          markedByName: session.profile.fullName || session.profile.email || '',
        }, { merge: true });
      } else {
        await userRef.set({
          funFlags: {
            ...(userData.funFlags || {}),
            wordleSuspect: false,
            wordleSuspectClearedAt: admin.firestore.FieldValue.serverTimestamp(),
            wordleSuspectClearedByUid: session.profile.uid,
          },
        }, { merge: true });
        await suspectRef.delete().catch(() => null);
      }

      const suspects = await listWordleSuspectRecords();
      res.status(200).json({
        ok: true,
        uid,
        suspected,
        suspects,
      });
    } catch (error) {
      console.error('adminSetWordleSuspect failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to update Wordle suspect.' });
    }
  }),
);

// GET → list Little Dicks Toolbox punishments (Fun Admin).
exports.adminListToolboxPunishments = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const punishments = await listToolboxPunishmentRecords();
      res.status(200).json({ punishments });
    } catch (error) {
      console.error('adminListToolboxPunishments failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to list Toolbox punishments.' });
    }
  }),
);

// POST { uid, punished } → mark / unmark a Little Dicks Toolbox punishment.
exports.adminSetToolboxPunishment = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }

    const uid = String(req.body?.uid || '').trim();
    const punished = Boolean(req.body?.punished);
    if (!uid) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }

    try {
      const userRef = db.collection('users').doc(uid);
      const userSnap = await userRef.get();
      if (!userSnap.exists) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const userData = userSnap.data() || {};
      const fullName = userData.fullName || userData.email || 'Colleague';
      const email = userData.email || '';
      const punishRef = db.collection('fun_toolbox_punishments').doc(uid);

      if (punished) {
        await userRef.set({
          funFlags: {
            ...(userData.funFlags || {}),
            toolboxPunished: true,
            toolboxPunishedMarkedAt: admin.firestore.FieldValue.serverTimestamp(),
            toolboxPunishedMarkedByUid: session.profile.uid,
          },
        }, { merge: true });
        await punishRef.set({
          uid,
          fullName,
          email,
          markedAt: admin.firestore.FieldValue.serverTimestamp(),
          markedByUid: session.profile.uid,
          markedByName: session.profile.fullName || session.profile.email || '',
        }, { merge: true });
      } else {
        await userRef.set({
          funFlags: {
            ...(userData.funFlags || {}),
            toolboxPunished: false,
            toolboxPunishedClearedAt: admin.firestore.FieldValue.serverTimestamp(),
            toolboxPunishedClearedByUid: session.profile.uid,
          },
        }, { merge: true });
        await punishRef.delete().catch(() => null);
      }

      const punishments = await listToolboxPunishmentRecords();
      res.status(200).json({
        ok: true,
        uid,
        punished,
        punishments,
      });
    } catch (error) {
      console.error('adminSetToolboxPunishment failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to update Toolbox punishment.' });
    }
  }),
);

// GET → list admin-authored fun_content rows.
exports.adminListFunContent = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const type = String(req.query?.type || '').trim() || null;
      const items = await listFunContent(db, { type });
      res.status(200).json({ items });
    } catch (error) {
      console.error('adminListFunContent failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to list Fun content.' });
    }
  }),
);

// POST → create/update trivia, connections, or sokoban content in fun_content.
exports.adminSaveFunContent = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const type = String(req.body?.type || '').trim();
      const id = req.body?.id ? String(req.body.id).trim() : null;
      let payload;
      if (type === 'trivia') payload = validateTriviaPayload(req.body);
      else if (type === 'connections') payload = validateConnectionsPayload(req.body);
      else if (type === 'sokoban') payload = validateSokobanPayload(req.body);
      else {
        res.status(400).json({ error: 'type must be trivia, connections, or sokoban.' });
        return;
      }
      if (payload.scheduledFor) {
        if (!FUN_DAY_KEY_RE.test(String(payload.scheduledFor))) {
          res.status(400).json({ error: 'scheduledFor must be YYYY-MM-DD.' });
          return;
        }
        // Scheduling implies publish so the daily resolver can pick it up.
        payload.status = 'published';
      }
      const item = await saveFunContent(db, {
        id,
        payload,
        uid: session.profile.uid,
        FieldValue: admin.firestore.FieldValue,
      });
      res.status(200).json({ id: item.id, item });
    } catch (error) {
      console.error('adminSaveFunContent failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to save Fun content.' });
    }
  }),
);

// POST { id } → delete fun_content row.
exports.adminDeleteFunContent = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const result = await deleteFunContent(db, String(req.body?.id || '').trim());
      res.status(200).json(result);
    } catch (error) {
      console.error('adminDeleteFunContent failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to delete Fun content.' });
    }
  }),
);

// GET → preview a published/draft content item.
exports.previewFunContent = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const id = String(req.query?.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'id is required.' });
        return;
      }
      const snap = await db.collection('fun_content').doc(id).get();
      if (!snap.exists) {
        res.status(404).json({ error: 'Content not found.' });
        return;
      }
      const data = snap.data() || {};
      const item = {
        id: snap.id,
        ...data,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() || null,
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || null,
      };
      let preview = null;
      if (item.type === 'trivia') {
        preview = {
          type: 'trivia',
          question: publicQuestion(triviaFromContent(item, item.scheduledFor || getLondonDayKey())),
          correctIndex: item.correctIndex,
        };
      } else if (item.type === 'connections') {
        const puzzle = connectionsFromContent(item, item.scheduledFor || getLondonDayKey(), CONNECTIONS_DIFFICULTIES);
        preview = {
          type: 'connections',
          puzzle: publicConnectionsPuzzle(puzzle, { reveal: true }),
        };
      }
      res.status(200).json({ item, preview });
    } catch (error) {
      console.error('previewFunContent failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to preview Fun content.' });
    }
  }),
);

// POST { gameKey, scope: 'me'|'day', dayKey? } → admin testing reset.
exports.listFunContent = exports.adminListFunContent;
exports.saveFunContent = exports.adminSaveFunContent;
exports.deleteFunContent = exports.adminDeleteFunContent;

exports.adminResetFunGame = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }

    try {
      const gameKey = String(req.body?.gameKey || '').trim();
      const scope = String(req.body?.scope || 'me').trim();
      const collectionName = FUN_GAME_COLLECTIONS[gameKey];
      if (!collectionName) {
        res.status(400).json({ error: 'Unknown gameKey.' });
        return;
      }

      const todayKey = getLondonDayKey();
      const dayKey = String(req.body?.dayKey || todayKey).trim() || todayKey;
      let deleted = 0;

      if (scope === 'day') {
        const snap = await db.collection(collectionName).where('dayKey', '==', dayKey).limit(FUN_LEADERBOARD_LIMIT).get();
        const batch = db.batch();
        snap.docs.forEach((doc) => {
          batch.delete(doc.ref);
          deleted += 1;
        });
        if (deleted) await batch.commit();
      } else {
        // Prefer deterministic doc id used by most games; fall back to query.
        const directId = `${dayKey}_${session.profile.uid}`;
        const directRef = db.collection(collectionName).doc(directId);
        const directSnap = await directRef.get();
        if (directSnap.exists) {
          await directRef.delete();
          deleted = 1;
        } else {
          const snap = await db.collection(collectionName)
            .where('dayKey', '==', dayKey)
            .where('uid', '==', session.profile.uid)
            .limit(5)
            .get();
          const batch = db.batch();
          snap.docs.forEach((doc) => {
            batch.delete(doc.ref);
            deleted += 1;
          });
          if (deleted) await batch.commit();
        }
      }

      const leaderboard = await buildLeaderboardForGame(gameKey, dayKey);
      await syncDayMedals(db, {
        gameKey,
        dayKey,
        leaderboardRows: leaderboard,
        FieldValue: admin.firestore.FieldValue,
      });

      res.status(200).json({
        ok: true,
        gameKey,
        scope,
        dayKey,
        deleted,
        leaderboard,
        totalPlayed: leaderboard.length,
      });
    } catch (error) {
      console.error('adminResetFunGame failed', error);
      res.status(500).json({ error: 'Failed to reset fun game.' });
    }
  }),
);

// POST {} → admin: recompute historical medals from all Fun leaderboards.
exports.adminBackfillFunMedals = onRequest(
  {
    region: 'europe-west2',
    timeoutSeconds: 300,
    memory: '512MiB',
  },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }

    try {
      const builders = {
        trivia: (dayKey) => buildTriviaLeaderboard(dayKey),
        wordle: (dayKey) => buildWordleLeaderboard(dayKey),
        nonogram: (dayKey) => buildNonogramLeaderboard(dayKey),
        sokoban: (dayKey) => buildSokobanLeaderboard(dayKey),
        boggle: (dayKey) => buildBoggleLeaderboard(dayKey),
        connections: (dayKey) => buildConnectionsLeaderboard(dayKey),
        enclose: (dayKey) => buildEncloseLeaderboard(dayKey),
        letterbox: (dayKey) => buildLetterboxLeaderboard(dayKey),
        pipes: (dayKey) => buildPipesLeaderboard(dayKey),
        toolboxkick: (dayKey) => buildToolboxKickLeaderboard(dayKey),
        wanted: (dayKey) => buildWantedLeaderboard(dayKey),
        stackwalk: (dayKey) => buildStackWalkLeaderboard(dayKey),
        countryholes: (dayKey) => buildCountryHolesLeaderboard(dayKey),
        coachpark: (dayKey) => buildCoachParkLeaderboard(dayKey),
      };
      const dayKeysByGame = {};
      await Promise.all(Object.entries(FUN_GAME_COLLECTIONS).map(async ([gameKey, collectionName]) => {
        dayKeysByGame[gameKey] = await collectDayKeysFromCollection(db, collectionName);
      }));

      const result = await backfillAllMedals(db, {
        dayKeysByGame,
        builders,
        FieldValue: admin.firestore.FieldValue,
      });

      res.status(200).json({ ok: true, ...result, dayKeysByGame });
    } catch (error) {
      console.error('adminBackfillFunMedals failed', error);
      res.status(500).json({ error: 'Failed to backfill medals.' });
    }
  }),
);

// POST → reverse historic live fun_win coin awards (podium pays at midnight only).
exports.adminClawbackFunWinCoins = onRequest(
  {
    region: 'europe-west2',
    timeoutSeconds: 300,
    memory: '512MiB',
  },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }

    try {
      const result = await clawbackFunWinAwards(db, {
        FieldValue: admin.firestore.FieldValue,
      });
      res.status(200).json({
        message: `Reversed ${result.reversed} fun_win award(s) (${result.amountTotal} coins).`,
        ...result,
      });
    } catch (error) {
      console.error('adminClawbackFunWinCoins failed', error);
      res.status(500).json({ error: error.message || 'Failed to claw back fun_win coins.' });
    }
  }),
);

const COACH_CAPITALIST_CONFIG_DOC = 'coach_capitalist/config';
const COACH_CAPITALIST_SAVES = 'coach_capitalist_saves';
const COACH_CAPITALIST_SCORES = 'coach_capitalist_scores';

function rejectIfCoachCapBlocked(session, res) {
  if (isCoachCapitalistBlocked(session?.profile)) {
    res.status(403).json({
      error: 'You do not have access to Coach Capitalist.',
      blocked: true,
    });
    return true;
  }
  return false;
}

function serializeScheduledSeasonLaunch(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const launchAtMs = Number(raw.launchAtMs) || 0;
  if (!launchAtMs) return null;
  return {
    seasonId: String(raw.seasonId || '2026-S5'),
    launchAtMs,
    executedAtMs: raw.executedAtMs ? Number(raw.executedAtMs) : null,
  };
}

async function getCoachCapitalistConfigWithAutoLaunch() {
  const ref = db.doc(COACH_CAPITALIST_CONFIG_DOC);
  let snap = await ref.get();
  let data = snap.exists ? (snap.data() || {}) : {};
  const sched = data.scheduledSeasonLaunch;
  if (sched && !sched.executedAtMs && Number(sched.launchAtMs) > 0 && Date.now() >= Number(sched.launchAtMs)) {
    try {
      const launched = await maybeRunScheduledSeasonLaunch(db, {
        FieldValue: admin.firestore.FieldValue,
        source: 'lazy_api',
      });
      if (launched?.ran || launched?.inProgress) {
        snap = await ref.get();
        data = snap.exists ? (snap.data() || {}) : {};
      }
    } catch (err) {
      console.error('lazy maybeRunScheduledSeasonLaunch failed', err);
    }
  }
  return data;
}
const COACH_CAP_DEPOT_IDS = ['local', 'regional', 'national'];
const COACH_CAP_MILESTONES = [
  { id: 'life_1m', at: 1e6, coins: 5, label: '£1 million lifetime' },
  { id: 'life_1b', at: 1e9, coins: 10, label: '£1 billion lifetime' },
  { id: 'life_1t', at: 1e12, coins: 25, label: '£1 trillion lifetime' },
  { id: 'life_1qa', at: 1e15, coins: 50, label: '£1 quadrillion lifetime' },
  { id: 'life_1qi', at: 1e18, coins: 75, label: '£1 quintillion lifetime' },
];

function coachCapitalistLifetimeSortKey(lifetimeEarnings) {
  const n = Number(lifetimeEarnings);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.log10(n);
}

/** Weights must match frontend coachCapitalist.js DEPOTS.lifetimeWeight */
const COACH_CAP_LIFETIME_WEIGHT = { local: 1, regional: 2.5, national: 0.5 };

function coachCapitalistTotalLifetime(state) {
  if (!state?.depots) return 0;
  let sum = 0;
  for (const id of COACH_CAP_DEPOT_IDS) {
    const life = Math.max(0, Number(state.depots?.[id]?.lifetimeEarnings) || 0);
    const weight = COACH_CAP_LIFETIME_WEIGHT[id] || 1;
    sum += life * weight;
  }
  return sum;
}

function coachCapitalistTotalSession(state) {
  if (!state?.depots) return 0;
  let sum = 0;
  for (const id of COACH_CAP_DEPOT_IDS) {
    sum += Math.max(0, Number(state.depots?.[id]?.sessionEarnings) || 0);
  }
  return sum;
}

/** Max shared backers from weighted lifetime (matches frontend ANGEL_SCALE = 180 = 150×1.2). */
function coachCapitalistAngelsFromLifetime(weightedLifetime) {
  const life = Math.max(0, Number(weightedLifetime) || 0);
  if (life <= 0) return 0;
  return Math.floor(180 * Math.sqrt(life / 1e15));
}

function clampCoachCapitalistAngels(state) {
  if (!state) return state;
  const maxTotal = coachCapitalistAngelsFromLifetime(coachCapitalistTotalLifetime(state));
  const spent = Math.max(0, Number(state.angelsSpent) || 0);
  const maxHeld = Math.max(0, maxTotal - spent);
  return {
    ...state,
    angels: Math.min(Math.max(0, Number(state.angels) || 0), maxHeld),
  };
}

/**
 * Scale depot lifetimeEarnings so weighted total equals target (or leave if already ≤).
 * Used for admin rebalance / lifetime caps after uncapped overnight play.
 */
function scaleCoachCapitalistLifetimeToTarget(rawState, targetWeighted) {
  const state = sanitizeCoachCapitalistSave(rawState);
  if (!state) return null;
  const target = Math.max(0, Number(targetWeighted) || 0);
  const current = coachCapitalistTotalLifetime(state);
  if (current > 0 && target < current) {
    const scale = target / current;
    for (const id of COACH_CAP_DEPOT_IDS) {
      const depot = state.depots[id];
      if (!depot) continue;
      const life = Math.max(0, Number(depot.lifetimeEarnings) || 0) * scale;
      depot.lifetimeEarnings = life;
      depot.sessionEarnings = Math.min(Math.max(0, Number(depot.sessionEarnings) || 0), life);
    }
  }
  return clampCoachCapitalistAngels(state);
}

function sanitizeCoachCapitalistSave(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const depotsIn = raw.depots && typeof raw.depots === 'object' ? raw.depots : {};
  const depots = {};
  for (const id of COACH_CAP_DEPOT_IDS) {
    const d = depotsIn[id] && typeof depotsIn[id] === 'object' ? depotsIn[id] : {};
    depots[id] = {
      cash: Math.max(0, Number(d.cash) || 0),
      lifetimeEarnings: Math.max(0, Number(d.lifetimeEarnings) || 0),
      sessionEarnings: Math.max(0, Number(d.sessionEarnings) || 0),
      owned: Array.isArray(d.owned) ? d.owned.map((n) => Math.max(0, Math.floor(Number(n) || 0))).slice(0, 16) : [],
      managers: Array.isArray(d.managers) ? d.managers.map(Boolean).slice(0, 16) : [],
      upgrades: Array.isArray(d.upgrades) ? d.upgrades.map((x) => String(x || '').slice(0, 80)).filter(Boolean).slice(0, 200) : [],
      angelUpgrades: Array.isArray(d.angelUpgrades)
        ? d.angelUpgrades.map((x) => String(x || '').slice(0, 80)).filter(Boolean).slice(0, 100)
        : [],
      angels: Math.max(0, Number(d.angels) || 0),
      angelsSpent: Math.max(0, Number(d.angelsSpent) || 0),
      angelBonusExtra: Math.max(0, Number(d.angelBonusExtra) || 0),
      progress: Array.isArray(d.progress) ? d.progress.map((n) => Math.max(0, Math.min(1, Number(n) || 0))).slice(0, 16) : [],
      running: Array.isArray(d.running) ? d.running.map(Boolean).slice(0, 16) : [],
      lastTick: Number(d.lastTick) || Date.now(),
      frenzyUntil: Math.max(0, Number(d.frenzyUntil) || 0),
      frenzySpeedMult: Number(d.frenzySpeedMult) || 2,
      underdogBoostUntil: Math.max(0, Number(d.underdogBoostUntil) || 0),
      breakdownUntil: Math.max(0, Number(d.breakdownUntil) || 0),
      breakdownSpeedMult: Number(d.breakdownSpeedMult) || 0.5,
      unlocked: id === 'local' ? true : Boolean(d.unlocked),
      syndicatesCompleted: Math.max(0, Math.floor(Number(d.syndicatesCompleted ?? raw.syndicatesCompleted) || 0)),
    };
  }
  const buyMode = raw.buyMode === 10 || raw.buyMode === 100 || raw.buyMode === 'max' || raw.buyMode === 'next' ? raw.buyMode : 1;
  const activeDepot = COACH_CAP_DEPOT_IDS.includes(raw.activeDepot) ? raw.activeDepot : 'local';
  // Shared wallet (migrate from per-depot piles if account cash missing)
  let cash = Math.max(0, Number(raw.cash) || 0);
  if (raw.cash == null) {
    cash = 0;
    for (const id of COACH_CAP_DEPOT_IDS) {
      cash += Math.max(0, Number(depots[id]?.cash) || 0);
    }
  }
  // Shared backers pool (migrate from per-depot if account fields missing)
  let angels = Math.max(0, Number(raw.angels) || 0);
  let angelsSpent = Math.max(0, Number(raw.angelsSpent) || 0);
  if (raw.angels == null && raw.angelsSpent == null) {
    angels = 0;
    angelsSpent = 0;
    for (const id of COACH_CAP_DEPOT_IDS) {
      angels += Math.max(0, Number(depots[id]?.angels) || 0);
      angelsSpent += Math.max(0, Number(depots[id]?.angelsSpent) || 0);
    }
  }
  const bonusAngels = Math.max(0, Math.floor(Number(raw.bonusAngels) || 0));
  const forfeitedAngels = Math.max(0, Math.floor(Number(raw.forfeitedAngels) || 0));
  const syndicatesCompleted = Math.max(0, Math.floor(Number(raw.syndicatesCompleted) || 0));
  const unopenedPacks = Math.max(0, Math.floor(Number(raw.unopenedPacks) || 0));
  const cardsRev = Math.max(0, Math.floor(Number(raw.cardsRev) || 0));
  const goldenTendersWon = Math.max(0, Math.floor(Number(raw.goldenTendersWon) || 0));
  const goldenTenderUntil = Math.max(0, Number(raw.goldenTenderUntil) || 0);
  const goldenTenderSpeedMult = Math.max(1, Math.min(10, Number(raw.goldenTenderSpeedMult) || 1));
  const goldenTenderImmuneUntil = Math.max(0, Number(raw.goldenTenderImmuneUntil) || 0);
  const rawOl = raw.oLicence && typeof raw.oLicence === 'object' ? raw.oLicence : {};
  const oLicence = {
    mode: rawOl.mode === 'amber' || rawOl.mode === 'red' ? rawOl.mode : 'green',
    heat: Math.max(0, Math.min(100, Number(rawOl.heat) || 0)),
    hotStreakSec: Math.max(0, Math.min(86400, Number(rawOl.hotStreakSec) || 0)),
    cleanStreakSec: Math.max(0, Math.min(86400, Number(rawOl.cleanStreakSec) || 0)),
    cleanBonusClaimedDay: String(rawOl.cleanBonusClaimedDay || '').slice(0, 16),
    prohibitionUntil: Math.max(0, Number(rawOl.prohibitionUntil) || 0),
    prohibitionSpeedMult: Math.max(0.1, Math.min(1, Number(rawOl.prohibitionSpeedMult) || 0.25)),
    inquiriesCount: Math.max(0, Math.floor(Number(rawOl.inquiriesCount) || 0)),
  };
  const cards = {};
  if (raw.cards && typeof raw.cards === 'object' && !Array.isArray(raw.cards)) {
    for (const [cardId, entry] of Object.entries(raw.cards)) {
      const cleanId = String(cardId || '').trim().slice(0, 80);
      if (!cleanId || !entry || typeof entry !== 'object') continue;
      const count = Math.max(0, Math.floor(Number(entry.count) || 0));
      if (count <= 0) continue;
      cards[cleanId] = {
        count,
        shinyCount: Math.max(0, Math.min(count, Math.floor(Number(entry.shinyCount) || 0))),
        firstDrawnAt: Math.max(0, Math.floor(Number(entry.firstDrawnAt) || 0)),
      };
    }
  }
  return {
    version: 1,
    activeDepot,
    buyMode,
    cash,
    angels,
    angelsSpent,
    bonusAngels,
    forfeitedAngels,
    unopenedPacks,
    cards,
    cardsRev,
    goldenTendersWon,
    goldenTenderUntil,
    goldenTenderSpeedMult,
    goldenTenderImmuneUntil,
    oLicence,
    depots,
    syndicatesCompleted,
  };
}

function coachCapitalistClaimedAngels(state) {
  if (!state || typeof state !== 'object') return 0;
  return Math.max(0, Number(state.angels) || 0) + Math.max(0, Number(state.angelsSpent) || 0);
}

function coachCapitalistUnlockedDepots(state) {
  if (!state || typeof state !== 'object' || !state.depots) return ['local'];
  const out = ['local'];
  const localD = state.depots.local || {};
  const regD = state.depots.regional || {};
  const natD = state.depots.national || {};
  const localAngelUps = Array.isArray(localD.angelUpgrades) ? localD.angelUpgrades : [];
  const regAngelUps = Array.isArray(regD.angelUpgrades) ? regD.angelUpgrades : [];
  const regUnlocked = Boolean(regD.unlocked)
    || Math.max(Number(localD.sessionEarnings) || 0, Number(localD.lifetimeEarnings) || 0) >= 1e12
    || (Number(regD.lifetimeEarnings) || 0) > 0
    || localAngelUps.includes('angel-early-perm-reg');
  if (regUnlocked) out.push('regional');
  const natUnlocked = Boolean(natD.unlocked)
    || Math.max(Number(regD.sessionEarnings) || 0, Number(regD.lifetimeEarnings) || 0) >= 1e16
    || (Number(natD.lifetimeEarnings) || 0) > 0
    || regAngelUps.includes('reg-angel-early-perm-nat');
  if (natUnlocked) out.push('national');
  return out;
}

async function upsertCoachCapitalistScore(
  uid,
  profile,
  lifetimeEarnings,
  { forceExact = false, claimedAngels = null, unlockedDepots = null } = {},
) {
  const life = Math.max(0, Number(lifetimeEarnings) || 0);
  const ref = db.collection(COACH_CAPITALIST_SCORES).doc(uid);
  const prev = await ref.get();
  const prevData = prev.exists ? (prev.data() || {}) : {};
  const previous = prev.exists ? Number(prevData.lifetimeEarnings) || 0 : 0;
  const next = forceExact ? life : Math.max(previous, life);
  const resolvedClaimed = claimedAngels != null
    ? Math.max(0, Number(claimedAngels) || 0)
    : Math.max(0, Number(prevData.claimedAngels) || 0);
  const prevDepots = Array.isArray(prevData.unlockedDepots) ? prevData.unlockedDepots : ['local'];
  const nextDepotsRaw = Array.isArray(unlockedDepots) ? unlockedDepots : prevDepots;
  const resolvedDepots = COACH_CAP_DEPOT_IDS.filter(
    (id) => id === 'local' || prevDepots.includes(id) || nextDepotsRaw.includes(id),
  );
  const payload = {
    uid,
    fullName: profile?.fullName || profile?.email || 'Employee',
    lifetimeEarnings: next,
    lifetimeSort: coachCapitalistLifetimeSortKey(next),
    claimedAngels: resolvedClaimed,
    unlockedDepots: resolvedDepots,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
  await ref.set(payload, { merge: true });
  return {
    lifetimeEarnings: next,
    claimedAngels: resolvedClaimed,
    unlockedDepots: resolvedDepots,
    updated: next !== previous,
    previous,
  };
}

async function loadCoachCapitalistLeaderboard(limit = 100) {
  const cap = Math.max(1, Math.min(200, Math.floor(Number(limit) || 100)));
  let rows = [];
  try {
    const snap = await db.collection(COACH_CAPITALIST_SCORES)
      .orderBy('lifetimeSort', 'desc')
      .limit(cap + 5)
      .get();
    rows = snap.docs
      .filter((doc) => !COACH_CAP_BLOCKED_UIDS.has(doc.id))
      .map((doc) => {
        const data = doc.data() || {};
        return {
          uid: doc.id,
          fullName: data.fullName || 'Employee',
          lifetimeEarnings: Number(data.lifetimeEarnings) || 0,
          claimedAngels: data.claimedAngels != null ? Math.max(0, Number(data.claimedAngels) || 0) : null,
          unlockedDepots: Array.isArray(data.unlockedDepots) ? data.unlockedDepots : null,
          updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || null,
        };
      });
  } catch (queryError) {
    console.warn('loadCoachCapitalistLeaderboard ordered query failed', queryError?.message || queryError);
    const snap = await db.collection(COACH_CAPITALIST_SCORES).limit(500).get();
    rows = snap.docs
      .filter((doc) => !COACH_CAP_BLOCKED_UIDS.has(doc.id))
      .map((doc) => {
        const data = doc.data() || {};
        return {
          uid: doc.id,
          fullName: data.fullName || 'Employee',
          lifetimeEarnings: Number(data.lifetimeEarnings) || 0,
          claimedAngels: data.claimedAngels != null ? Math.max(0, Number(data.claimedAngels) || 0) : null,
          unlockedDepots: Array.isArray(data.unlockedDepots) ? data.unlockedDepots : null,
          updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || null,
        };
      });
  }
  // Always re-sort in memory so every caller sees the same order
  // (covers missing lifetimeSort on older docs / index fallback).
  rows.sort((a, b) => {
    if (b.lifetimeEarnings !== a.lifetimeEarnings) return b.lifetimeEarnings - a.lifetimeEarnings;
    return String(a.fullName || '').localeCompare(String(b.fullName || ''));
  });
  const topRows = rows.slice(0, cap);

  // Backfill claimedAngels / unlockedDepots from COACH_CAPITALIST_SAVES for older score docs
  const missingRows = topRows.filter((r) => (r.claimedAngels == null || !Array.isArray(r.unlockedDepots)) && r.uid);
  if (missingRows.length > 0) {
    try {
      const refs = missingRows.map((r) => db.collection(COACH_CAPITALIST_SAVES).doc(r.uid));
      const snaps = await db.getAll(...refs);
      snaps.forEach((s, idx) => {
        const target = missingRows[idx];
        if (!target) return;
        const st = s.exists ? s.data()?.state : null;
        if (target.claimedAngels == null) target.claimedAngels = coachCapitalistClaimedAngels(st);
        if (!Array.isArray(target.unlockedDepots)) target.unlockedDepots = coachCapitalistUnlockedDepots(st);
      });
    } catch {
      for (const r of missingRows) {
        if (r.claimedAngels == null) r.claimedAngels = 0;
        if (!Array.isArray(r.unlockedDepots)) r.unlockedDepots = ['local'];
      }
    }
  }
  return topRows.map((r) => ({
    ...r,
    claimedAngels: Math.max(0, Number(r.claimedAngels) || 0),
    unlockedDepots: Array.isArray(r.unlockedDepots) && r.unlockedDepots.length > 0 ? r.unlockedDepots : ['local'],
  }));
}

async function coachCapitalistRankForUid(uid, lifetimeEarnings) {
  const life = Math.max(0, Number(lifetimeEarnings) || 0);
  const sortKey = coachCapitalistLifetimeSortKey(life);
  try {
    const higher = await db.collection(COACH_CAPITALIST_SCORES)
      .where('lifetimeSort', '>', sortKey)
      .count()
      .get();
    return (higher.data().count || 0) + 1;
  } catch {
    const rows = await loadCoachCapitalistLeaderboard(200);
    const idx = rows.findIndex((r) => r.uid === uid);
    if (idx >= 0) return idx + 1;
    return rows.filter((r) => r.lifetimeEarnings > life).length + 1;
  }
}

async function awardCoachCapitalistMilestones(uid, profile, lifetimeEarnings) {
  const life = Math.max(0, Number(lifetimeEarnings) || 0);
  const awarded = [];
  for (const mile of COACH_CAP_MILESTONES) {
    if (life < mile.at) continue;
    const result = await awardCoins(db, {
      uid,
      amount: mile.coins,
      reason: 'coach_capitalist_milestone',
      idempotencyKey: `coach_cap_milestone:${uid}:${mile.id}`,
      FieldValue: admin.firestore.FieldValue,
      fullName: profile?.fullName || profile?.email || '',
      meta: {
        source: 'coach_capitalist',
        refType: 'milestone',
        refId: mile.id,
        message: mile.label,
      },
    });
    if (result.awarded) {
      awarded.push({
        id: mile.id,
        label: mile.label,
        coins: mile.coins,
        balance: result.balance,
      });
    }
  }
  return awarded;
}

const COACH_CAP_UPPER_ACRONYMS = new Set([
  'XL', 'VIP', 'EV', 'AI', 'CPC', 'OBD', 'ANPR', 'USB', 'PA', 'CCTV', 'IPO', 'FTSE', 'UK', 'EU', 'P+R', 'GT', 'HD',
]);
const COACH_CAP_LOWER_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with',
]);
const COACH_CAP_SPECIAL_WORDS = {
  'wi-fi': 'Wi-Fi',
  'adblue': 'AdBlue',
};

function formatCoachCapTitleCase(input) {
  const raw = String(input || '').trim().replace(/\s+/g, ' ');
  if (!raw) return '';
  const words = raw.split(' ');
  return words
    .map((word, wIdx) => {
      const lowerWhole = word.toLowerCase();
      if (COACH_CAP_SPECIAL_WORDS[lowerWhole]) return COACH_CAP_SPECIAL_WORDS[lowerWhole];
      if (COACH_CAP_UPPER_ACRONYMS.has(word.toUpperCase())) return word.toUpperCase();
      if (wIdx > 0 && wIdx < words.length - 1 && COACH_CAP_LOWER_WORDS.has(lowerWhole)) {
        return lowerWhole;
      }
      // Handle hyphenated or slash-separated segments (e.g. tri-axle -> Tri-Axle)
      return word
        .split(/([-–/])/)
        .map((seg) => {
          if (seg === '-' || seg === '–' || seg === '/') return seg;
          if (!seg) return seg;
          const upper = seg.toUpperCase();
          if (COACH_CAP_UPPER_ACRONYMS.has(upper)) return upper;
          const lower = seg.toLowerCase();
          if (COACH_CAP_SPECIAL_WORDS[lower]) return COACH_CAP_SPECIAL_WORDS[lower];
          // Preserve leading symbols like ×3 or +10
          if (/^[×+\d]/.test(seg)) {
            return seg.replace(/[a-zA-Z]+/g, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
          }
          return seg.charAt(0).toUpperCase() + seg.slice(1).toLowerCase();
        })
        .join('');
    })
    .join(' ');
}

function normalizeCoachCapitalistNameConfig(raw) {
  const out = { depots: {} };
  const src = raw && typeof raw === 'object' ? raw : {};
  const depotsIn = src.depots && typeof src.depots === 'object' ? src.depots : {};
  const depotIds = ['local', 'regional', 'national'];
  for (const depotId of depotIds) {
    const entry = depotsIn[depotId] && typeof depotsIn[depotId] === 'object' ? depotsIn[depotId] : {};
    const businesses = {};
    const bizSrc = entry.businesses && typeof entry.businesses === 'object' ? entry.businesses : {};
    for (const [id, name] of Object.entries(bizSrc)) {
      const cleanId = String(id || '').trim().slice(0, 80);
      const cleanName = formatCoachCapTitleCase(String(name || '').trim()).slice(0, 80);
      if (cleanId && cleanName) businesses[cleanId] = cleanName;
    }
    const art = {};
    const artSrc = entry.art && typeof entry.art === 'object' ? entry.art : {};
    for (const [id, artVal] of Object.entries(artSrc)) {
      const cleanId = String(id || '').trim().slice(0, 80);
      const cleanArt = String(artVal || '').trim().slice(0, 160);
      if (cleanId && cleanArt) art[cleanId] = cleanArt;
    }
    const upgrades = {};
    const upSrc = entry.upgrades && typeof entry.upgrades === 'object' ? entry.upgrades : {};
    for (const [id, name] of Object.entries(upSrc)) {
      const cleanId = String(id || '').trim().slice(0, 80);
      const cleanName = formatCoachCapTitleCase(String(name || '').trim()).slice(0, 80);
      if (cleanId && cleanName) upgrades[cleanId] = cleanName;
    }
    const depotName = formatCoachCapTitleCase(String(entry.name || '').trim()).slice(0, 80);
    out.depots[depotId] = {
      ...(depotName ? { name: depotName } : {}),
      businesses,
      art,
      upgrades,
    };
  }
  return out;
}

// GET → shared Coach Capitalist display-name overrides + season / play-cap flags.
exports.getCoachCapitalistConfig = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    try {
      const uid = session.profile.uid;
      const data = await getCoachCapitalistConfigWithAutoLaunch();
      const [syndicateContract, userSaveSnap] = await Promise.all([
        getOrCreateSyndicateContract(db),
        db.collection(COACH_CAPITALIST_SAVES).doc(uid).get(),
      ]);
      const userData = userSaveSnap.exists ? (userSaveSnap.data() || {}) : {};
      const season = normalizeCoachCapSeasonConfig(data);
      const syndicatesCompleted = Math.max(
        0,
        Math.floor(Number(userData.syndicatesCompleted ?? userData.state?.syndicatesCompleted ?? 0)),
      );
      res.status(200).json({
        names: normalizeCoachCapitalistNameConfig(data.names || data),
        events: Array.isArray(data.events) ? data.events : null,
        seasonId: season.seasonId,
        dailyPlayCapMs: season.dailyPlayCapMs,
        awayEarningsEnabled: season.awayEarningsEnabled,
        forceResetToken: data.forceResetToken ? String(data.forceResetToken) : null,
        previousSeasonWrapup: data.previousSeasonWrapup || null,
        scheduledSeasonLaunch: serializeScheduledSeasonLaunch(data.scheduledSeasonLaunch),
        seasonIntroVersion: Number(data.seasonIntroVersion) || 1,
        syndicateContract: syndicateContract || null,
        pendingSyndicateReward: userData.pendingSyndicateReward || null,
        syndicatesCompleted,
        uid,
        isSyndicateDirector: isSyndicateDirector(session.profile),
      });
    } catch (error) {
      console.error('getCoachCapitalistConfig failed', error);
      res.status(500).json({ error: error.message || 'Failed to load Coach Capitalist config.' });
    }
  }),
);

// POST { names } → admin: save Coach Capitalist display-name overrides.
exports.saveCoachCapitalistConfig = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const action = String(req.body?.action || '').trim();
      if (action === 'listPlayTime') {
        const configSnap = await db.doc(COACH_CAPITALIST_CONFIG_DOC).get();
        const configData = configSnap.exists ? (configSnap.data() || {}) : {};
        const season = normalizeCoachCapSeasonConfig(configData);
        const result = await listCoachCapAdminPlayStatuses(db, {
          seasonId: season.seasonId,
          dailyPlayCapMs: season.dailyPlayCapMs,
          dayKey: getCoachCapPlayDayKey(),
        });
        res.status(200).json(result);
        return;
      }
      if (action === 'grantPlayTime') {
        const configSnap = await db.doc(COACH_CAPITALIST_CONFIG_DOC).get();
        const configData = configSnap.exists ? (configSnap.data() || {}) : {};
        const season = normalizeCoachCapSeasonConfig(configData);
        const dayKey = getCoachCapPlayDayKey();
        const grantRes = await adminAdjustCoachCapPlayTime(db, {
          uids: req.body?.uids || req.body?.uid,
          deltaBonusMs: req.body?.deltaBonusMs,
          mode: req.body?.mode || 'add',
          resetPlayed: Boolean(req.body?.resetPlayed),
          resetWeeklyBoosts: Boolean(req.body?.resetWeeklyBoosts),
          reason: req.body?.reason || '',
          seasonId: season.seasonId,
          dailyPlayCapMs: season.dailyPlayCapMs,
          FieldValue: admin.firestore.FieldValue,
          adminUid: session.profile.uid,
          adminName: session.profile.fullName || session.profile.email || 'Admin',
          dayKey,
        });
        const listRes = await listCoachCapAdminPlayStatuses(db, {
          seasonId: season.seasonId,
          dailyPlayCapMs: season.dailyPlayCapMs,
          dayKey,
        });
        res.status(200).json({ ...grantRes, ...listRes });
        return;
      }
      if (action === 'grantSpeedBooster') {
        const rawUids = Array.isArray(req.body?.uids)
          ? req.body.uids
          : (req.body?.uid ? [req.body.uid] : []);
        const cleanUids = Array.from(new Set(rawUids.map((id) => String(id || '').trim()).filter(Boolean)));
        if (!cleanUids.length) {
          res.status(400).json({ error: 'Select at least one player first.' });
          return;
        }
        const speedMult = Math.max(2, Math.min(100, Number(req.body?.speedMult) || 25));
        const durationMins = Math.max(0.5, Math.min(120, Number(req.body?.durationMins) || 3));
        const cleanReason = String(req.body?.reason || '').trim().slice(0, 140);
        const nowMs = Date.now();
        const adminName = session.profile.fullName || session.profile.email || 'Admin';

        let grantedCount = 0;
        for (const targetUid of cleanUids) {
          const saveRef = db.collection(COACH_CAPITALIST_SAVES).doc(targetUid);
          const snap = await saveRef.get();
          const data = snap.exists ? (snap.data() || {}) : {};
          const curSyndicates = Math.max(
            0,
            Math.floor(Number(data.syndicatesCompleted || data.state?.syndicatesCompleted) || 0),
          );
          const rewardId = `admin-booster-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
          const pendingSyndicateReward = {
            id: rewardId,
            modalTitle: `⚡ ${speedMult}× Fleet Overdrive!`,
            badgeText: '🚀 Admin Speed Booster',
            tenderTitle: `${speedMult}× Speed Overdrive (${durationMins} Mins)`,
            customMessage: cleanReason
              ? `${adminName} has awarded you a ${speedMult}× Fleet Speed Booster for ${durationMins} minutes! Note: ${cleanReason}`
              : `${adminName} has awarded you a ${speedMult}× Fleet Speed Booster for ${durationMins} minutes across all depots!`,
            confirmLabel: `Engage ${speedMult}× Overdrive!`,
            hideContribution: true,
            hideCoins: true,
            hideMultiplier: true,
            payoutCash: 0,
            syndicatesCompleted: curSyndicates,
            sponsorReward: {
              type: 'perks',
              icon: '⚡',
              labelPrefix: 'Booster Activated:',
              title: `${speedMult}× Fleet Overdrive (${durationMins} Mins)`,
              desc: `Every depot in your fleet is boosted to ${speedMult}× speed for ${durationMins} minutes!`,
              details: {
                durationHours: durationMins / 60,
                speedMult,
              },
            },
            awardedAt: nowMs,
          };
          await saveRef.set(
            {
              uid: targetUid,
              pendingSyndicateReward,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            },
            { merge: true },
          );
          grantedCount += 1;
        }
        res.status(200).json({ ok: true, grantedCount, speedMult, durationMins });
        return;
      }

      const updateData = {
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedByUid: session.profile.uid,
        updatedByName: session.profile.fullName || session.profile.email || '',
      };
      if (req.body?.names !== undefined) {
        updateData.names = normalizeCoachCapitalistNameConfig(req.body.names);
      }
      if (Array.isArray(req.body?.events)) {
        updateData.events = req.body.events;
      }
      await db.doc(COACH_CAPITALIST_CONFIG_DOC).set(updateData, { merge: true });
      res.status(200).json({ names: updateData.names, events: updateData.events });
    } catch (error) {
      console.error('saveCoachCapitalistConfig failed', error);
      res.status(500).json({ error: error.message || 'Failed to save Coach Capitalist config.' });
    }
  }),
);

// POST { lifetimeEarnings } → sync personal all-time Coach Capitalist earnings for leaderboard.
exports.syncCoachCapitalistScore = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    try {
      const lifetimeEarnings = Math.max(0, Number(req.body?.lifetimeEarnings) || 0);
      if (!Number.isFinite(lifetimeEarnings)) {
        res.status(400).json({ error: 'lifetimeEarnings must be a number.' });
        return;
      }
      const result = await upsertCoachCapitalistScore(
        session.profile.uid,
        session.profile,
        lifetimeEarnings,
      );
      const milestones = await awardCoachCapitalistMilestones(
        session.profile.uid,
        session.profile,
        result.lifetimeEarnings,
      );
      res.status(200).json(withCoinAwards({
        lifetimeEarnings: result.lifetimeEarnings,
        updated: result.updated,
        milestones,
      }, milestones.map((m) => ({ amount: m.coins, reason: 'coach_capitalist_milestone' }))));
    } catch (error) {
      console.error('syncCoachCapitalistScore failed', error);
      res.status(500).json({ error: error.message || 'Failed to sync score.' });
    }
  }),
);

// GET → shared all-time Coach Capitalist leaderboard (same board for every signed-in user).
exports.getCoachCapitalistLeaderboard = onRequest(
  { region: 'europe-west2', timeoutSeconds: 60 },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    try {
      const limit = Math.min(100, Math.max(5, Math.floor(Number(req.query?.limit) || 50)));
      const leaderboard = await loadCoachCapitalistLeaderboard(limit);
      const uid = session.profile.uid;
      const mineSnap = await db.collection(COACH_CAPITALIST_SCORES).doc(uid).get();
      const mineData = mineSnap.exists ? (mineSnap.data() || {}) : {};
      const myLife = mineSnap.exists
        ? Number(mineData.lifetimeEarnings) || 0
        : 0;
      let myClaimed = mineData.claimedAngels != null
        ? Math.max(0, Number(mineData.claimedAngels) || 0)
        : null;
      if (myClaimed == null) {
        const myRow = leaderboard.find((r) => r.uid === uid);
        if (myRow && myRow.claimedAngels != null) {
          myClaimed = myRow.claimedAngels;
        } else {
          try {
            const saveSnap = await db.collection(COACH_CAPITALIST_SAVES).doc(uid).get();
            myClaimed = saveSnap.exists ? coachCapitalistClaimedAngels(saveSnap.data()?.state) : 0;
          } catch {
            myClaimed = 0;
          }
        }
      }
      const myRank = myLife > 0 || mineSnap.exists
        ? await coachCapitalistRankForUid(uid, myLife)
        : null;
      res.status(200).json({
        leaderboard,
        count: leaderboard.length,
        me: {
          uid,
          fullName: session.profile.fullName || session.profile.email || 'Employee',
          lifetimeEarnings: myLife,
          claimedAngels: myClaimed,
          rank: myRank,
        },
      });
    } catch (error) {
      console.error('getCoachCapitalistLeaderboard failed', error);
      res.status(500).json({ error: error.message || 'Failed to load leaderboard.' });
    }
  }),
);

// Alias — older admin clients.
exports.adminCoachCapitalistLeaderboard = exports.getCoachCapitalistLeaderboard;

// GET → cloud save for this user (progress follows login across devices).
exports.getCoachCapitalistSave = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    try {
      const uid = session.profile.uid;
      const configData = await getCoachCapitalistConfigWithAutoLaunch();
      const [snap, syndicateContract] = await Promise.all([
        db.collection(COACH_CAPITALIST_SAVES).doc(uid).get(),
        getOrCreateSyndicateContract(db),
      ]);
      const data = snap.exists ? (snap.data() || {}) : {};
      const season = normalizeCoachCapSeasonConfig(configData);
      let state = data.state ? sanitizeCoachCapitalistSave(data.state) : null;
      const cardsRev = Math.max(
        Number(data.cardsRev) || 0,
        Number(state?.cardsRev) || 0,
      );
      if (state) state.cardsRev = cardsRev;
      const lifetimeCap = Number(data.lifetimeCap);
      const hasCap = Number.isFinite(lifetimeCap) && lifetimeCap >= 0;
      if (state && hasCap && coachCapitalistTotalLifetime(state) > lifetimeCap) {
        state = scaleCoachCapitalistLifetimeToTarget(state, lifetimeCap);
      }
      const lifetimeEarnings = state
        ? coachCapitalistTotalLifetime(state)
        : (Number(data.lifetimeEarnings) || 0);
      // Prefer config season wipe token so every client sees a new season.
      const forceResetToken = (configData.forceResetToken || data.forceResetToken)
        ? String(configData.forceResetToken || data.forceResetToken)
        : null;
      const play = await loadCoachCapPlayStatus(db, {
        uid,
        seasonId: season.seasonId,
        dailyPlayCapMs: season.dailyPlayCapMs,
        dayKey: getCoachCapPlayDayKey(),
      });
      const syndicatesCompleted = Math.max(
        0,
        Math.floor(Number(data.syndicatesCompleted ?? data.state?.syndicatesCompleted ?? 0)),
      );
      res.status(200).json({
        state,
        cardsRev,
        events: Array.isArray(configData.events) ? configData.events : null,
        lifetimeEarnings,
        lifetimeCap: hasCap ? lifetimeCap : null,
        forceResetToken,
        seasonId: season.seasonId,
        dailyPlayCapMs: season.dailyPlayCapMs,
        awayEarningsEnabled: season.awayEarningsEnabled,
        previousSeasonWrapup: configData.previousSeasonWrapup || null,
        scheduledSeasonLaunch: serializeScheduledSeasonLaunch(configData.scheduledSeasonLaunch),
        seasonIntroVersion: Number(configData.seasonIntroVersion) || 1,
        syndicateContract: syndicateContract || null,
        syndicatesCompleted,
        pendingSyndicateReward: data.pendingSyndicateReward || null,
        play,
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || null,
      });
    } catch (error) {
      console.error('getCoachCapitalistSave failed', error);
      res.status(500).json({ error: error.message || 'Failed to load save.' });
    }
  }),
);

// POST { state } → cloud save + score sync + milestone coins.
exports.saveCoachCapitalistSave = onRequest(
  { region: 'europe-west2', timeoutSeconds: 60 },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    try {
      const state = sanitizeCoachCapitalistSave(req.body?.state || req.body);
      if (!state) {
        res.status(400).json({ error: 'state is required.' });
        return;
      }
      const uid = session.profile.uid;
      const configData = await getCoachCapitalistConfigWithAutoLaunch();
      const season = normalizeCoachCapSeasonConfig(configData);
      const play = await loadCoachCapPlayStatus(db, {
        uid,
        seasonId: season.seasonId,
        dailyPlayCapMs: season.dailyPlayCapMs,
        dayKey: getCoachCapPlayDayKey(),
      });
      const lifetimeEarnings = coachCapitalistTotalLifetime(state);
      const ref = db.collection(COACH_CAPITALIST_SAVES).doc(uid);
      const prevSnap = await ref.get();
      const prevData = prevSnap.exists ? (prevSnap.data() || {}) : {};
      const prevLife = prevSnap.exists
        ? coachCapitalistTotalLifetime(prevData.state)
        : 0;
      const lifetimeCap = Number(prevData.lifetimeCap);
      const hasCap = Number.isFinite(lifetimeCap) && lifetimeCap >= 0;
      const cloudForceToken = (configData.forceResetToken || prevData.forceResetToken)
        ? String(configData.forceResetToken || prevData.forceResetToken)
        : '';
      const clientForceToken = String(req.body?.forceResetToken || '').trim();
      // Stale browser that has not loaded the admin/cloud wipe yet — never overwrite.
      const staleForceReset = Boolean(cloudForceToken) && clientForceToken !== cloudForceToken;
      const prevSession = prevSnap.exists ? coachCapitalistTotalSession(prevData.state) : 0;
      const clientSession = coachCapitalistTotalSession(state);
      const prevCash = Math.max(0, Number(prevData.state?.cash) || 0);
      const clientCash = Math.max(0, Number(state.cash) || 0);
      const lifeEps = Math.max(1, prevLife * 1e-12);
      const sameLife = prevSnap.exists && Math.abs(prevLife - lifetimeEarnings) <= lifeEps;
      // Daily play budget exhausted — freeze cloud progress (anti-forge). Away earnings still
      // apply client-side from lastTick on load / visibility; they sync once unlocked again.
      const playLocked = Boolean(play.locked);
      // Keep cloud when: higher lifetime, OR same lifetime but cloud is the post-claim
      // (lower session/cash) so a stale tab cannot undo a prestige.
      let keepPrev = staleForceReset || (playLocked && prevSnap.exists);
      if (!keepPrev && !hasCap && prevSnap.exists) {
        if (prevLife > lifetimeEarnings + lifeEps) {
          keepPrev = true;
        } else if (sameLife) {
          if (prevSession < clientSession) keepPrev = true;
        }
      }
      const prevOl = prevData.state?.oLicence || {};
      const prevProhib = Math.max(0, Number(prevOl.prohibitionUntil) || 0);
      const nextProhib = Math.max(0, Number(state.oLicence?.prohibitionUntil) || 0);
      const prevInq = Math.max(0, Math.floor(Number(prevOl.inquiriesCount) || 0));
      const nextInq = Math.max(0, Math.floor(Number(state.oLicence?.inquiriesCount) || 0));
      const newPublicInquiry = !staleForceReset && !playLocked && prevSnap.exists && (nextProhib > prevProhib || nextInq > prevInq);

      if (newPublicInquiry) {
        keepPrev = false;
      }

      let nextState = keepPrev
        ? sanitizeCoachCapitalistSave(prevData.state)
        : state;
      if (playLocked && !prevSnap.exists && lifetimeEarnings > 0) {
        nextState = sanitizeCoachCapitalistSave(emptyCoachCapitalistStarterState()) || state;
        keepPrev = true;
      }
      if (hasCap && coachCapitalistTotalLifetime(nextState) > lifetimeCap) {
        nextState = scaleCoachCapitalistLifetimeToTarget(nextState, lifetimeCap);
      }

      // Public Inquiry & Golden Tender anti-dodge monotonicity
      const prevForfeited = Math.max(0, Math.floor(Number(prevData.state?.forfeitedAngels) || 0));
      nextState.forfeitedAngels = Math.max(prevForfeited, Math.floor(Number(nextState.forfeitedAngels) || 0));

      const prevGtWon = Math.max(0, Math.floor(Number(prevData.goldenTendersWon ?? prevData.state?.goldenTendersWon) || 0));
      nextState.goldenTendersWon = Math.max(prevGtWon, Math.floor(Number(nextState.goldenTendersWon) || 0));

      const prevGtUntil = Math.max(0, Number(prevData.state?.goldenTenderUntil) || 0);
      nextState.goldenTenderUntil = Math.max(prevGtUntil, Number(nextState.goldenTenderUntil) || 0);
      nextState.goldenTenderSpeedMult = Math.max(
        Number(prevData.state?.goldenTenderSpeedMult) || 1,
        Number(nextState.goldenTenderSpeedMult) || 1,
      );
      const prevGtImm = Math.max(0, Number(prevData.state?.goldenTenderImmuneUntil) || 0);
      nextState.goldenTenderImmuneUntil = Math.max(prevGtImm, Number(nextState.goldenTenderImmuneUntil) || 0);

      nextState.oLicence = {
        ...(nextState.oLicence || {}),
        prohibitionUntil: Math.max(prevProhib, Number(nextState.oLicence?.prohibitionUntil) || 0),
        inquiriesCount: Math.max(prevInq, Math.floor(Number(nextState.oLicence?.inquiriesCount) || 0)),
      };

      const nextLife = coachCapitalistTotalLifetime(nextState);
      const nextClaimedAngels = coachCapitalistClaimedAngels(nextState);
      const nextUnlockedDepots = coachCapitalistUnlockedDepots(nextState);
      const shouldWrite = !keepPrev || (hasCap && nextLife < prevLife - 1e-6);
      // Fresh claim/prestige write — stamp a token so other open tabs cannot undo it.
      const postClaimWrite = shouldWrite
        && prevSnap.exists
        && sameLife
        && clientSession < prevSession;
      const nextForceToken = postClaimWrite
        ? `claim-${Date.now().toString(36)}`
        : cloudForceToken;
      const syndicatesCompleted = Math.max(
        Number(prevData.syndicatesCompleted) || 0,
        Number(prevData.state?.syndicatesCompleted) || 0,
        Number(nextState.syndicatesCompleted) || 0,
      );
      nextState.syndicatesCompleted = syndicatesCompleted;
      for (const id of COACH_CAP_DEPOT_IDS) {
        if (nextState.depots?.[id]) nextState.depots[id].syndicatesCompleted = syndicatesCompleted;
      }

      // Respect server-authoritative cardsRev from Workshop Forge / Tea Room Swap Board
      const prevCardsRev = Math.max(0, Math.floor(Number(prevData.cardsRev ?? prevData.state?.cardsRev) || 0));
      const clientCardsRev = Math.max(0, Math.floor(Number(nextState.cardsRev) || 0));
      const prevCardsObj = (prevData.state?.cards && typeof prevData.state.cards === 'object') ? prevData.state.cards : {};
      const nextCardsObj = (nextState.cards && typeof nextState.cards === 'object') ? nextState.cards : {};
      const countCardsTotal = (obj) => Object.values(obj).reduce((s, c) => s + Math.max(0, Number(c?.count) || 0), 0);
      const prevCardsTotal = countCardsTotal(prevCardsObj);
      const nextCardsTotal = countCardsTotal(nextCardsObj);
      const prevPacks = Math.max(0, Math.floor(Number(prevData.state?.unopenedPacks) || 0));
      const nextPacks = Math.max(0, Math.floor(Number(nextState.unopenedPacks) || 0));

      if (prevCardsRev > clientCardsRev) {
        nextState.cards = prevCardsObj;
        nextState.cardsRev = prevCardsRev;
        nextState.unopenedPacks = Math.max(prevPacks, nextPacks);
      } else {
        nextState.cardsRev = Math.max(prevCardsRev, clientCardsRev);
        if (prevCardsRev === clientCardsRev && prevCardsTotal > nextCardsTotal) {
          nextState.cards = prevCardsObj;
        }
        if (prevCardsRev === clientCardsRev) {
          const prevTotalPacks = prevPacks + Math.floor(prevCardsTotal / 3);
          const resolvedCardsTotal = Math.max(prevCardsTotal, nextCardsTotal);
          const nextTotalPacks = nextPacks + Math.floor(resolvedCardsTotal / 3);
          if (prevTotalPacks > nextTotalPacks) {
            nextState.unopenedPacks = Math.max(nextPacks, prevTotalPacks - Math.floor(resolvedCardsTotal / 3));
          }
        }
      }

      if (shouldWrite) {
        const payload = {
          uid,
          state: nextState,
          lifetimeEarnings: nextLife,
          lifetimeSort: coachCapitalistLifetimeSortKey(nextLife),
          claimedAngels: nextClaimedAngels,
          unlockedDepots: nextUnlockedDepots,
          syndicatesCompleted,
          cardsRev: nextState.cardsRev,
          goldenTendersWon: nextState.goldenTendersWon,
          seasonId: season.seasonId,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedByName: session.profile.fullName || session.profile.email || '',
        };
        if (postClaimWrite) payload.forceResetToken = nextForceToken;
        await ref.set(payload, { merge: true });
      }
      const score = await upsertCoachCapitalistScore(
        uid,
        session.profile,
        nextLife,
        { forceExact: hasCap, claimedAngels: nextClaimedAngels, unlockedDepots: nextUnlockedDepots },
      );
      const milestones = await awardCoachCapitalistMilestones(uid, session.profile, score.lifetimeEarnings);
      const rank = await coachCapitalistRankForUid(uid, score.lifetimeEarnings);
      res.status(200).json(withCoinAwards({
        state: nextState,
        cardsRev: nextState.cardsRev,
        lifetimeEarnings: score.lifetimeEarnings,
        claimedAngels: score.claimedAngels,
        lifetimeCap: hasCap ? lifetimeCap : null,
        forceResetToken: nextForceToken || null,
        seasonId: season.seasonId,
        dailyPlayCapMs: season.dailyPlayCapMs,
        awayEarningsEnabled: season.awayEarningsEnabled,
        play,
        keptCloud: keepPrev,
        playLocked,
        rank,
        milestones,
        syndicatesCompleted,
        pendingSyndicateReward: prevData.pendingSyndicateReward || null,
        updatedAt: new Date().toISOString(),
      }, milestones.map((m) => ({ amount: m.coins, reason: 'coach_capitalist_milestone' }))));
    } catch (error) {
      console.error('saveCoachCapitalistSave failed', error);
      res.status(500).json({ error: error.message || 'Failed to save progress.' });
    }
  }),
);

// POST → credit visible playtime toward the daily 60-minute budget (London day).
exports.coachCapitalistHeartbeat = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    try {
      const uid = session.profile.uid;
      const configData = await getCoachCapitalistConfigWithAutoLaunch();
      const season = normalizeCoachCapSeasonConfig(configData);
      const play = await creditCoachCapPlayHeartbeat(db, {
        uid,
        seasonId: season.seasonId,
        dailyPlayCapMs: season.dailyPlayCapMs,
        FieldValue: admin.firestore.FieldValue,
        dayKey: getCoachCapPlayDayKey(),
      });
      res.status(200).json({
        seasonId: season.seasonId,
        dailyPlayCapMs: season.dailyPlayCapMs,
        awayEarningsEnabled: season.awayEarningsEnabled,
        play,
      });
    } catch (error) {
      console.error('coachCapitalistHeartbeat failed', error);
      res.status(500).json({ error: error.message || 'Failed to record play heartbeat.' });
    }
  }),
);

// POST → spend 100 portal coins for +30 minutes play time (max 2× / London week).
exports.buyCoachCapitalistPlayBoost = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    try {
      const uid = session.profile.uid;
      const configData = await getCoachCapitalistConfigWithAutoLaunch();
      const season = normalizeCoachCapSeasonConfig(configData);
      const result = await purchaseCoachCapPlayTimeBoost(db, {
        uid,
        seasonId: season.seasonId,
        dailyPlayCapMs: season.dailyPlayCapMs,
        FieldValue: admin.firestore.FieldValue,
        fullName: session.profile.fullName || session.profile.email || '',
        dayKey: getCoachCapPlayDayKey(),
      });
      if (!result.ok) {
        if (result.error === 'insufficient_funds') {
          res.status(400).json({
            error: `Not enough coins — extra time costs ${COACH_CAP_TIME_BOOST_COST}.`,
            cost: COACH_CAP_TIME_BOOST_COST,
            walletBalance: result.walletBalance,
            play: result.play,
          });
          return;
        }
        if (result.error === 'weekly_limit') {
          res.status(400).json({
            error: 'You can buy extra play time twice per week (London time).',
            cost: COACH_CAP_TIME_BOOST_COST,
            walletBalance: result.walletBalance,
            play: result.play,
          });
          return;
        }
        res.status(400).json({
          error: 'Could not buy extra play time.',
          play: result.play,
        });
        return;
      }
      res.status(200).json({
        ok: true,
        spent: !result.duplicate,
        duplicate: Boolean(result.duplicate),
        cost: result.cost,
        bonusMsGranted: result.bonusMsGranted,
        walletBalance: result.walletBalance,
        seasonId: season.seasonId,
        dailyPlayCapMs: season.dailyPlayCapMs,
        play: result.play,
      });
    } catch (error) {
      console.error('buyCoachCapitalistPlayBoost failed', error);
      res.status(error.status || 500).json({ error: error.message || 'Failed to buy extra play time.' });
    }
  }),
);

// POST { amount?, vehicleCount?, contributionType?: 'cash'|'vehicle' } → contribute funds or vehicles to the active Syndicate Contract.
exports.contributeCoachCapitalistSyndicate = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    const contributionType = req.body?.contributionType === 'vehicle' ? 'vehicle' : 'cash';
    const amount = Number(req.body?.amount) || 0;
    const vehicleCount = Math.max(0, Math.floor(Number(req.body?.vehicleCount) || 0));

    if (contributionType === 'cash' && (!Number.isFinite(amount) || amount <= 0)) {
      res.status(400).json({ error: 'Cash contribution amount must be greater than zero.' });
      return;
    }
    if (contributionType === 'vehicle' && (!Number.isFinite(vehicleCount) || vehicleCount <= 0)) {
      res.status(400).json({ error: 'Vehicle donation count must be greater than zero.' });
      return;
    }

    try {
      const uid = session.profile.uid;
      const userName = session.profile.fullName || session.profile.email || 'Operator';
      // Monopoly lockout: #1 player on the leaderboard cannot join syndicates
      const topScoreSnap = await db.collection(COACH_CAPITALIST_SCORES)
        .orderBy('lifetimeSort', 'desc')
        .limit(1)
        .get();
      if (!topScoreSnap.empty) {
        const topDoc = topScoreSnap.docs[0];
        const topLife = Number(topDoc.data()?.lifetimeEarnings) || 0;
        if (topDoc.id === uid && topLife > 0) {
          res.status(403).json({
            error: '👑 Monopoly Lockout: As the #1 player on the leaderboard, you hold a market monopoly and cannot join Corporate Syndicates!',
          });
          return;
        }
      }
      const syndicateRef = db.doc('coach_capitalist/syndicate');
      const saveRef = db.collection(COACH_CAPITALIST_SAVES).doc(uid);

      const result = await db.runTransaction(async (tx) => {
        const [syndicateSnap, saveSnap] = await Promise.all([
          tx.get(syndicateRef),
          tx.get(saveRef),
        ]);
        if (!saveSnap.exists) {
          throw new Error('Save game not found.');
        }
        const saveData = saveSnap.data() || {};
        const state = saveData.state || {};
        if (!state.depots) state.depots = {};

        let contract = syndicateSnap.exists ? syndicateSnap.data() : null;
        if (!contract || contract.status !== 'active') {
          if (contract && contract.status === 'upcoming') {
            const openTimeStr = contract.opensAt
              ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' }).format(new Date(contract.opensAt))
              : 'later today';
            throw new Error(`This syndicate tender is scheduled to drop at ${openTimeStr} London time!`);
          }
          throw new Error('No active syndicate contract right now.');
        }
        if (contract.opensAt && Date.now() < contract.opensAt) {
          const openTimeStr = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' }).format(new Date(contract.opensAt));
          throw new Error(`This syndicate tender has not opened yet. It drops at ${openTimeStr} London time!`);
        }
        if (contract.expiresAt && Date.now() > contract.expiresAt) {
          throw new Error('The syndicate contract tender has closed.');
        }

        // Eligibility check (e.g. operators who already participated in today's earlier syndicate)
        if (Array.isArray(contract.excludedUids) && contract.excludedUids.includes(uid)) {
          throw new Error(contract.eligibilityNote || "You have already participated in a syndicate tender today! This tender is reserved for operators who haven't taken part yet today.");
        }

        // Fair play cap per operator to prevent 1 player from monopolizing 100%
        const maxShare = Number(contract.maxContributionShare) || 0;
        const prevContrib = contract.contributors?.[uid] || { fullName: userName, amount: 0, vehiclesDonated: 0 };
        const newContribAmount = (Number(prevContrib.amount) || 0) + (contributionType === 'cash' ? amount : 0);
        const newContribVehicles = (Number(prevContrib.vehiclesDonated) || 0) + (contributionType === 'vehicle' ? vehicleCount : 0);

        if (maxShare > 0) {
          const cashTarget = Number(contract.targetCash ?? contract.targetAmount) || 0;
          if (contributionType === 'cash' && cashTarget > 0) {
            const cashCap = Math.ceil(cashTarget * maxShare);
            if (newContribAmount > cashCap) {
              throw new Error(`Collective teamwork limit: You can pledge up to ${Math.round(maxShare * 100)}% of this tender so fellow operators can collaborate!`);
            }
          } else if (contributionType === 'vehicle') {
            const vehTarget = Number(contract.requiredVehicle?.targetCount) || 0;
            if (vehTarget > 0) {
              const vehCap = Math.ceil(vehTarget * maxShare);
              if (newContribVehicles > vehCap) {
                throw new Error(`Collective teamwork limit: You can donate up to ${Math.round(maxShare * 100)}% of the required fleet (${vehCap} vehicles) so fellow operators can collaborate!`);
              }
            }
          }
        }

        if (contributionType === 'cash') {
          const cash = Math.max(0, Number(state.cash) || 0);
          if (cash < amount) {
            throw new Error('Insufficient cash in your account.');
          }
          state.cash = cash - amount;
        } else {
          // Vehicle donation
          const reqV = contract.requiredVehicle;
          if (!reqV || !reqV.targetCount) {
            throw new Error('This contract tender does not accept vehicle donations.');
          }
          const dId = reqV.depotId || 'local';
          const bIdx = Number(reqV.businessIndex) || 0;
          const depot = state.depots[dId];
          const owned = Array.isArray(depot?.owned) ? (Number(depot.owned[bIdx]) || 0) : 0;
          if (owned < vehicleCount) {
            throw new Error(`Insufficient fleet. You only have ${owned} ${reqV.vehicleName || 'vehicles'} in your ${dId} depot.`);
          }
          if (!depot.owned) depot.owned = [];
          depot.owned[bIdx] = owned - vehicleCount;
        }

        tx.set(saveRef, { state, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });

        const newCurrentCash = (Number(contract.currentCash ?? contract.currentAmount) || 0) + (contributionType === 'cash' ? amount : 0);
        let updatedVehicle = contract.requiredVehicle ? { ...contract.requiredVehicle } : null;
        if (updatedVehicle && contributionType === 'vehicle') {
          updatedVehicle.currentCount = (Number(updatedVehicle.currentCount) || 0) + vehicleCount;
        }

        const cashTarget = Number(contract.targetCash ?? contract.targetAmount) || 0;
        const cashDone = newCurrentCash >= cashTarget;
        let vehicleDone = true;
        if (updatedVehicle && Number(updatedVehicle.targetCount) > 0) {
          vehicleDone = (Number(updatedVehicle.currentCount) || 0) >= Number(updatedVehicle.targetCount);
        }
        const isCompleted = cashDone && vehicleDone;

        const updatedContract = {
          ...contract,
          currentAmount: newCurrentCash,
          currentCash: newCurrentCash,
          ...(updatedVehicle ? { requiredVehicle: updatedVehicle } : {}),
          contributors: {
            ...(contract.contributors || {}),
            [uid]: {
              fullName: userName,
              amount: newContribAmount,
              vehiclesDonated: newContribVehicles,
              contributedAt: Date.now(),
            },
          },
          ...(isCompleted ? { status: 'completed', completedAt: Date.now() } : {}),
        };

        tx.set(syndicateRef, updatedContract, { merge: true });
        return { updatedContract, nextState: state, isCompleted };
      });

      if (result.isCompleted) {
        const contribUids = Object.keys(result.updatedContract.contributors || {});
        const sponsorReward = result.updatedContract.sponsorReward || null;
        const cashReturnMult = Number(sponsorReward?.details?.cashReturnMult) || 10;

        for (const cUid of contribUids) {
          const contrib = result.updatedContract.contributors[cUid];
          const pledged = Number(contrib?.amount) || 0;
          const vehiclesDonated = Number(contrib?.vehiclesDonated) || 0;
          const revenueBonus = pledged * cashReturnMult;

          try {
            await db.runTransaction(async (sTx) => {
              const pSaveRef = db.collection(COACH_CAPITALIST_SAVES).doc(cUid);
              const pSaveSnap = await sTx.get(pSaveRef);
              if (pSaveSnap.exists) {
                const pData = pSaveSnap.data() || {};
                const pState = pData.state || {};
                if (!pState.depots) pState.depots = {};
                const prevCount = Math.max(
                  0,
                  Math.floor(Number(pData.syndicatesCompleted ?? pState.syndicatesCompleted ?? 0)),
                );
                const nextCount = prevCount + 1;
                const nextMult = getSyndicateMultiplier(nextCount);
                pState.cash = (Number(pState.cash) || 0) + revenueBonus;
                pState.syndicatesCompleted = nextCount;
                for (const id of COACH_CAP_DEPOT_IDS) {
                  if (pState.depots[id]) pState.depots[id].syndicatesCompleted = nextCount;
                }

                // Apply Sponsor Reward directly to pState
                if (sponsorReward) {
                  if (sponsorReward.type === 'vehicles' && sponsorReward.details) {
                    const dId = sponsorReward.details.depotId || 'local';
                    const bIdx = Number(sponsorReward.details.businessIndex) || 0;
                    const grantCount = Number(sponsorReward.details.count) || 0;
                    if (pState.depots[dId]) {
                      if (!Array.isArray(pState.depots[dId].owned)) pState.depots[dId].owned = [];
                      pState.depots[dId].owned[bIdx] = (Number(pState.depots[dId].owned[bIdx]) || 0) + grantCount;
                    }
                  } else if (sponsorReward.type === 'managers' && sponsorReward.details) {
                    // Auto-hire next available managers in each depot
                    for (const dId of COACH_CAP_DEPOT_IDS) {
                      const d = pState.depots[dId];
                      if (d && Array.isArray(d.managers)) {
                        for (let m = 0; m < d.managers.length; m++) {
                          if (!d.managers[m]) {
                            d.managers[m] = true;
                            if (Array.isArray(d.running) && (d.owned?.[m] || 0) > 0) d.running[m] = true;
                            break;
                          }
                        }
                      }
                    }
                  } else if (sponsorReward.type === 'perks' && sponsorReward.details) {
                    const durMs = (Number(sponsorReward.details.durationHours) || 24) * 3600 * 1000;
                    const spd = Number(sponsorReward.details.speedMult) || 2;
                    const nowMs = Date.now();
                    for (const dId of COACH_CAP_DEPOT_IDS) {
                      if (pState.depots[dId]) {
                        pState.depots[dId].frenzyUntil = Math.max(Number(pState.depots[dId].frenzyUntil) || 0, nowMs) + durMs;
                        pState.depots[dId].frenzySpeedMult = spd;
                      }
                    }
                  }
                }

                sTx.set(pSaveRef, {
                  state: pState,
                  syndicatesCompleted: nextCount,
                  pendingSyndicateReward: {
                    id: result.updatedContract.instanceId || result.updatedContract.id,
                    tenderTitle: result.updatedContract.title,
                    pledged,
                    vehiclesDonated,
                    payoutCash: revenueBonus,
                    cashReturnMult,
                    coins: result.updatedContract.rewardCoins || 150,
                    tenderChipsBonus: 15,
                    syndicatesCompleted: nextCount,
                    multiplier: nextMult,
                    sponsorReward,
                    completedAt: Date.now(),
                  },
                  updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                }, { merge: true });
              }
            });
          } catch (pErr) {
            console.error('Failed to credit syndicate reward to save for', cUid, pErr);
          }

          // 1b. Award +15 Season 5 Golden Tender Chips for completing a Syndicate
          try {
            await awardSyndicateTenderChips(db, {
              uid: cUid,
              amount: 15,
              weekKey: getCoachCapWeekKey(),
              FieldValue: admin.firestore.FieldValue,
            });
          } catch (chipErr) {
            console.error('Failed to award syndicate Tender Chips for', cUid, chipErr);
          }

          // 2. Award portal coins if defined
          if (result.updatedContract.rewardCoins > 0) {
            try {
              await awardCoins(db, {
                uid: cUid,
                amount: result.updatedContract.rewardCoins,
                reason: 'coach_capitalist_syndicate_win',
                idempotencyKey: `syndicate_win:${result.updatedContract.instanceId || result.updatedContract.id}:${cUid}`,
                FieldValue: admin.firestore.FieldValue,
                fullName: contrib?.fullName || '',
              });
            } catch (e) {
              console.error('Syndicate coin reward error for', cUid, e);
            }
          }
        }
      }

      res.status(200).json({
        ok: true,
        contract: result.updatedContract,
        cash: result.nextState.cash,
        state: result.nextState,
      });
    } catch (error) {
      console.error('contributeCoachCapitalistSyndicate failed', error);
      res.status(400).json({ error: error.message || 'Contribution failed.' });
    }
  }),
);

// POST { id? } -> Player claims their pending syndicate dividend & multiplier confirmation.
exports.claimCoachCapitalistSyndicateReward = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    const uid = session.profile.uid;
    try {
      const pSaveRef = db.collection(COACH_CAPITALIST_SAVES).doc(uid);
      const snap = await pSaveRef.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'Save document not found.' });
        return;
      }
      const data = snap.data() || {};
      const pending = data.pendingSyndicateReward;
      if (!pending) {
        res.status(200).json({ ok: true, alreadyClaimed: true });
        return;
      }
      const syndicatesCompleted = Math.max(
        Number(data.syndicatesCompleted) || 0,
        Number(pending.syndicatesCompleted) || 1,
      );
      const updatePayload = {
        pendingSyndicateReward: admin.firestore.FieldValue.delete(),
        syndicatesCompleted,
        lastClaimedSyndicateAt: Date.now(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      if (data.state && typeof data.state === 'object' && !pending.serverCredited) {
        const cashBonus = Math.max(0, Number(pending.payoutCash) || 0);
        const bonusAngels = Math.max(0, Math.floor(Number(pending.bonusAngels) || 0));
        const nextDepots = { ...(data.state.depots || {}) };
        for (const [k, d] of Object.entries(nextDepots)) {
          nextDepots[k] = { ...d, syndicatesCompleted };
        }
        const sponsor = pending.sponsorReward;
        if (sponsor && sponsor.type === 'perks' && sponsor.details) {
          const durMs = (Number(sponsor.details.durationHours) || 24) * 3600 * 1000;
          const spd = Number(sponsor.details.speedMult) || 2;
          const nowMs = Date.now();
          for (const [k, d] of Object.entries(nextDepots)) {
            nextDepots[k] = {
              ...d,
              frenzyUntil: Math.max(Number(d.frenzyUntil) || 0, nowMs) + durMs,
              frenzySpeedMult: spd,
            };
          }
        }
        updatePayload.state = {
          ...data.state,
          cash: (Number(data.state.cash) || 0) + cashBonus,
          angels: (Number(data.state.angels) || 0) + bonusAngels,
          bonusAngels: (Number(data.state.bonusAngels) || 0) + bonusAngels,
          syndicatesCompleted,
          depots: nextDepots,
        };
      }
      await pSaveRef.update(updatePayload);
      res.status(200).json({
        ok: true,
        claimed: true,
        reward: pending,
        syndicatesCompleted,
        multiplier: getSyndicateMultiplier(syndicatesCompleted),
      });
    } catch (err) {
      console.error('claimCoachCapitalistSyndicateReward error:', err);
      res.status(500).json({ error: err.message || 'Failed to claim reward.' });
    }
  }),
);

// POST { force? } -> Admin advances the syndicate contract to the next daily tender.
exports.adminAdvanceCoachCapitalistSyndicate = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session || !isSyndicateDirector(session.profile)) {
      res.status(403).json({ error: 'Only Dale Watkins can trigger or advance syndicate tenders.' });
      return;
    }
    try {
      const nextContract = await advanceSyndicateContract(db, true);
      res.status(200).json({ ok: true, contract: nextContract });
    } catch (err) {
      console.error('adminAdvanceCoachCapitalistSyndicate error:', err);
      res.status(500).json({ error: err.message || 'Failed to advance contract.' });
    }
  }),
);

// POST { seasonId, dailyPlayCapMs?, awayEarningsEnabled?, archiveScores? } → admin season wipe.
exports.adminStartCoachCapitalistSeason = onRequest(
  { region: 'europe-west2', timeoutSeconds: 540, memory: '1GiB' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    try {
      const seasonId = String(req.body?.seasonId || '').trim();
      const result = await startCoachCapitalistSeason(db, {
        seasonId,
        dailyPlayCapMs: req.body?.dailyPlayCapMs,
        awayEarningsEnabled: req.body?.awayEarningsEnabled !== false,
        archiveScores: req.body?.archiveScores !== false,
        previousSeasonLabel: req.body?.previousSeasonLabel,
        FieldValue: admin.firestore.FieldValue,
        adminUid: session.profile.uid,
        adminName: session.profile.fullName || session.profile.email || '',
      });
      res.status(200).json(result);
    } catch (error) {
      console.error('adminStartCoachCapitalistSeason failed', error);
      const status = error.status || 500;
      res.status(status).json({ error: error.message || 'Failed to start season.' });
    }
  }),
);

// POST { uid, lifetimeEarnings, reason? } → admin: set Cap weighted lifetime + hard cap
// so a stale client cannot re-upload a pre-nerf overnight score.
exports.adminSetCoachCapitalistLifetime = onRequest(
  { region: 'europe-west2', timeoutSeconds: 60 },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }
    const uid = String(req.body?.uid || '').trim();
    const targetLife = Number(req.body?.lifetimeEarnings);
    const reason = String(req.body?.reason || '').trim().slice(0, 280);
    const clearCap = req.body?.clearCap === true;
    if (!uid) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }
    if (!clearCap && (!Number.isFinite(targetLife) || targetLife < 0)) {
      res.status(400).json({ error: 'lifetimeEarnings must be a non-negative number.' });
      return;
    }
    try {
      const saveRef = db.collection(COACH_CAPITALIST_SAVES).doc(uid);
      const scoreRef = db.collection(COACH_CAPITALIST_SCORES).doc(uid);
      const [saveSnap, scoreSnap] = await Promise.all([saveRef.get(), scoreRef.get()]);
      if (!saveSnap.exists && !scoreSnap.exists) {
        res.status(404).json({ error: 'No Coach Capitalist save/score for that user.' });
        return;
      }
      const prevData = saveSnap.exists ? (saveSnap.data() || {}) : {};
      const prevState = sanitizeCoachCapitalistSave(prevData.state) || sanitizeCoachCapitalistSave({
        activeDepot: 'local',
        buyMode: 1,
        cash: 0,
        angels: 0,
        angelsSpent: 0,
        depots: {},
      });
      const previousLife = coachCapitalistTotalLifetime(prevState);
      if (clearCap) {
        await saveRef.set({
          lifetimeCap: admin.firestore.FieldValue.delete(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          adminLifetimeNote: reason || 'lifetime cap cleared',
          adminLifetimeBy: session.profile.fullName || session.profile.email || '',
          adminLifetimeAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
        res.status(200).json({
          uid,
          clearedCap: true,
          lifetimeEarnings: previousLife,
        });
        return;
      }
      const nextState = scaleCoachCapitalistLifetimeToTarget(prevState, targetLife);
      const nextLife = coachCapitalistTotalLifetime(nextState);
      const profileName = scoreSnap.exists
        ? (scoreSnap.data()?.fullName || '')
        : (prevData.updatedByName || '');
      await saveRef.set({
        uid,
        state: nextState,
        lifetimeEarnings: nextLife,
        lifetimeSort: coachCapitalistLifetimeSortKey(nextLife),
        lifetimeCap: targetLife,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedByName: session.profile.fullName || session.profile.email || '',
        adminLifetimeNote: reason || 'admin lifetime rebalance',
        adminLifetimeBy: session.profile.fullName || session.profile.email || '',
        adminLifetimeAt: admin.firestore.FieldValue.serverTimestamp(),
        adminLifetimePrevious: previousLife,
      }, { merge: true });
      const score = await upsertCoachCapitalistScore(
        uid,
        { fullName: profileName || uid, email: '' },
        nextLife,
        { forceExact: true },
      );
      res.status(200).json({
        uid,
        previousLifetimeEarnings: previousLife,
        lifetimeEarnings: score.lifetimeEarnings,
        lifetimeCap: targetLife,
        angels: nextState.angels,
        angelsSpent: nextState.angelsSpent,
        reason: reason || null,
      });
    } catch (error) {
      console.error('adminSetCoachCapitalistLifetime failed', error);
      res.status(500).json({ error: error.message || 'Failed to set lifetime.' });
    }
  }),
);

// GET / POST → Season 5 Traffic Office (Daily Dispatch Board + Sealed-Bid Golden Tenders).
exports.coachCapitalistTrafficOffice = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    const uid = session.profile.uid;
    const fullName = session.profile.fullName || session.profile.email || 'Operator';
    try {
      await getCoachCapitalistConfigWithAutoLaunch();
      if (req.method === 'GET') {
        const board = await getTrafficOfficeState(db, {
          uid,
          FieldValue: admin.firestore.FieldValue,
        });
        res.status(200).json({ ok: true, ...board });
        return;
      }
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed.' });
        return;
      }
      const action = String(req.body?.action || '').trim();
      if (action === 'assignRoute') {
        const board = await assignDispatchRoute(db, {
          uid,
          fullName,
          routeId: req.body?.routeId,
          FieldValue: admin.firestore.FieldValue,
        });
        res.status(200).json({ ok: true, ...board });
        return;
      }
      if (action === 'placeBid') {
        const board = await placeGoldenTenderBid(db, {
          uid,
          fullName,
          amount: req.body?.amount,
          FieldValue: admin.firestore.FieldValue,
        });
        res.status(200).json({ ok: true, ...board });
        return;
      }
      if (action === 'claimTenderReward') {
        const claimRes = await claimGoldenTenderReward(db, {
          uid,
          FieldValue: admin.firestore.FieldValue,
        });
        res.status(200).json(claimRes);
        return;
      }
      if (action === 'adminForceResolve') {
        if (!canManagePortalAccess(session.profile) && !isSyndicateDirector(session.profile)) {
          res.status(403).json({ error: 'Admin access required.' });
          return;
        }
        await maybeResolveGoldenTender(db, {
          forceResolve: true,
          FieldValue: admin.firestore.FieldValue,
        });
        const board = await getTrafficOfficeState(db, {
          uid,
          FieldValue: admin.firestore.FieldValue,
        });
        res.status(200).json({ ok: true, ...board });
        return;
      }
      res.status(400).json({ error: 'Unknown Traffic Office action.' });
    } catch (error) {
      console.error('coachCapitalistTrafficOffice failed', error);
      res.status(error.status || 400).json({ error: error.message || 'Traffic Office request failed.' });
    }
  }),
);

// GET / POST → Season 5 Workshop Forge + Tea Room Card Swap Board.
exports.coachCapitalistCardExchange = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (rejectIfCoachCapBlocked(session, res)) return;
    const uid = session.profile.uid;
    const fullName = session.profile.fullName || session.profile.email || 'Operator';
    try {
      await getCoachCapitalistConfigWithAutoLaunch();
      if (req.method === 'GET') {
        const data = await listCardTrades(db, uid);
        res.status(200).json({ ok: true, ...data });
        return;
      }
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed.' });
        return;
      }
      const action = String(req.body?.action || '').trim();
      if (action === 'forgeShiny') {
        const forgeRes = await forgeShinyCard(db, {
          uid,
          mode: req.body?.mode,
          cardId: req.body?.cardId,
          sacrificeIds: req.body?.sacrificeIds,
          FieldValue: admin.firestore.FieldValue,
        });
        res.status(200).json(forgeRes);
        return;
      }
      if (action === 'createListing') {
        const createRes = await createCardTrade(db, {
          uid,
          fullName,
          offerCardId: req.body?.offerCardId,
          wantCardId: req.body?.wantCardId,
          FieldValue: admin.firestore.FieldValue,
        });
        const listRes = await listCardTrades(db, uid);
        res.status(200).json({ ...createRes, openTrades: listRes.openTrades, recentCompleted: listRes.recentCompleted });
        return;
      }
      if (action === 'cancelListing') {
        const cancelRes = await cancelCardTrade(db, {
          uid,
          tradeId: req.body?.tradeId,
          FieldValue: admin.firestore.FieldValue,
        });
        const listRes = await listCardTrades(db, uid);
        res.status(200).json({ ...cancelRes, openTrades: listRes.openTrades, recentCompleted: listRes.recentCompleted });
        return;
      }
      if (action === 'acceptListing') {
        const acceptRes = await acceptCardTrade(db, {
          uid,
          fullName,
          tradeId: req.body?.tradeId,
          FieldValue: admin.firestore.FieldValue,
        });
        const listRes = await listCardTrades(db, uid);
        res.status(200).json({ ...acceptRes, openTrades: listRes.openTrades, recentCompleted: listRes.recentCompleted });
        return;
      }
      res.status(400).json({ error: 'Unknown Card Exchange action.' });
    } catch (error) {
      console.error('coachCapitalistCardExchange failed', error);
      res.status(error.status || 400).json({ error: error.message || 'Card Exchange request failed.' });
    }
  }),
);

// Daily at 10:00 Europe/London: triggers any pending scheduled Coach Capitalist season launch (e.g. Season 5).
exports.scheduledCoachCapitalistSeasonLaunch = onSchedule(
  {
    schedule: '0 10 * * *',
    timeZone: 'Europe/London',
    region: 'europe-west2',
    timeoutSeconds: 540,
    memory: '1GiB',
  },
  async () => {
    const res = await maybeRunScheduledSeasonLaunch(db, {
      FieldValue: admin.firestore.FieldValue,
      source: 'scheduler',
    });
    console.log('scheduledCoachCapitalistSeasonLaunch', JSON.stringify(res));
  },
);

// POST { uid, amount, message? } → admin: manually grant portal coins with a note.
exports.adminGrantCoins = onRequest(
  {
    region: 'europe-west2',
    timeoutSeconds: 60,
  },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }

    const uid = String(req.body?.uid || '').trim();
    const message = String(req.body?.message || '').trim().slice(0, 280);
    const amount = Math.floor(Number(req.body?.amount));

    if (!uid) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 1 || amount > 50000) {
      res.status(400).json({ error: 'amount must be an integer between 1 and 50000.' });
      return;
    }
    if (!message) {
      res.status(400).json({ error: 'message is required.' });
      return;
    }

    try {
      const profile = await getUserProfile(uid);
      if (!profile || profile.isActive === false) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const stamp = Date.now();
      const adminUid = session.profile.uid;
      const adminName = session.profile.fullName || session.profile.email || 'Admin';
      const result = await awardCoins(db, {
        uid,
        amount,
        reason: 'admin_grant',
        idempotencyKey: `admin_grant:${uid}:${adminUid}:${stamp}`,
        FieldValue: admin.firestore.FieldValue,
        fullName: profile.fullName || profile.email || '',
        meta: {
          source: 'fun_admin',
          refType: 'admin_grant',
          refId: `${adminUid}:${stamp}`,
          message,
          grantedByUid: adminUid,
          grantedByName: adminName,
        },
      });

      const wallet = await getWallet(db, uid);
      res.status(200).json({
        awarded: Boolean(result.awarded),
        amount: result.awarded ? result.amount : 0,
        balance: result.balance,
        lifetimeEarned: wallet.lifetimeEarned,
        uid,
        fullName: profile.fullName || 'Employee',
        message,
        coinsAwarded: result.awarded
          ? [{ amount: result.amount, reason: result.reason, message }]
          : [],
      });
    } catch (error) {
      console.error('adminGrantCoins failed', error);
      res.status(500).json({ error: error.message || 'Failed to grant coins.' });
    }
  }),
);

// GET → list employee coin wallets for Fun Admin.
exports.adminListCoinWallets = onRequest(
  {
    region: 'europe-west2',
    timeoutSeconds: 60,
    memory: '512MiB',
  },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }

    try {
      const wallets = await listCoinWallets(db, { limit: 1000 });
      res.status(200).json({ wallets, count: wallets.length });
    } catch (error) {
      console.error('adminListCoinWallets failed', error);
      res.status(500).json({ error: error.message || 'Failed to load coin wallets.' });
    }
  }),
);

// GET ?uid= → recent coin ledger for one employee.
exports.adminGetCoinWalletLedger = onRequest(
  {
    region: 'europe-west2',
    timeoutSeconds: 60,
  },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!canManagePortalAccess(session.profile)) {
      res.status(403).json({ error: 'Admin access is required.' });
      return;
    }

    const uid = String(req.query?.uid || '').trim();
    if (!uid) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }

    try {
      const [wallet, recent] = await Promise.all([
        getWallet(db, uid),
        listRecentLedger(db, uid, 40),
      ]);
      let fullName = '';
      try {
        const userSnap = await db.collection('users').doc(uid).get();
        if (userSnap.exists) {
          fullName = String(userSnap.data()?.fullName || '').trim();
        }
      } catch {
        // ignore name lookup failures
      }
      const walletSnap = await db.collection('coin_wallets').doc(uid).get();
      if (walletSnap.exists && walletSnap.data()?.fullName) {
        fullName = String(walletSnap.data().fullName || fullName).trim();
      }

      res.status(200).json({
        uid,
        fullName: fullName || 'Employee',
        balance: wallet.balance,
        lifetimeEarned: wallet.lifetimeEarned,
        recent,
      });
    } catch (error) {
      console.error('adminGetCoinWalletLedger failed', error);
      res.status(500).json({ error: error.message || 'Failed to load wallet ledger.' });
    }
  }),
);

function serializePoll(doc, extras = {}) {
  const data = doc.data() || {};
  return {
    id: doc.id,
    title: data.title || '',
    description: data.description || '',
    type: data.type || 'ab',
    optionA: data.optionA || 'Option A',
    optionB: data.optionB || 'Option B',
    resultsPublic: Boolean(data.resultsPublic),
    status: data.status || 'open',
    createdByUid: data.createdByUid || '',
    createdByName: data.createdByName || '',
    createdAt: data.createdAt?.toDate?.()?.toISOString?.() || null,
    closedAt: data.closedAt?.toDate?.()?.toISOString?.() || null,
    ...extras,
  };
}

async function loadPollVotes(pollId) {
  const snap = await db.collection('poll_votes').where('pollId', '==', pollId).limit(1000).get();
  return snap.docs.map((doc) => {
    const data = doc.data() || {};
    return {
      uid: data.uid || '',
      fullName: data.fullName || '',
      email: data.email || '',
      optionKey: data.optionKey || '',
      optionLabel: data.optionLabel || '',
    };
  });
}

async function loadCurrentWorldCup(todayKey, { uid = '', canManage = false, isOwner = false } = {}) {
  let docs = [];
  try {
    const snap = await db.collection(WORLD_CUP_COLLECTION).orderBy('createdAt', 'desc').limit(15).get();
    docs = snap.docs;
  } catch (err) {
    console.warn('loadCurrentWorldCup orderBy fallback', err?.message || err);
    const snap = await db.collection(WORLD_CUP_COLLECTION).limit(20).get();
    docs = snap.docs;
  }

  if (!docs.length) {
    return { worldCup: null, worldCupHistory: [] };
  }

  const sortedDocs = [...docs].sort((a, b) => {
    const aIso = a.data()?.createdAt?.toDate?.()?.toISOString?.() || '';
    const bIso = b.data()?.createdAt?.toDate?.()?.toISOString?.() || '';
    return bIso.localeCompare(aIso);
  });

  const activeDoc = sortedDocs.find((d) => (d.data()?.status || 'active') === 'active')
    || sortedDocs.find((d) => d.data()?.status === 'completed')
    || null;

  let worldCup = null;
  if (activeDoc) {
    const synced = await syncWorldCupProgress(db, activeDoc, todayKey, {
      FieldValue: admin.firestore.FieldValue,
    });
    worldCup = await serializeWorldCup(db, synced, { uid, todayKey, canManage, isOwner });
  }

  const worldCupHistory = sortedDocs
    .filter((d) => d.id !== activeDoc?.id && d.data()?.status === 'completed')
    .slice(0, 10)
    .map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        title: data.title || 'World Cup',
        description: data.description || '',
        status: data.status || 'completed',
        champion: data.champion || null,
        startDayKey: data.startDayKey || null,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() || null,
      };
    });

  return { worldCup, worldCupHistory };
}

function decodeWorldCupImagePayload(base64Input, fallbackMimeType = 'image/jpeg') {
  const raw = String(base64Input || '').trim();
  if (!raw) throw new Error('Image data is required.');
  let mimeType = String(fallbackMimeType || 'image/jpeg').trim().toLowerCase();
  let b64 = raw;
  const dataUrlMatch = raw.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    b64 = dataUrlMatch[2];
  }
  const buffer = Buffer.from(b64, 'base64');
  if (!buffer.length) throw new Error('Invalid image data.');
  if (buffer.length > 4 * 1024 * 1024) {
    throw new Error('Each image must be under 4 MB.');
  }
  const extMap = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
  };
  const ext = extMap[mimeType] || 'jpg';
  return {
    buffer,
    mimeType: extMap[mimeType] ? mimeType : 'image/jpeg',
    ext,
    dataUrl: `data:${extMap[mimeType] ? mimeType : 'image/jpeg'};base64,${buffer.toString('base64')}`,
  };
}

// GET → open polls + active World Cup tournament for employees (+ create permission for managers/admins).
exports.getPolls = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const todayKey = getLondonDayKey();
      const canManage = canManagePolls(
        session.profile,
        canManagePortalAccess,
        canViewAllEmployeeProfiles,
        getEffectivePortalRole,
      );

      const isOwner = isWorldCupOwner(session.profile);
      const { worldCup, worldCupHistory } = await loadCurrentWorldCup(todayKey, {
        uid: session.profile.uid,
        canManage,
        isOwner,
      });

      // Everyone gets open + recent closed polls so legacy polls still work if needed.
      let docs = [];
      try {
        const allSnap = await db.collection('polls').orderBy('createdAt', 'desc').limit(40).get();
        docs = allSnap.docs;
      } catch (queryError) {
        console.warn('getPolls orderBy fallback', queryError?.message || queryError);
        const openSnap = await db.collection('polls').where('status', '==', 'open').limit(25).get();
        const closedSnap = await db.collection('polls').where('status', '==', 'closed').limit(25).get();
        docs = [...openSnap.docs, ...closedSnap.docs];
      }

      const polls = [];
      for (const doc of docs) {
        const data = doc.data() || {};
        const voteId = `${doc.id}_${session.profile.uid}`;
        const myVoteSnap = await db.collection('poll_votes').doc(voteId).get();
        const myVote = myVoteSnap.exists
          ? {
              optionKey: myVoteSnap.data().optionKey || '',
              optionLabel: myVoteSnap.data().optionLabel || '',
            }
          : null;

        const isClosed = (data.status || 'open') !== 'open';
        const showResults = isClosed
          || canManage
          || Boolean(data.resultsPublic)
          || Boolean(myVote);
        let results = null;
        if (showResults) {
          const votes = await loadPollVotes(doc.id);
          results = aggregatePollResults(data, votes);
        }

        polls.push(serializePoll(doc, {
          myVote,
          results,
          canManage,
        }));
      }

      polls.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

      res.status(200).json({
        worldCup,
        worldCupHistory,
        polls: worldCup?.activePoll ? [worldCup.activePoll, ...polls] : polls,
        canManage,
        todayKey,
      });
    } catch (error) {
      console.error('getPolls failed', error);
      res.status(500).json({ error: 'Failed to load polls.' });
    }
  }),
);

// POST → create/manage World Cup tournament or legacy poll (managers / admins).
exports.createPoll = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canManagePolls(
      session.profile,
      canManagePortalAccess,
      canViewAllEmployeeProfiles,
      getEffectivePortalRole,
    )) {
      res.status(403).json({ error: 'Only managers and admins can manage World Cup polls.' });
      return;
    }

    const action = String(req.body?.action || '').trim();
    const mode = String(req.body?.mode || '').trim();
    const todayKey = getLondonDayKey();

    // 1. Upload contender image to Firebase Storage (with dataUrl fallback)
    if (action === 'upload_world_cup_image') {
      try {
        const decoded = decodeWorldCupImagePayload(
          req.body?.imageBase64 || req.body?.contentBase64,
          req.body?.mimeType || 'image/jpeg',
        );
        let imageUrl = decoded.dataUrl;
        try {
          const bucket = admin.storage().bucket();
          const token = crypto.randomUUID();
          const objectPath = `world_cup/${todayKey}/${session.profile.uid}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${decoded.ext}`;
          const file = bucket.file(objectPath);
          await file.save(decoded.buffer, {
            resumable: false,
            metadata: {
              contentType: decoded.mimeType,
              metadata: {
                firebaseStorageDownloadTokens: token,
                uploadedByUid: session.profile.uid,
                dayKey: todayKey,
              },
            },
          });
          imageUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(objectPath)}?alt=media&token=${token}`;
        } catch (storageErr) {
          console.warn('upload_world_cup_image storage fallback to dataUrl', storageErr?.message || storageErr);
        }
        res.status(200).json({ imageUrl });
        return;
      } catch (err) {
        res.status(400).json({ error: err.message || 'Failed to upload image.' });
        return;
      }
    }

    // 2. Update a single contender item's name / image in an existing World Cup
    if (action === 'update_world_cup_item') {
      const worldCupId = String(req.body?.worldCupId || '').trim();
      const seed = Number(req.body?.seed);
      if (!worldCupId || !Number.isInteger(seed) || seed < 1 || seed > 32) {
        res.status(400).json({ error: 'Valid worldCupId and seed (1–32) are required.' });
        return;
      }
      try {
        const wcRef = db.collection(WORLD_CUP_COLLECTION).doc(worldCupId);
        const wcSnap = await wcRef.get();
        if (!wcSnap.exists) {
          res.status(404).json({ error: 'World Cup tournament not found.' });
          return;
        }
        const wcData = wcSnap.data() || {};
        const items = Array.isArray(wcData.items) ? wcData.items.map((it) => ({ ...it })) : [];
        const targetIdx = items.findIndex((it) => Number(it.seed) === seed);
        if (targetIdx === -1) {
          res.status(404).json({ error: 'Contender slot not found.' });
          return;
        }
        const updatedItem = sanitizeContenderItem(
          {
            name: req.body?.name !== undefined ? req.body.name : items[targetIdx].name,
            imageUrl: req.body?.imageUrl !== undefined ? req.body.imageUrl : items[targetIdx].imageUrl,
          },
          seed - 1,
        );
        items[targetIdx] = updatedItem;

        const matches = (Array.isArray(wcData.matches) ? wcData.matches : []).map((m) => {
          const next = { ...m };
          if (next.slotA?.itemId === updatedItem.id || Number(next.slotA?.seed) === seed) {
            next.slotA = { ...updatedItem };
          }
          if (next.slotB?.itemId === updatedItem.id || Number(next.slotB?.seed) === seed) {
            next.slotB = { ...updatedItem };
          }
          if (next.winner?.itemId === updatedItem.id || Number(next.winner?.seed) === seed) {
            next.winner = { ...updatedItem };
          }
          return next;
        });

        let champion = wcData.champion || null;
        if (champion && (champion.itemId === updatedItem.id || Number(champion.seed) === seed)) {
          champion = { ...updatedItem };
        }

        await wcRef.update({
          items,
          matches,
          champion,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        const freshSnap = await wcRef.get();
        const serialized = await serializeWorldCup(
          db,
          { id: freshSnap.id, ...freshSnap.data() },
          { uid: session.profile.uid, todayKey, canManage: true, isOwner: isWorldCupOwner(session.profile) },
        );
        res.status(200).json({ worldCup: serialized });
        return;
      } catch (err) {
        console.error('update_world_cup_item failed', err);
        res.status(500).json({ error: err.message || 'Failed to update contender.' });
        return;
      }
    }

    // 3. Create a new 32-contender World Cup tournament
    if (mode === 'world_cup' || action === 'create_world_cup') {
      const title = String(req.body?.title || '').trim();
      const description = String(req.body?.description || '').trim().slice(0, 500);
      const categoryLabel = String(req.body?.categoryLabel || '').trim().slice(0, 60);
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

      if (title.length < 3 || title.length > 120) {
        res.status(400).json({ error: 'World Cup title must be 3–120 characters.' });
        return;
      }
      if (rawItems.length !== 32) {
        res.status(400).json({ error: 'Please provide all 32 contenders for the World Cup.' });
        return;
      }
      const missingNameIdx = rawItems.findIndex((it) => !String(it?.name || '').trim());
      if (missingNameIdx !== -1) {
        res.status(400).json({ error: `Contender #${missingNameIdx + 1} needs a name.` });
        return;
      }

      try {
        // Archive any existing active World Cup tournaments so the new one takes center stage
        const activeSnap = await db.collection(WORLD_CUP_COLLECTION).where('status', '==', 'active').get();
        const now = admin.firestore.FieldValue.serverTimestamp();
        if (!activeSnap.empty) {
          const batch = db.batch();
          activeSnap.docs.forEach((doc) => {
            batch.update(doc.ref, { status: 'archived', updatedAt: now });
          });
          await batch.commit();
        }

        const { items, matches } = buildInitialMatches(rawItems, todayKey);
        const ref = await db.collection(WORLD_CUP_COLLECTION).add({
          title,
          description,
          categoryLabel,
          status: 'active',
          startDayKey: todayKey,
          currentMatchNumber: 1,
          champion: null,
          lastResolvedMatch: null,
          items,
          matches,
          createdByUid: session.profile.uid,
          createdByName: session.profile.fullName || session.profile.email || 'Manager',
          createdAt: now,
          updatedAt: now,
        });

        const snap = await ref.get();
        const worldCup = await serializeWorldCup(
          db,
          { id: snap.id, ...snap.data() },
          { uid: session.profile.uid, todayKey, canManage: true, isOwner: isWorldCupOwner(session.profile) },
        );
        res.status(201).json({ worldCup });
        return;
      } catch (error) {
        console.error('createPoll world_cup failed', error);
        res.status(500).json({ error: error.message || 'Failed to create World Cup tournament.' });
        return;
      }
    }

    // Legacy poll creation fallback
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim().slice(0, 500);
    const type = String(req.body?.type || '').trim();
    const resultsPublic = Boolean(req.body?.resultsPublic);
    const optionA = displayAnswer(req.body?.optionA || 'Option A') || 'Option A';
    const optionB = displayAnswer(req.body?.optionB || 'Option B') || 'Option B';

    if (title.length < 3 || title.length > 120) {
      res.status(400).json({ error: 'Title must be 3–120 characters.' });
      return;
    }
    if (!['ab', 'text'].includes(type)) {
      res.status(400).json({ error: 'type must be ab or text.' });
      return;
    }

    try {
      const now = admin.firestore.FieldValue.serverTimestamp();
      const ref = await db.collection('polls').add({
        title,
        description,
        type,
        optionA: type === 'ab' ? optionA : '',
        optionB: type === 'ab' ? optionB : '',
        resultsPublic,
        status: 'open',
        createdByUid: session.profile.uid,
        createdByName: session.profile.fullName || session.profile.email || 'Manager',
        createdAt: now,
        updatedAt: now,
        closedAt: null,
      });
      const snap = await ref.get();
      res.status(201).json({
        poll: serializePoll(snap, {
          myVote: null,
          results: aggregatePollResults(snap.data(), []),
          canManage: true,
        }),
      });
    } catch (error) {
      console.error('createPoll failed', error);
      res.status(500).json({ error: 'Failed to create poll.' });
    }
  }),
);

// POST { worldCupId?, matchNumber?, pollId?, optionKey?, optionLabel? } → cast / change vote (or win Sudden Death tie-breaker).
exports.submitPollVote = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const rawPollId = String(req.body?.pollId || '').trim();
    let worldCupId = String(req.body?.worldCupId || '').trim();
    let requestedMatchNumber = Number(req.body?.matchNumber) || null;

    // Parse wc_<tournamentId>_m<matchNumber>[_tb] if submitted via generic pollId (e.g. from ProfileWidgets)
    if (!worldCupId && rawPollId.startsWith('wc_')) {
      const wcMatch = rawPollId.match(/^wc_(.+)_m(\d+)(?:_tb)?$/);
      if (wcMatch) {
        worldCupId = wcMatch[1];
        requestedMatchNumber = Number(wcMatch[2]);
      }
    }

    // World Cup voting path
    if (worldCupId) {
      const optionKey = String(req.body?.optionKey || '').trim().toLowerCase();
      if (optionKey !== 'a' && optionKey !== 'b') {
        res.status(400).json({ error: 'Please vote for contender A or B.' });
        return;
      }

      try {
        const todayKey = getLondonDayKey();
        const canManage = canManagePolls(
          session.profile,
          canManagePortalAccess,
          canViewAllEmployeeProfiles,
          getEffectivePortalRole,
        );

        const wcRef = db.collection(WORLD_CUP_COLLECTION).doc(worldCupId);
        const wcSnap = await wcRef.get();
        if (!wcSnap.exists) {
          res.status(404).json({ error: 'World Cup tournament not found.' });
          return;
        }

        // First sync daily progress if needed
        const syncedData = await syncWorldCupProgress(db, wcSnap, todayKey, {
          FieldValue: admin.firestore.FieldValue,
        });

        const matches = Array.isArray(syncedData.matches) ? syncedData.matches : [];
        const activeMatch = requestedMatchNumber
          ? matches.find((m) => Number(m.matchNumber) === Number(requestedMatchNumber))
          : matches.find((m) => m.status === 'open' || m.status === 'tiebreaker');

        if (!activeMatch || (activeMatch.status !== 'open' && activeMatch.status !== 'tiebreaker')) {
          res.status(400).json({ error: 'This matchup has already concluded.' });
          return;
        }

        const londonNow = getLondonTimeParts();
        if (londonNow.isWeekend && activeMatch.status !== 'tiebreaker') {
          res.status(400).json({ error: 'World Cup matchups run Monday to Friday. Voting reopens on Monday!' });
          return;
        }

        const matchNumber = Number(activeMatch.matchNumber);
        const voterName = session.profile.fullName || session.profile.email || 'Colleague';
        const optionLabel = optionKey === 'a'
          ? (activeMatch.slotA?.name || 'Option A')
          : (activeMatch.slotB?.name || 'Option B');

        let tiebreakerResolved = false;

        if (activeMatch.status === 'tiebreaker') {
          // SUDDEN DEATH TIE-BREAKER: Everyone gets another vote, and the FIRST additional vote wins immediately!
          const tbPollId = getWorldCupMatchPollId(worldCupId, matchNumber, true);
          const tbVoteRef = db.collection('poll_votes').doc(`${tbPollId}_${session.profile.uid}`);
          const nowIso = new Date().toISOString();

          // Load existing regular votes outside transaction so we have exact voter lists
          const { regularVotes } = await loadWorldCupMatchVotes(db, worldCupId, matchNumber);

          await db.runTransaction(async (tx) => {
            const freshWcSnap = await tx.get(wcRef);
            if (!freshWcSnap.exists) {
              throw new Error('World Cup tournament not found.');
            }
            const freshData = freshWcSnap.data() || {};
            const freshMatches = Array.isArray(freshData.matches)
              ? freshData.matches.map((m) => ({ ...m }))
              : [];
            const matchIdx = freshMatches.findIndex((m) => Number(m.matchNumber) === matchNumber);
            if (matchIdx === -1) {
              throw new Error('Match not found.');
            }
            const currentMatch = freshMatches[matchIdx];
            if (currentMatch.status !== 'tiebreaker') {
              const winnerName = currentMatch.winner?.name || 'the winner';
              const byWho = currentMatch.tiebreakerVotedBy?.fullName || 'Another colleague';
              const conflictErr = new Error(
                `Just missed it! ${byWho} already cast the sudden-death winning vote for ${winnerName}!`,
              );
              conflictErr.status = 409;
              throw conflictErr;
            }

            const combinedVotes = [
              ...regularVotes,
              {
                uid: session.profile.uid,
                fullName: voterName,
                email: session.profile.email || '',
                optionKey,
                optionLabel,
                isTiebreaker: true,
              },
            ];
            const agg = aggregatePollResults(
              {
                type: 'ab',
                optionA: currentMatch.slotA?.name || 'Option A',
                optionB: currentMatch.slotB?.name || 'Option B',
              },
              combinedVotes,
            );
            const optA = agg.options.find((o) => o.key === 'a') || { votes: 0, voters: [] };
            const optB = agg.options.find((o) => o.key === 'b') || { votes: 0, voters: [] };

            const tiebreakerVotedBy = {
              uid: session.profile.uid,
              fullName: voterName,
              optionKey,
              optionLabel,
              votedAt: nowIso,
            };

            const applied = applyMatchWinnerToBracket(freshMatches, matchIdx, optionKey, {
              nowIso,
              votesA: optA.votes,
              votesB: optB.votes,
              votersA: optA.voters || [],
              votersB: optB.voters || [],
              tiebreakerWinnerKey: optionKey,
              tiebreakerVotedBy,
            });

            const updatedMatches = applied.matches;
            let nextStatus = 'active';
            let champion = freshData.champion || null;
            let nextCurrentMatchNumber = matchNumber;

            if (matchNumber === 31) {
              nextStatus = 'completed';
              champion = applied.winnerItem;
            } else {
              const nextSequentialIdx = updatedMatches.findIndex(
                (m) => Number(m.matchNumber) === matchNumber + 1,
              );
              if (nextSequentialIdx !== -1) {
                const nextConfirmDayKey = getNextConfirmationDayKey(getLondonTimeParts()) || todayKey;
                updatedMatches[nextSequentialIdx] = {
                  ...updatedMatches[nextSequentialIdx],
                  status: 'open',
                  dayKey: nextConfirmDayKey,
                };
                nextCurrentMatchNumber = updatedMatches[nextSequentialIdx].matchNumber;
              }
            }

            const lastResolvedMatch = {
              matchNumber,
              roundName: currentMatch.roundName,
              slotA: currentMatch.slotA,
              slotB: currentMatch.slotB,
              votesA: optA.votes,
              votesB: optB.votes,
              winnerKey: optionKey,
              winner: applied.winnerItem,
              tiebreaker: true,
              tiebreakerTiedScore: currentMatch.tiebreakerTiedScore ?? optA.votes - (optionKey === 'a' ? 1 : 0),
              tiebreakerVotedBy,
              completedAt: nowIso,
            };

            tx.set(tbVoteRef, {
              pollId: tbPollId,
              worldCupId,
              matchNumber,
              isTiebreaker: true,
              uid: session.profile.uid,
              fullName: voterName,
              email: session.profile.email || '',
              optionKey,
              optionLabel,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            tx.update(wcRef, {
              matches: updatedMatches,
              status: nextStatus,
              champion,
              currentMatchNumber: nextCurrentMatchNumber,
              lastResolvedMatch,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
          });

          tiebreakerResolved = true;
        } else {
          // Regular daily match vote
          const regPollId = getWorldCupMatchPollId(worldCupId, matchNumber, false);
          const voteId = `${regPollId}_${session.profile.uid}`;
          const now = admin.firestore.FieldValue.serverTimestamp();

          await db.collection('poll_votes').doc(voteId).set({
            pollId: regPollId,
            worldCupId,
            matchNumber,
            isTiebreaker: false,
            uid: session.profile.uid,
            fullName: voterName,
            email: session.profile.email || '',
            optionKey,
            optionLabel,
            updatedAt: now,
            createdAt: now,
          }, { merge: true });

          // Update cached tally on match object
          const { regularVotes } = await loadWorldCupMatchVotes(db, worldCupId, matchNumber);
          const agg = aggregatePollResults(
            {
              type: 'ab',
              optionA: activeMatch.slotA?.name || 'Option A',
              optionB: activeMatch.slotB?.name || 'Option B',
            },
            regularVotes,
          );
          const optA = agg.options.find((o) => o.key === 'a') || { votes: 0, voters: [] };
          const optB = agg.options.find((o) => o.key === 'b') || { votes: 0, voters: [] };

          const freshSnap = await wcRef.get();
          const freshData = freshSnap.data() || {};
          const updatedMatches = (Array.isArray(freshData.matches) ? freshData.matches : []).map((m) => {
            if (Number(m.matchNumber) !== matchNumber) return m;
            return {
              ...m,
              votesA: optA.votes,
              votesB: optB.votes,
              votersA: optA.voters || [],
              votersB: optB.voters || [],
            };
          });
          await wcRef.update({
            matches: updatedMatches,
            updatedAt: now,
          });
        }

        let coinsAwarded = [];
        try {
          const result = await awardCoins(db, {
            uid: session.profile.uid,
            amount: COIN_AMOUNTS.poll_vote,
            reason: 'poll_vote',
            idempotencyKey: `poll_vote:${todayKey}:${session.profile.uid}`,
            FieldValue: admin.firestore.FieldValue,
            fullName: voterName,
            meta: { refType: 'world_cup', refId: `${worldCupId}_m${matchNumber}`, dayKey: todayKey },
          });
          const award = toCoinAward(result);
          if (award) coinsAwarded = [award];
        } catch (coinError) {
          console.warn('submitPollVote world_cup coin award failed', coinError?.message || coinError);
        }

        const updatedWcSnap = await wcRef.get();
        const worldCup = await serializeWorldCup(
          db,
          { id: updatedWcSnap.id, ...updatedWcSnap.data() },
          { uid: session.profile.uid, todayKey, canManage, isOwner: isWorldCupOwner(session.profile) },
        );

        res.status(200).json(withCoinAwards({
          worldCup,
          poll: worldCup?.activePoll || null,
          tiebreakerResolved,
          lastResolvedMatch: worldCup?.lastResolvedMatch || null,
        }, coinsAwarded));
        return;
      } catch (err) {
        console.error('submitPollVote world_cup failed', err);
        res.status(err.status || 500).json({ error: err.message || 'Failed to submit World Cup vote.' });
        return;
      }
    }

    const pollId = rawPollId;
    if (!pollId) {
      res.status(400).json({ error: 'pollId is required.' });
      return;
    }

    try {
      const pollRef = db.collection('polls').doc(pollId);
      const pollSnap = await pollRef.get();
      if (!pollSnap.exists) {
        res.status(404).json({ error: 'Poll not found.' });
        return;
      }

      const poll = pollSnap.data() || {};
      if (poll.status !== 'open') {
        res.status(400).json({ error: 'This poll is closed.' });
        return;
      }

      let optionKey = '';
      let optionLabel = '';

      if (poll.type === 'ab') {
        optionKey = String(req.body?.optionKey || '').trim().toLowerCase();
        if (optionKey !== 'a' && optionKey !== 'b') {
          res.status(400).json({ error: 'optionKey must be a or b.' });
          return;
        }
        optionLabel = optionKey === 'a' ? (poll.optionA || 'A') : (poll.optionB || 'B');
      } else {
        const incomingLabel = displayAnswer(req.body?.optionLabel || req.body?.answer || '');
        const incomingKey = normalizeAnswerKey(req.body?.optionKey || incomingLabel);
        if (!incomingKey || incomingLabel.length < 1) {
          res.status(400).json({ error: 'Enter an answer or pick an existing one.' });
          return;
        }
        optionKey = incomingKey;
        optionLabel = incomingLabel || incomingKey;
      }

      const voteId = `${pollId}_${session.profile.uid}`;
      const now = admin.firestore.FieldValue.serverTimestamp();
      await db.collection('poll_votes').doc(voteId).set({
        pollId,
        uid: session.profile.uid,
        fullName: session.profile.fullName || session.profile.email || 'Colleague',
        email: session.profile.email || '',
        optionKey,
        optionLabel,
        updatedAt: now,
        createdAt: now,
      }, { merge: true });

      let coinsAwarded = [];
      try {
        const voteDayKey = getLondonDayKey();
        const result = await awardCoins(db, {
          uid: session.profile.uid,
          amount: COIN_AMOUNTS.poll_vote,
          reason: 'poll_vote',
          idempotencyKey: `poll_vote:${voteDayKey}:${session.profile.uid}`,
          FieldValue: admin.firestore.FieldValue,
          fullName: session.profile.fullName || session.profile.email || '',
          meta: { refType: 'poll', refId: pollId, dayKey: voteDayKey },
        });
        const award = toCoinAward(result);
        if (award) coinsAwarded = [award];
      } catch (coinError) {
        console.warn('submitPollVote coin award failed', coinError?.message || coinError);
      }

      const canManage = canManagePolls(
        session.profile,
        canManagePortalAccess,
        canViewAllEmployeeProfiles,
        getEffectivePortalRole,
      );
      const votes = await loadPollVotes(pollId);
      const results = aggregatePollResults(poll, votes);

      res.status(200).json(withCoinAwards({
        poll: serializePoll(pollSnap, {
          myVote: { optionKey, optionLabel },
          results,
          canManage,
        }),
      }, coinsAwarded));
    } catch (error) {
      console.error('submitPollVote failed', error);
      res.status(500).json({ error: 'Failed to submit vote.' });
    }
  }),
);

// POST { worldCupId?, action?, pollId? } → advance World Cup match / force tiebreaker / archive World Cup / close legacy poll.
exports.closePoll = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canManagePolls(
      session.profile,
      canManagePortalAccess,
      canViewAllEmployeeProfiles,
      getEffectivePortalRole,
    )) {
      res.status(403).json({ error: 'Only managers and admins can manage polls.' });
      return;
    }

    const worldCupId = String(req.body?.worldCupId || '').trim();
    const action = String(req.body?.action || 'advance_match').trim();

    if (worldCupId) {
      if (!isWorldCupOwner(session.profile)) {
        res.status(403).json({ error: 'Only Dale Watkins can manually progress or revert World Cup matches.' });
        return;
      }
      try {
        const todayKey = getLondonDayKey();
        const wcRef = db.collection(WORLD_CUP_COLLECTION).doc(worldCupId);
        const wcSnap = await wcRef.get();
        if (!wcSnap.exists) {
          res.status(404).json({ error: 'World Cup tournament not found.' });
          return;
        }

        if (action === 'archive_world_cup') {
          await wcRef.update({
            status: 'archived',
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
          res.status(200).json({ worldCup: null, archived: true });
          return;
        }

        if (action === 'revert_step' || action === 'revert_match') {
          const targetMatchNumber = req.body?.targetMatchNumber;
          const reverted = await revertWorldCupStep(db, wcSnap, targetMatchNumber, {
            todayKey,
            FieldValue: admin.firestore.FieldValue,
          });
          const worldCup = await serializeWorldCup(db, reverted, {
            uid: session.profile.uid,
            todayKey,
            canManage: true,
            isOwner: true,
          });
          res.status(200).json({ worldCup });
          return;
        }

        const synced = await syncWorldCupProgress(db, wcSnap, todayKey, {
          forceAdvance: action === 'advance_match',
          forceTiebreaker: action === 'force_tiebreaker',
          FieldValue: admin.firestore.FieldValue,
        });

        const worldCup = await serializeWorldCup(db, synced, {
          uid: session.profile.uid,
          todayKey,
          canManage: true,
          isOwner: true,
        });
        res.status(200).json({ worldCup });
        return;
      } catch (err) {
        console.error('closePoll world_cup action failed', err);
        res.status(500).json({ error: err.message || 'Failed to update World Cup.' });
        return;
      }
    }

    const pollId = String(req.body?.pollId || '').trim();
    if (!pollId) {
      res.status(400).json({ error: 'pollId is required.' });
      return;
    }

    try {
      const ref = db.collection('polls').doc(pollId);
      const snap = await ref.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'Poll not found.' });
        return;
      }

      await ref.update({
        status: 'closed',
        closedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      const updated = await ref.get();
      const votes = await loadPollVotes(pollId);
      res.status(200).json({
        poll: serializePoll(updated, {
          results: aggregatePollResults(updated.data(), votes),
          canManage: true,
        }),
      });
    } catch (error) {
      console.error('closePoll failed', error);
      res.status(500).json({ error: 'Failed to close poll.' });
    }
  }),
);

// GET → My Profile widgets (World Cup poll + trivia/wordle/nonogram leaderboards).
exports.getProfileWidgets = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const dayKey = getLondonDayKey();
      await loadFunRotationSettings(db);
      const canManage = canManagePolls(
        session.profile,
        canManagePortalAccess,
        canViewAllEmployeeProfiles,
        getEffectivePortalRole,
      );

      const [{ worldCup }, pollSnap, triviaLeaderboard, wordleLeaderboard, nonogramLeaderboard, sokobanLeaderboard, boggleLeaderboard, connectionsLeaderboard, letterboxLeaderboard] = await Promise.all([
        loadCurrentWorldCup(dayKey, { uid: session.profile.uid, canManage, isOwner: isWorldCupOwner(session.profile) }),
        db.collection('polls')
          .where('resultsPublic', '==', true)
          .where('status', '==', 'open')
          .limit(20)
          .get()
          .catch(async () => db.collection('polls').where('resultsPublic', '==', true).limit(20).get()),
        buildTriviaLeaderboard(dayKey),
        buildWordleLeaderboard(dayKey),
        Promise.resolve([]),
        buildSokobanLeaderboard(dayKey),
        Promise.resolve([]),
        buildConnectionsLeaderboard(dayKey),
        Promise.resolve([]),
      ]);

      const publicPolls = [];
      if (worldCup?.activePoll) {
        publicPolls.push(worldCup.activePoll);
      } else {
        for (const doc of pollSnap.docs) {
          const data = doc.data() || {};
          if (data.status && data.status !== 'open') continue;
          const votes = await loadPollVotes(doc.id);
          const voteId = `${doc.id}_${session.profile.uid}`;
          const myVoteSnap = await db.collection('poll_votes').doc(voteId).get();
          const myVote = myVoteSnap.exists
            ? {
                optionKey: myVoteSnap.data().optionKey || '',
                optionLabel: myVoteSnap.data().optionLabel || '',
              }
            : null;
          publicPolls.push(serializePoll(doc, {
            myVote,
            results: aggregatePollResults(data, votes),
          }));
        }
        publicPolls.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      }

      const triviaQuestion = await resolveTriviaQuestion(dayKey);
      const streaks = await loadFunStreaks(db, session.profile.uid, {
        todayKey: dayKey,
        fullName: session.profile.fullName || session.profile.email || '',
        email: session.profile.email || '',
        FieldValue: admin.firestore.FieldValue,
      });
      const achievements = serializeAchievements(streaks, dayKey);
      const medals = await loadUserMedals(db, session.profile.uid);

      let coinsAwarded = [];
      try {
        const loginResult = await maybeAwardDailyLogin(db, {
          uid: session.profile.uid,
          dayKey,
          FieldValue: admin.firestore.FieldValue,
          fullName: session.profile.fullName || session.profile.email || '',
        });
        const loginAward = toCoinAward({ ...loginResult, reason: loginResult.reason || 'daily_login' });
        if (loginAward) coinsAwarded.push(loginAward);
      } catch (coinError) {
        console.warn('getProfileWidgets daily login coins failed', coinError?.message || coinError);
      }

      // One-shot: reverse historic live fun_win awards (podium pays at midnight only).
      try {
        const clawMetaRef = db.collection('coin_meta').doc('fun_win_clawback_v1');
        const clawMeta = await clawMetaRef.get();
        if (!clawMeta.exists) {
          const clawResult = await clawbackFunWinAwards(db, {
            FieldValue: admin.firestore.FieldValue,
          });
          await clawMetaRef.set({
            doneAt: admin.firestore.FieldValue.serverTimestamp(),
            triggeredByUid: session.profile.uid,
            ...clawResult,
          });
          console.log('fun_win clawback completed', clawResult);
        }
      } catch (clawError) {
        console.warn('getProfileWidgets fun_win clawback failed', clawError?.message || clawError);
      }

      const [wallet, recentCoins, completedEarnIds] = await Promise.all([
        getWallet(db, session.profile.uid),
        listRecentLedger(db, session.profile.uid, 8),
        getCompletedEarnIds(db, {
          uid: session.profile.uid,
          dayKey,
          employeeProfile: session.profile.employeeProfile || {},
        }),
      ]);

      res.status(200).json(withCoinAwards({
        dayKey,
        rotation: getFunRotationForDay(dayKey),
        worldCup: worldCup || null,
        trivia: {
          prompt: triviaQuestion.prompt,
          leaderboard: triviaLeaderboard.slice(0, 8),
          totalCorrect: triviaLeaderboard.filter((r) => r.correct).length,
          totalFailed: triviaLeaderboard.filter((r) => !r.correct).length,
        },
        wordle: {
          leaderboard: wordleLeaderboard.slice(0, 8),
          totalSolved: countLeaderboardRows(wordleLeaderboard, 'won'),
          totalFailed: countLeaderboardRows(wordleLeaderboard, 'lost'),
        },
        polls: publicPolls.slice(0, 1),
        nonogram: {
          leaderboard: nonogramLeaderboard.slice(0, 8),
          totalSolved: countLeaderboardRows(nonogramLeaderboard, 'won'),
          totalFailed: countLeaderboardRows(nonogramLeaderboard, 'lost'),
        },
        sokoban: {
          leaderboard: sokobanLeaderboard.slice(0, 8),
          totalSolved: sokobanLeaderboard.length,
        },
        boggle: {
          leaderboard: boggleLeaderboard.slice(0, 8),
          totalPlayed: boggleLeaderboard.length,
        },
        connections: {
          leaderboard: connectionsLeaderboard.slice(0, 8),
          totalSolved: countLeaderboardRows(connectionsLeaderboard, 'won'),
          totalFailed: countLeaderboardRows(connectionsLeaderboard, 'lost'),
        },
        letterbox: {
          leaderboard: letterboxLeaderboard.slice(0, 8),
          totalSolved: letterboxLeaderboard.length,
        },
        achievements,
        medals,
        coins: {
          balance: wallet.balance,
          lifetimeEarned: wallet.lifetimeEarned,
          recent: recentCoins,
          completed: completedEarnIds,
        },
        kudos: {
          received: await loadKudosForRecipient(db, session.profile.uid, dayKey),
        },
      }, coinsAwarded));
    } catch (error) {
      console.error('getProfileWidgets failed', error);
      res.status(500).json({ error: 'Failed to load profile widgets.' });
    }
  }),
);

/**
 * POST /api/awardPortalCoins
 * Cross-portal coin awards (Assessments, Training, etc.).
 *
 * Headers: x-provision-secret (any configured provision secret)
 * Body: { uid, amount, reason, idempotencyKey, source? }
 * - amount: integer 1–500
 * - reason: short string (e.g. training_assessment)
 * - idempotencyKey: unique per award (e.g. assessment:{id}:{uid})
 */
exports.awardPortalCoins = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    if (!isAuthorizedPortalProvisionRequest(req)) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const uid = String(req.body?.uid || '').trim();
    const reason = String(req.body?.reason || '').trim().slice(0, 80);
    const idempotencyKey = sanitizeIdempotencyKey(req.body?.idempotencyKey);
    const source = String(req.body?.source || '').trim().slice(0, 80);
    const amount = Math.floor(Number(req.body?.amount));

    if (!uid) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }
    if (!reason) {
      res.status(400).json({ error: 'reason is required.' });
      return;
    }
    if (!idempotencyKey) {
      res.status(400).json({ error: 'idempotencyKey is required.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < MIN_EXTERNAL_AMOUNT || amount > MAX_EXTERNAL_AMOUNT) {
      res.status(400).json({
        error: `amount must be an integer between ${MIN_EXTERNAL_AMOUNT} and ${MAX_EXTERNAL_AMOUNT}.`,
      });
      return;
    }

    try {
      const profile = await getUserProfile(uid);
      if (!profile || profile.isActive === false) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const result = await awardCoins(db, {
        uid,
        amount,
        reason,
        idempotencyKey,
        FieldValue: admin.firestore.FieldValue,
        fullName: profile.fullName || profile.email || '',
        meta: {
          source: source || 'external_portal',
          refType: 'external',
          refId: idempotencyKey,
        },
      });

      res.status(200).json({
        awarded: result.awarded,
        amount: result.awarded ? result.amount : 0,
        balance: result.balance,
        uid,
        reason,
      });
    } catch (error) {
      console.error('awardPortalCoins failed', error);
      res.status(500).json({ error: 'Failed to award coins.' });
    }
  }),
);

// GET → who is on emergency phone now (+ calendar shifts for managers).
exports.getEmergencyPhone = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const canManage = canManageEmergencyPhone(
        session.profile,
        canManagePortalAccess,
        canViewAllEmployeeProfiles,
        getEffectivePortalRole,
      );

      const now = new Date();
      const shiftsSnap = await db.collection(EMERGENCY_PHONE_COLLECTION).get();
      const shifts = shiftsSnap.docs
        .map((doc) => serializeShift(doc))
        .filter((row) => row.uid && parseDateKey(row.startDate) && parseDateKey(row.endDate))
        .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));

      const current = findCurrentShift(shifts, now);

      const payload = {
        canManage,
        phoneNumber: EMERGENCY_PHONE_NUMBER,
        phoneTel: EMERGENCY_PHONE_TEL,
        current,
      };

      if (!canManage) {
        res.status(200).json(payload);
        return;
      }

      const usersSnap = await db.collection('users').get();
      const coverPeople = [];
      usersSnap.forEach((doc) => {
        const data = doc.data() || {};
        if (data.isActive === false) return;
        const profile = data.employeeProfile || {};
        if (!profile.emergencyPhoneCover) return;
        const stats = weeksSinceLastCover(doc.id, shifts, now);
        coverPeople.push({
          uid: doc.id,
          fullName: data.fullName || data.email || doc.id,
          email: data.email || '',
          jobRole: profile.jobRole || '',
          department: profile.department || '',
          weeksSinceLast: stats.weeksSinceLast,
          lastEndDate: stats.lastEndDate,
          lastEndLabel: stats.lastEndDate ? formatDateLabel(stats.lastEndDate) : null,
          onCoverNow: stats.onCoverNow,
        });
      });

      coverPeople.sort((a, b) => {
        if (a.onCoverNow !== b.onCoverNow) return a.onCoverNow ? -1 : 1;
        const aw = a.weeksSinceLast;
        const bw = b.weeksSinceLast;
        if (aw === null && bw === null) return a.fullName.localeCompare(b.fullName);
        if (aw === null) return -1;
        if (bw === null) return 1;
        if (bw !== aw) return bw - aw;
        return a.fullName.localeCompare(b.fullName);
      });

      payload.shifts = shifts;
      payload.coverPeople = coverPeople;
      res.status(200).json(payload);
    } catch (error) {
      console.error('getEmergencyPhone failed', error);
      res.status(500).json({ error: 'Failed to load emergency phone rota.' });
    }
  }),
);

// POST { uid, startDate, endDate, notes? } → create a date-range call shift.
exports.createEmergencyPhoneShift = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const canManage = canManageEmergencyPhone(
      session.profile,
      canManagePortalAccess,
      canViewAllEmployeeProfiles,
      getEffectivePortalRole,
    );
    if (!canManage) {
      res.status(403).json({ error: 'Managers and admins only.' });
      return;
    }

    const { uid, startDate, endDate, notes = '' } = req.body || {};
    const start = parseDateKey(startDate);
    const end = parseDateKey(endDate);
    if (!start || !end) {
      res.status(400).json({ error: 'startDate and endDate must be YYYY-MM-DD.' });
      return;
    }
    if (end.key < start.key) {
      res.status(400).json({ error: 'endDate must be on or after startDate.' });
      return;
    }
    if (typeof uid !== 'string' || !uid.trim()) {
      res.status(400).json({ error: 'uid is required.' });
      return;
    }

    try {
      const userSnap = await db.collection('users').doc(uid.trim()).get();
      if (!userSnap.exists) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      const userData = userSnap.data() || {};
      if (userData.isActive === false) {
        res.status(400).json({ error: 'Employee is inactive.' });
        return;
      }
      if (!userData.employeeProfile?.emergencyPhoneCover) {
        res.status(400).json({
          error: 'Employee is not marked for emergency phone cover. Enable it on their employee record first.',
        });
        return;
      }

      const assignedAt = new Date().toISOString();
      const record = {
        uid: uid.trim(),
        fullName: userData.fullName || userData.email || uid.trim(),
        email: userData.email || '',
        startDate: start.key,
        endDate: end.key,
        assignedBy: session.profile.uid,
        assignedByName: session.profile.fullName || session.profile.email || '',
        assignedAt,
        notes: String(notes || '').trim().slice(0, 300),
      };

      const ref = await db.collection(EMERGENCY_PHONE_COLLECTION).add(record);

      res.status(200).json({
        ok: true,
        shift: serializeShift({ id: ref.id, data: () => record }),
      });
    } catch (error) {
      console.error('createEmergencyPhoneShift failed', error);
      res.status(500).json({ error: 'Failed to create emergency phone shift.' });
    }
  }),
);

// POST { id } → delete a call shift (managers/admins).
exports.deleteEmergencyPhoneShift = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const canManage = canManageEmergencyPhone(
      session.profile,
      canManagePortalAccess,
      canViewAllEmployeeProfiles,
      getEffectivePortalRole,
    );
    if (!canManage) {
      res.status(403).json({ error: 'Managers and admins only.' });
      return;
    }

    const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
    if (!id) {
      res.status(400).json({ error: 'id is required.' });
      return;
    }

    try {
      await db.collection(EMERGENCY_PHONE_COLLECTION).doc(id).delete();
      res.status(200).json({ ok: true, id });
    } catch (error) {
      console.error('deleteEmergencyPhoneShift failed', error);
      res.status(500).json({ error: 'Failed to delete emergency phone shift.' });
    }
  }),
);

// GET → verifies the __session cookie for any active portal user (not admin-only).
// Used by the logout page and portal-agnostic session checks.
exports.verifyUserSession = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const verified = await verifyAnySessionCookie(req.headers.cookie);
    if (!verified) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }

    try {
      const profile = await getUserProfile(verified.decodedClaims.uid);

      if (!profile || !profile.isActive) {
        res.status(401).json({ error: 'Not authenticated.' });
        return;
      }

      setSharedSessionCookie(res, verified.sessionCookie);
      setSharedThemeCookie(res, profile.themePreference);

      res.status(200).json({ user: buildEffectiveProfile(profile) });
    } catch {
      res.status(401).json({ error: 'Not authenticated.' });
    }
  }),
);
// GET → Country Lion Reports finance dashboard (feature-gated).
exports.getFinanceReports = onRequest(
  {
    region: 'europe-west2',
    secrets: FINANCE_REPORTS_SECRETS,
    timeoutSeconds: 300,
    memory: '512MiB',
  },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!canAccessFinanceReports(session.profile)) {
      res.status(403).json({
        error: 'You do not have access to Country Lion Reports. Ask an admin to grant Finance reports.',
      });
      return;
    }

    try {
      applyRedshiftSecretsToEnv();

      if (req.query.tab === 'walkaround' || req.query.view === 'walkaround') {
        const walkDate = typeof req.query.date === 'string' ? req.query.date : undefined;
        const complianceData = await getWalkaroundComplianceReport(walkDate, admin.firestore());
        res.status(200).json({ ok: true, data: { walkaroundCompliance: complianceData } });
        return;
      }

      if (req.query.tab === 'coach-manager' || req.query.view === 'coach-manager') {
        const sheetDate = typeof req.query.date === 'string' ? req.query.date : undefined;
        const forceRefresh = req.query.refresh === 'true';
        const coachManagerData = await getCoachManagerWorksheet(sheetDate, forceRefresh);
        res.status(200).json({ ok: true, data: { coachManager: coachManagerData } });
        return;
      }

      if (req.query.tab === 'comparison' || req.query.view === 'comparison') {
        const compOptions = {
          baseFrom: typeof req.query.baseFrom === 'string' ? req.query.baseFrom : undefined,
          baseTo: typeof req.query.baseTo === 'string' ? req.query.baseTo : undefined,
          compareFrom: typeof req.query.compareFrom === 'string' ? req.query.compareFrom : undefined,
          compareTo: typeof req.query.compareTo === 'string' ? req.query.compareTo : undefined,
          depot: typeof req.query.depot === 'string' ? req.query.depot : 'All',
          segment: typeof req.query.segment === 'string' ? req.query.segment : 'All',
        };
        const comparisonData = await getComparisonReport(compOptions);
        res.status(200).json({ ok: true, data: { comparison: comparisonData } });
        return;
      }
      const filters = {
        period: typeof req.query.period === 'string' ? req.query.period : '12m',
        depot: typeof req.query.depot === 'string' ? req.query.depot : 'All',
        segment: typeof req.query.segment === 'string' ? req.query.segment : 'All',
        fromDate: typeof req.query.from === 'string' ? req.query.from : undefined,
        toDate: typeof req.query.to === 'string' ? req.query.to : undefined,
        refresh: req.query.refresh === 'true',
      };
      const data = await getFinanceDashboard(filters, admin.firestore());
      res.status(200).json({ ok: true, data });
    } catch (error) {
      console.error('getFinanceReports failed', error);
      const message = error instanceof Error ? error.message : 'Failed to load finance reports';
      res.status(500).json({ ok: false, error: message.slice(0, 240) });
    }
  }),
);

// ============================================================================
// 2D QUARTER-MILE DRAG RACING ("Quarter-Mile Clash") — Paddock & Multiplayer
// ============================================================================
const DRAG_RACE_PROFILES = 'drag_race_profiles';
const DRAG_RACE_CHALLENGES = 'drag_race_challenges';

exports.getDragRacePaddock = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const uid = session.profile.uid;
      const [mySnap, boardSnap, chalSnap] = await Promise.all([
        db.collection(DRAG_RACE_PROFILES).doc(uid).get(),
        db.collection(DRAG_RACE_PROFILES).limit(100).get(),
        db.collection(DRAG_RACE_CHALLENGES).orderBy('createdAt', 'desc').limit(25).get().catch(() => ({ docs: [] })),
      ]);
      const myData = mySnap.exists ? (mySnap.data() || {}) : {};
      const leaderboard = boardSnap.docs
        .map((doc) => {
          const d = doc.data() || {};
          return {
            uid: doc.id,
            fullName: d.fullName || 'Employee',
            bestEtSec: Number(d.bestEtSec) || null,
            bestTrapMph: Number(d.bestTrapMph) || 0,
            carId: d.carId || 'fiesta-mk6',
            paint: d.paint || 'blue',
            stripes: Boolean(d.stripes),
            upgrades: d.upgrades || {},
            hp: Number(d.hp) || 72,
            pi: Number(d.pi) || 140,
          };
        })
        .filter((r) => r.bestEtSec && r.bestEtSec > 0)
        .sort((a, b) => a.bestEtSec - b.bestEtSec)
        .slice(0, 40);

      const challenges = (chalSnap.docs || []).map((doc) => ({
        id: doc.id,
        ...(doc.data() || {}),
      }));

      res.status(200).json({
        myState: myData.state || null,
        leaderboard,
        challenges,
      });
    } catch (error) {
      console.error('getDragRacePaddock failed', error);
      res.status(500).json({ error: error.message || 'Failed to load drag race paddock.' });
    }
  }),
);

exports.saveDragRaceRun = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const uid = session.profile.uid;
      const fullName = session.profile.fullName || session.profile.email || 'Employee';
      const state = req.body?.state && typeof req.body.state === 'object' ? req.body.state : null;
      const bestRun = req.body?.bestRun && typeof req.body.bestRun === 'object' ? req.body.bestRun : null;

      const ref = db.collection(DRAG_RACE_PROFILES).doc(uid);
      const prevSnap = await ref.get();
      const prev = prevSnap.exists ? (prevSnap.data() || {}) : {};
      const prevBestEt = Number(prev.bestEtSec) > 0 ? Number(prev.bestEtSec) : null;
      const runEt = Number(bestRun?.etSec) > 0 ? Number(bestRun.etSec) : null;
      const isFaster = runEt != null && (prevBestEt == null || runEt < prevBestEt);

      const payload = {
        uid,
        fullName,
        ...(state ? { state } : {}),
        ...(isFaster
          ? {
              bestEtSec: runEt,
              bestTrapMph: Number(bestRun.trapMph) || 0,
              carId: String(bestRun.carId || 'fiesta-mk6'),
              paint: String(bestRun.paint || 'blue'),
              stripes: Boolean(bestRun.stripes),
              upgrades: bestRun.upgrades || {},
              hp: Number(bestRun.hp) || 72,
              pi: Number(bestRun.pi) || 140,
            }
          : {}),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      await ref.set(payload, { merge: true });
      res.status(200).json({ ok: true, bestEtSec: isFaster ? runEt : prevBestEt });
    } catch (error) {
      console.error('saveDragRaceRun failed', error);
      res.status(500).json({ error: error.message || 'Failed to save drag race run.' });
    }
  }),
);

exports.createDragRaceChallenge = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const uid = session.profile.uid;
      const challengerName = session.profile.fullName || session.profile.email || 'Employee';
      const stake = Math.max(500, Math.min(100000, Math.floor(Number(req.body?.stake) || 1000)));
      const targetEtSec = Math.max(5, Number(req.body?.targetEtSec) || 15);
      const targetTrapMph = Math.max(40, Number(req.body?.targetTrapMph) || 90);
      const docData = {
        challengerUid: uid,
        challengerName,
        carId: String(req.body?.carId || 'fiesta-mk6'),
        paint: String(req.body?.paint || 'blue'),
        stripes: Boolean(req.body?.stripes),
        upgrades: req.body?.upgrades && typeof req.body.upgrades === 'object' ? req.body.upgrades : {},
        hp: Number(req.body?.hp) || 72,
        pi: Number(req.body?.pi) || 140,
        targetEtSec,
        targetTrapMph,
        stake,
        purse: stake * 2,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      };
      const docRef = await db.collection(DRAG_RACE_CHALLENGES).add(docData);
      res.status(200).json({
        ok: true,
        challenge: { id: docRef.id, ...docData },
      });
    } catch (error) {
      console.error('createDragRaceChallenge failed', error);
      res.status(500).json({ error: error.message || 'Failed to create challenge.' });
    }
  }),
);

// ─── Portal Announcements — Private View Tracking ───────────────────────────

const PORTAL_ANNOUNCEMENTS_COLLECTION = 'portal_announcements';
const DEFAULT_ANNOUNCEMENT_ID = 'f1-eos-thank-you-2026';
const ANNOUNCEMENT_TRACKING_OWNER_UIDS = new Set([
  'R42J0IYo6OR9QvVEXcyVYCpZ8EF3',
]);
const ANNOUNCEMENT_TRACKING_OWNER_EMAILS = new Set([
  'dalewatkins@countrylion.co.uk',
]);

function isAnnouncementTrackingOwner(profile) {
  if (!profile) return false;
  const uid = String(profile.uid || '').trim();
  const email = String(profile.email || profile.workEmail || '').trim().toLowerCase();
  return ANNOUNCEMENT_TRACKING_OWNER_UIDS.has(uid) || ANNOUNCEMENT_TRACKING_OWNER_EMAILS.has(email);
}

function sanitizeAnnouncementId(value) {
  const raw = String(value || '').trim();
  return /^[a-z0-9_-]{2,80}$/i.test(raw) ? raw : DEFAULT_ANNOUNCEMENT_ID;
}

function serializeAnnouncementTimestamp(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  if (value._seconds) return new Date(value._seconds * 1000).toISOString();
  if (typeof value === 'string') return value;
  return null;
}

exports.recordAnnouncementView = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    try {
      const announcementId = sanitizeAnnouncementId(req.body?.announcementId);
      const event = req.body?.event === 'dismissed' ? 'dismissed' : 'seen';
      const dontShowAgain = req.body?.dontShowAgain === true;

      const uid = String(session.profile.uid || '').trim();
      if (!uid) {
        res.status(400).json({ error: 'User profile missing UID.' });
        return;
      }

      const fullName = String(session.profile.fullName || session.profile.email || 'Employee').trim();
      const email = String(session.profile.email || session.profile.workEmail || '').trim().toLowerCase();
      const department = String(session.profile.employeeProfile?.department || session.profile.department || '').trim();
      const jobTitle = String(session.profile.employeeProfile?.jobTitle || session.profile.jobTitle || '').trim();

      const viewRef = db
        .collection(PORTAL_ANNOUNCEMENTS_COLLECTION)
        .doc(announcementId)
        .collection('views')
        .doc(uid);

      await db.runTransaction(async (tx) => {
        const snap = await tx.get(viewRef);
        const existing = snap.exists ? (snap.data() || {}) : null;
        const now = admin.firestore.FieldValue.serverTimestamp();

        const patch = {
          uid,
          fullName,
          email,
          department,
          jobTitle,
          updatedAt: now,
        };

        if (!existing?.firstSeenAt) {
          patch.firstSeenAt = now;
        }

        if (event === 'seen') {
          patch.lastSeenAt = now;
          patch.viewCount = (Number(existing?.viewCount) || 0) + 1;
        } else {
          patch.dismissedAt = now;
          patch.dontShowAgain = dontShowAgain || existing?.dontShowAgain === true;
        }

        tx.set(viewRef, patch, { merge: true });
      });

      res.status(200).json({ ok: true });
    } catch (error) {
      console.error('recordAnnouncementView failed', error);
      res.status(500).json({ error: error.message || 'Failed to record announcement view.' });
    }
  }),
);

exports.getAnnouncementViews = onRequest(
  { region: 'europe-west2' },
  withCors(async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const session = await getVerifiedSessionUser(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isAnnouncementTrackingOwner(session.profile)) {
      res.status(403).json({ error: 'Not authorised to view announcement tracking.' });
      return;
    }

    try {
      const announcementId = sanitizeAnnouncementId(req.query?.announcementId);
      const [viewsSnap, usersSnap] = await Promise.all([
        db.collection(PORTAL_ANNOUNCEMENTS_COLLECTION).doc(announcementId).collection('views').get(),
        db.collection('users').get(),
      ]);

      const usersByUid = new Map();
      const activeUsers = [];
      const activeUidSet = new Set();

      for (const doc of usersSnap.docs) {
        const data = doc.data() || {};
        const uid = doc.id;
        const fullName = String(data.fullName || data.email || 'Employee').trim();
        const email = String(data.email || data.workEmail || '').trim().toLowerCase();
        const department = String(data.employeeProfile?.department || data.department || '').trim();
        const jobTitle = String(data.employeeProfile?.jobTitle || data.jobTitle || '').trim();
        const userSummary = { uid, fullName, email, department, jobTitle };
        usersByUid.set(uid, userSummary);

        if (data.isActive !== false && data.hasPortalAccount !== false) {
          activeUsers.push(userSummary);
          activeUidSet.add(uid);
        }
      }

      const seen = viewsSnap.docs.map((doc) => {
        const data = doc.data() || {};
        const uid = String(data.uid || doc.id).trim();
        const directoryUser = usersByUid.get(uid);
        return {
          uid,
          fullName: String(data.fullName || directoryUser?.fullName || data.email || 'Employee').trim(),
          email: String(data.email || directoryUser?.email || '').trim().toLowerCase(),
          department: String(data.department || directoryUser?.department || '').trim(),
          jobTitle: String(data.jobTitle || directoryUser?.jobTitle || '').trim(),
          firstSeenAt: serializeAnnouncementTimestamp(data.firstSeenAt),
          lastSeenAt: serializeAnnouncementTimestamp(data.lastSeenAt),
          viewCount: Number(data.viewCount) || 0,
          dontShowAgain: Boolean(data.dontShowAgain),
          dismissedAt: serializeAnnouncementTimestamp(data.dismissedAt),
        };
      });

      seen.sort((a, b) => {
        const aTime = Date.parse(a.firstSeenAt || a.lastSeenAt || '') || 0;
        const bTime = Date.parse(b.firstSeenAt || b.lastSeenAt || '') || 0;
        return bTime - aTime;
      });

      const seenUidSet = new Set(seen.map((item) => item.uid));
      const notSeen = activeUsers
        .filter((item) => !seenUidSet.has(item.uid))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, undefined, { sensitivity: 'base' }));

      const activeSeenCount = seen.filter((item) => activeUidSet.has(item.uid)).length;
      const totalActiveUsers = activeUsers.length;

      res.status(200).json({
        announcementId,
        summary: {
          totalActiveUsers,
          seenCount: seen.length,
          dismissedCount: seen.filter((item) => item.dontShowAgain).length,
          notSeenCount: notSeen.length,
          seenPercent: totalActiveUsers > 0 ? Math.round((activeSeenCount / totalActiveUsers) * 100) : 0,
        },
        seen,
        notSeen,
      });
    } catch (error) {
      console.error('getAnnouncementViews failed', error);
      res.status(500).json({ error: error.message || 'Failed to load announcement views.' });
    }
  }),
);
