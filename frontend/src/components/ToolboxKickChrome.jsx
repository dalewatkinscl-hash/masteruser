/**
 * Unified dark-slate Arcade Game Window chrome for Little Dick's Toolbox.
 * Keeps Forecast, Bounties, Cosmetics Shop, Energy Drink, Double Speed,
 * Attempts, Mode Select, and Post-Round Scorecard all inside one sleek window.
 */

export function ToolboxWindowFrame({
  frameRef = null,
  topBar = null,
  bottomDock = null,
  children,
}) {
  return (
    <div
      ref={frameRef}
      className="cl-dark-surface mx-2 sm:mx-4 rounded-2xl border border-slate-700/80 bg-[#0b1220] shadow-[0_18px_48px_rgba(2,6,23,0.48)] overflow-hidden text-slate-100 [&:fullscreen]:m-0 [&:fullscreen]:rounded-none [&:fullscreen]:border-0 [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:min-h-screen [&:fullscreen]:w-screen"
    >
      {topBar}
      <div className="relative w-full [&:fullscreen]:flex-1 flex flex-col justify-center">
        {children}
      </div>
      {bottomDock}
    </div>
  );
}

export function ToolboxTopBar({
  forecast = null,
  bounties = [],
  claimedBounties = [],
  attemptStrip = [],
  formatDistance,
  walletBalance = null,
  activeDrawer = null,
  onToggleDrawer,
  sfxMuted = false,
  onToggleSfx = null,
  fullscreen = false,
  onToggleFullscreen = null,
  practice = false,
  practiceTheme = 'biomes',
  onPracticeTheme = null,
  seasonalLabel = null,
}) {
  const claimedSet = new Set(Array.isArray(claimedBounties) ? claimedBounties : []);
  const claimedCount = bounties.filter((b) => claimedSet.has(b.id)).length;
  const allBountiesDone = bounties.length > 0 && claimedCount >= bounties.length;
  const bestAttempt = attemptStrip.length ? Math.max(...attemptStrip) : null;

  return (
    <div className="px-3 sm:px-4 py-2 bg-slate-950/95 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        {forecast ? (
          <button
            type="button"
            onClick={() => onToggleDrawer?.('brief')}
            title={forecast.blurb || 'Today’s yard forecast'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium transition ${
              activeDrawer === 'brief'
                ? 'border-sky-400/80 bg-sky-500/25 text-sky-50'
                : 'border-sky-500/35 bg-sky-500/12 text-sky-100 hover:bg-sky-500/20'
            }`}
          >
            <span>{forecast.icon}</span>
            <span className="truncate max-w-[160px]">{forecast.label}</span>
          </button>
        ) : null}

        {bounties.length > 0 ? (
          <button
            type="button"
            onClick={() => onToggleDrawer?.('brief')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium transition tabular-nums ${
              allBountiesDone
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                : activeDrawer === 'brief'
                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                  : 'border-slate-700/80 bg-slate-900/80 text-slate-200 hover:border-slate-500'
            }`}
          >
            <span>{allBountiesDone ? '✅' : '🎯'}</span>
            <span>Bounties {claimedCount}/{bounties.length}</span>
          </button>
        ) : null}

        {seasonalLabel ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-100 font-medium text-[11px]">
            {seasonalLabel}
          </span>
        ) : null}

        {practice && typeof onPracticeTheme === 'function' ? (
          <div className="inline-flex items-center gap-1 bg-slate-900/90 border border-slate-700/80 rounded-lg p-0.5">
            {[
              { id: 'biomes', icon: '🌍', title: 'World Biomes' },
              { id: 'halloween', icon: '🎃', title: 'Halloween' },
              { id: 'christmas', icon: '🎄', title: 'Christmas' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                title={`Practice theme: ${t.title}`}
                onClick={() => onPracticeTheme(t.id)}
                className={`px-1.5 py-0.5 rounded text-[11px] transition ${
                  practiceTheme === t.id
                    ? 'bg-amber-500/30 text-amber-100'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {t.icon}
              </button>
            ))}
          </div>
        ) : null}

        {attemptStrip.length > 0 && typeof formatDistance === 'function' ? (
          <div className="flex flex-wrap items-center gap-1 pl-0.5">
            {attemptStrip.map((d, idx) => {
              const isBest = d === bestAttempt;
              return (
                <span
                  key={`tb-go-${idx}`}
                  className={`px-2 py-0.5 rounded-md border tabular-nums text-[11px] ${
                    isBest
                      ? 'border-amber-400/55 bg-amber-500/15 text-amber-100 font-semibold'
                      : 'border-slate-800 bg-slate-900/80 text-slate-300'
                  }`}
                >
                  Go {idx + 1}: {formatDistance(d)}{isBest ? ' ★' : ''}
                </span>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5 ml-auto">
        {Number.isFinite(walletBalance) ? (
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-400/35 bg-amber-500/15 text-amber-200 font-semibold tabular-nums"
            title="Your portal coin wallet"
          >
            <span>🪙</span>
            <span>{walletBalance.toLocaleString('en-GB')}</span>
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => onToggleDrawer?.('shop')}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium transition ${
            activeDrawer === 'shop'
              ? 'border-amber-400/80 bg-amber-500/25 text-amber-50'
              : 'border-slate-700/80 bg-slate-900/80 text-slate-100 hover:border-slate-500 hover:bg-slate-800/80'
          }`}
        >
          <span>🎨</span>
          <span className="hidden sm:inline">Customise</span>
        </button>

        {typeof onToggleSfx === 'function' ? (
          <button
            type="button"
            onClick={onToggleSfx}
            aria-pressed={sfxMuted}
            title={sfxMuted ? 'Unmute sound' : 'Mute sound'}
            className="inline-flex items-center justify-center w-8 h-7 rounded-lg border border-slate-700/80 bg-slate-900/80 text-slate-100 hover:border-slate-500 hover:bg-slate-800/80 transition"
          >
            {sfxMuted ? '🔇' : '🔊'}
          </button>
        ) : null}

        {typeof onToggleFullscreen === 'function' ? (
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-pressed={fullscreen}
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="inline-flex items-center justify-center w-8 h-7 rounded-lg border border-slate-700/80 bg-slate-900/80 text-slate-100 hover:border-slate-500 hover:bg-slate-800/80 transition text-sm leading-none"
          >
            {fullscreen ? '✕' : '⛶'}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function ToolboxBriefDrawer({
  forecast = null,
  bounties = [],
  claimedBounties = [],
  superRage = null,
  practice = false,
  onClose,
}) {
  const claimedSet = new Set(Array.isArray(claimedBounties) ? claimedBounties : []);
  const drinkReady = practice || Boolean(superRage?.available);
  const refillLabel = superRage?.refillDayKey || 'Monday';

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-slate-900/95 p-4 sm:p-5 shadow-2xl space-y-4 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <h3 className="text-base font-semibold text-white tracking-tight">
            Today&apos;s Yard Brief
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 transition text-xs font-bold"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {forecast ? (
          <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3.5 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              Yard Forecast
            </p>
            <p className="text-sm font-semibold text-white">
              {forecast.icon} {forecast.label}
            </p>
            <p className="text-xs text-slate-200 leading-relaxed">{forecast.blurb}</p>
            <p className="text-[11px] text-sky-200/80 pt-0.5">
              All 3 goes share the exact same seeded course and steady wind.
            </p>
          </div>
        ) : null}

        {bounties.length > 0 ? (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              Daily Side Bounties
            </p>
            <ul className="space-y-1.5">
              {bounties.map((b) => {
                const done = claimedSet.has(b.id);
                return (
                  <li
                    key={b.id}
                    className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 border text-xs ${
                      done
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                        : 'border-slate-700/80 bg-slate-950/50 text-slate-100'
                    }`}
                  >
                    <span className={done ? 'line-through opacity-85' : ''}>
                      {done ? '✅ ' : '○ '}
                      {b.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 font-semibold tabular-nums flex-shrink-0">
                      +{b.coins}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className={`rounded-xl border p-3 flex items-center justify-between gap-3 text-xs ${
          drinkReady
            ? 'border-rose-500/40 bg-rose-500/12 text-rose-100'
            : 'border-slate-700/80 bg-slate-950/50 text-slate-300'
        }`}
        >
          <div>
            <p className="font-semibold">
              ⚡ Weekly Energy Drink · {practice ? 'Practice (free)' : drinkReady ? 'Ready' : 'Empty'}
            </p>
            <p className="text-[11px] opacity-85 mt-0.5">
              {drinkReady
                ? 'Activate before a kick for +80% launch speed on that kick only.'
                : `Refills on Monday${refillLabel !== 'Monday' ? ` (${refillLabel})` : ''} for everyone.`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ToolboxShopDrawer({
  skins = [],
  trails = [],
  cosmetics = { ownedSkins: ['classic'], equippedSkin: 'classic', ownedTrails: ['classic'], equippedTrail: 'classic' },
  walletBalance = null,
  practice = false,
  onAction,
  busy = false,
  error = '',
  onClose,
}) {
  const ownedSkins = Array.isArray(cosmetics?.ownedSkins) ? cosmetics.ownedSkins : ['classic'];
  const ownedTrails = Array.isArray(cosmetics?.ownedTrails) ? cosmetics.ownedTrails : ['classic'];
  const eqSkin = cosmetics?.equippedSkin || 'classic';
  const eqTrail = cosmetics?.equippedTrail || 'classic';

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-700/80 bg-slate-900/95 p-4 sm:p-5 shadow-2xl space-y-4 max-h-full overflow-y-auto my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-base font-semibold text-white tracking-tight">
              🎨 Customise Toolbox &amp; Trail
            </h3>
            {practice ? (
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border border-amber-400/40 bg-amber-500/15 text-amber-200">
                Free preview
              </span>
            ) : Number.isFinite(walletBalance) ? (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full border border-amber-400/40 bg-amber-500/15 text-amber-200 tabular-nums">
                🪙 {walletBalance.toLocaleString('en-GB')}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 transition text-xs font-bold"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {error ? <p className="text-xs text-rose-300">{error}</p> : null}

        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Toolbox Skins
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {skins.map((skin) => {
              const owned = practice || skin.cost === 0 || ownedSkins.includes(skin.id);
              const equipped = eqSkin === skin.id;
              const canAfford = !Number.isFinite(walletBalance) || walletBalance >= skin.cost;
              return (
                <button
                  key={skin.id}
                  type="button"
                  disabled={busy || equipped || (!owned && !canAfford)}
                  onClick={() => onAction?.(owned ? 'equip' : 'buy', 'skin', skin.id)}
                  className={`text-left rounded-xl border px-3 py-2.5 transition disabled:opacity-50 ${
                    equipped
                      ? 'border-amber-400/80 bg-amber-500/15'
                      : 'border-slate-700/80 bg-slate-950/60 hover:border-slate-500 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3.5 h-3.5 rounded-sm flex-shrink-0 border border-white/30"
                      style={{ backgroundColor: skin.previewColor }}
                    />
                    <span className="text-xs font-semibold text-white truncate">{skin.name}</span>
                  </div>
                  <p className="text-[10px] text-slate-300 mt-1 leading-snug">{skin.blurb}</p>
                  <p className={`text-[10px] font-semibold mt-1.5 ${
                    equipped ? 'text-amber-200' : owned ? 'text-sky-300' : 'text-emerald-300'
                  }`}
                  >
                    {equipped ? '✓ Equipped' : owned ? 'Equip' : `Unlock · ${skin.cost} coins`}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Flight Trails
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {trails.map((trail) => {
              const owned = practice || trail.cost === 0 || ownedTrails.includes(trail.id);
              const equipped = eqTrail === trail.id;
              const canAfford = !Number.isFinite(walletBalance) || walletBalance >= trail.cost;
              return (
                <button
                  key={trail.id}
                  type="button"
                  disabled={busy || equipped || (!owned && !canAfford)}
                  onClick={() => onAction?.(owned ? 'equip' : 'buy', 'trail', trail.id)}
                  className={`text-left rounded-xl border px-3 py-2.5 transition disabled:opacity-50 ${
                    equipped
                      ? 'border-amber-400/80 bg-amber-500/15'
                      : 'border-slate-700/80 bg-slate-950/60 hover:border-slate-500 hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3.5 h-3.5 rounded-full flex-shrink-0 border border-white/30"
                      style={{ backgroundColor: trail.previewColor }}
                    />
                    <span className="text-xs font-semibold text-white truncate">{trail.name}</span>
                  </div>
                  <p className="text-[10px] text-slate-300 mt-1 leading-snug">{trail.blurb}</p>
                  <p className={`text-[10px] font-semibold mt-1.5 ${
                    equipped ? 'text-amber-200' : owned ? 'text-sky-300' : 'text-emerald-300'
                  }`}
                  >
                    {equipped ? '✓ Equipped' : owned ? 'Equip' : `Unlock · ${trail.cost} coins`}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ToolboxModeStage({
  title = "Little Dick's Toolbox",
  subtitle = 'Pick your mode · same fair course & steady wind across all 3 goes.',
  competitive = false,
  busy = false,
  onPick,
  freshBonusReopen = false,
  bonusBestLabel = '',
  punished = false,
  runCount = 1,
  forecast = null,
  bounties = [],
  claimedBounties = [],
  onOpenBrief = null,
}) {
  const claimedSet = new Set(Array.isArray(claimedBounties) ? claimedBounties : []);
  const claimedCount = bounties.filter((b) => claimedSet.has(b.id)).length;

  return (
    <div className="relative min-h-[300px] sm:min-h-[360px] flex flex-col items-center justify-center p-5 sm:p-8 bg-gradient-to-b from-[#0f223d] via-[#0b1220] to-[#08101c] text-center space-y-5">
      {freshBonusReopen ? (
        <div className="max-w-lg rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2 text-xs text-emerald-100">
          🌍 <span className="font-semibold">World Biomes bonus round!</span> Your earlier best ({bonusBestLabel}) is safe on today&apos;s board — have another go!
        </div>
      ) : null}

      {punished ? (
        <div className="max-w-lg rounded-xl border border-rose-400/50 bg-rose-500/15 px-4 py-2 text-xs text-rose-100">
          Punishment active — 10% power, coaches on kick, Little Dick Mach 2 on landing.
        </div>
      ) : !freshBonusReopen && runCount > 1 ? (
        <div className="max-w-lg rounded-xl border border-slate-600/60 bg-slate-800/60 px-4 py-1.5 text-xs text-slate-200">
          Run {runCount} today · earlier reload logged — your best distance still counts.
        </div>
      ) : null}

      <div className="space-y-1.5 max-w-xl">
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
          {subtitle}
          {competitive ? ' One competitive round per London day.' : ''}
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-3.5 w-full max-w-xl">
        <button
          type="button"
          disabled={busy}
          onClick={() => onPick('careful')}
          className="group text-left rounded-2xl border border-sky-400/45 bg-sky-500/10 hover:bg-sky-500/20 hover:border-sky-300/80 px-5 py-4 transition disabled:opacity-50 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-bold text-sky-100">3 goes</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/25 text-sky-100 border border-sky-400/40">
              Best of 3
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
            Three attempts on the exact same seeded course &amp; wind. Normal-speed bars. Best distance counts.
          </p>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => onPick('allOrNothing')}
          className="group text-left rounded-2xl border border-rose-400/45 bg-rose-500/10 hover:bg-rose-500/20 hover:border-rose-300/80 px-5 py-4 transition disabled:opacity-50 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-bold text-rose-100">All or nothing</span>
            <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-500/25 text-rose-100 border border-rose-400/40">
              1 kick
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
            One chance only. Slower power and angle bars — steady hands for a clutch launch.
          </p>
        </button>
      </div>

      {busy ? (
        <p className="text-xs font-semibold uppercase tracking-wider text-sky-200 animate-pulse">
          Locking today&apos;s round…
        </p>
      ) : (forecast || bounties.length > 0) ? (
        <button
          type="button"
          onClick={() => onOpenBrief?.()}
          className="inline-flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-300 hover:text-white transition"
        >
          {forecast ? <span>{forecast.icon} {forecast.label}</span> : null}
          {forecast && bounties.length > 0 ? <span className="text-slate-600">·</span> : null}
          {bounties.length > 0 ? <span>🎯 {claimedCount}/{bounties.length} bounties done</span> : null}
          <span className="text-sky-300 underline underline-offset-2">View brief</span>
        </button>
      ) : null}
    </div>
  );
}

export function SpeedingTicketCard({
  mph,
  location = 'Lion Way, Northampton',
  reward = 'coins',
  capHit = false,
  formatSpeed = null,
  compact = false,
  actionLabel = '',
  onAction = null,
}) {
  const isBonusGo = reward === 'bonus_go';
  const speedText = formatSpeed ? formatSpeed(mph) : `${Math.round(Number(mph) || 0)} mph`;

  return (
    <div
      className={`w-full ${compact ? 'max-w-md' : 'max-w-sm'} mx-auto rounded-2xl overflow-hidden border-2 border-dashed ${
        isBonusGo ? 'border-emerald-400/75' : 'border-amber-400/75'
      } bg-[#0b1220] shadow-2xl text-left`}
    >
      <div className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-3.5 py-2 flex items-center justify-between gap-2 text-slate-950">
        <span className="text-[11px] font-black uppercase tracking-wider">
          📸 Speeding Ticket
        </span>
        <span className="text-[9px] font-extrabold uppercase tracking-widest opacity-80">
          Notice of Intended Prosecution
        </span>
      </div>
      <div className={`${compact ? 'p-3.5 space-y-2.5' : 'p-4 space-y-3'}`}>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Fastest Flashed Speed
            </p>
            <p className={`${compact ? 'text-2xl' : 'text-3xl'} font-black tabular-nums tracking-tight ${
              isBonusGo ? 'text-emerald-300' : 'text-amber-200'
            }`}
            >
              {speedText}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Limit</p>
            <p className="text-sm font-black text-rose-300 tabular-nums">30 mph</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300 border-t border-slate-800 pt-2">
          <span className="text-slate-400">Location</span>
          <span className="font-semibold text-slate-100 truncate">{location || 'Lion Way, Northampton'}</span>
        </div>
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-bold text-center ${
            isBonusGo
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
              : 'border-amber-400/50 bg-amber-500/15 text-amber-100'
          }`}
        >
          {isBonusGo
            ? '🎟️ +1 BONUS GO AWARDED (max 1 extra go per round)'
            : `🪙 +5 COINS ISSUED${capHit ? ' (extra go cap already reached)' : ''}`}
        </div>
        {actionLabel && typeof onAction === 'function' ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAction();
            }}
            className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm tracking-wide transition shadow-lg"
          >
            {actionLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function ToolboxScorecardStage({
  game,
  modeLabel = '3 goes',
  distanceLabel = '0 m',
  forfeited = false,
  punished = false,
  investigate = false,
  submitting = false,
  formatDistance,
  formatSpeed,
  formatAltitude,
  badges = [],
  onOpenShop = null,
  onOpenBrief = null,
}) {
  const hl = game?.highlights;
  const attempts = Array.isArray(game?.attempts) ? game.attempts : [];
  const bestDist = attempts.length ? Math.max(...attempts) : Number(game?.distanceM || 0);
  const runCount = Math.max(1, Math.floor(Number(game?.runCount) || 1));

  return (
    <div className="min-h-[280px] sm:min-h-[320px] flex flex-col items-center justify-center p-5 sm:p-8 bg-gradient-to-b from-[#0f243a] via-[#0b1220] to-[#08101c] text-center space-y-5">
      {forfeited ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-rose-300">Round forfeited</p>
          <p className="text-3xl font-black text-rose-200">0 m</p>
          <p className="text-xs text-slate-300">Today&apos;s go was forfeited due to quit/reload.</p>
        </div>
      ) : (
        <>
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
              Today&apos;s kick logged{submitting ? ' · Saving…' : ''}
            </p>
            <p className="text-4xl sm:text-5xl font-black tracking-tight text-amber-200 drop-shadow-[0_0_24px_rgba(245,158,11,0.35)] tabular-nums">
              {distanceLabel}
            </p>
            <p className="text-xs text-slate-300">
              {modeLabel}
              {game?.energyDrinkUsed ? ' · ⚡ Energy drink' : ''}
              {punished ? ' · punished' : ''}
              {investigate ? ` · investigate (${runCount} runs)` : ''}
              {!investigate && runCount > 1 ? ` · ${runCount} runs` : ''}
            </p>
          </div>

          {attempts.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
              {attempts.map((d, idx) => {
                const isBest = d === bestDist;
                return (
                  <span
                    key={`sc-go-${idx}`}
                    className={`px-3 py-1 rounded-full border tabular-nums ${
                      isBest
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-100 font-semibold'
                        : 'border-slate-700 bg-slate-900/70 text-slate-300'
                    }`}
                  >
                    Go {idx + 1}: {formatDistance(d)}{isBest ? ' ★' : ''}
                  </span>
                );
              })}
            </div>
          ) : null}

          {hl ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 w-full max-w-2xl">
              <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 px-3 py-2.5">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider">Peak speed</p>
                <p className="text-sm font-bold text-amber-200 mt-0.5 tabular-nums">{formatSpeed(hl.peakMph || 0)}</p>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 px-3 py-2.5">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider">Peak altitude</p>
                <p className="text-sm font-bold text-sky-200 mt-0.5 tabular-nums">{formatAltitude(hl.peakAltM || 0)}</p>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 px-3 py-2.5">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider">Max combo</p>
                <p className="text-sm font-bold text-emerald-200 mt-0.5">{hl.maxCombo ? `×${hl.maxCombo}` : '—'}</p>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 px-3 py-2.5">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider">Landmark</p>
                <p className="text-sm font-bold text-fuchsia-200 mt-0.5 truncate">{hl.landmark || 'Northampton'}</p>
              </div>
            </div>
          ) : null}

          {badges.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {badges.map((b, idx) => (
                <span
                  key={`sc-b-${idx}`}
                  title={b.title}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${b.className}`}
                >
                  {b.icon} {b.label}
                </span>
              ))}
            </div>
          ) : null}

          {Number(hl?.maxFlashMph) > 0 ? (
            <SpeedingTicketCard
              compact
              mph={hl.maxFlashMph}
              location={hl.flashLocation || 'Lion Way, Northampton'}
              reward={
                (game?.bonusGoGranted || hl.speedTicketReward === 'bonus_go' || Number(hl.maxFlashMph) > 250)
                  ? 'bonus_go'
                  : 'coins'
              }
              formatSpeed={formatSpeed}
            />
          ) : null}
        </>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        {typeof onOpenShop === 'function' ? (
          <button
            type="button"
            onClick={onOpenShop}
            className="px-3.5 py-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 text-xs font-semibold transition"
          >
            🎨 Customise Toolbox
          </button>
        ) : null}
        {typeof onOpenBrief === 'function' ? (
          <button
            type="button"
            onClick={onOpenBrief}
            className="px-3.5 py-1.5 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition"
          >
            📋 View Brief &amp; Bounties
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function ToolboxActionDock({
  phase,
  message = '',
  attempt = 1,
  maxAttempts = 3,
  windLabel = 'Calm',
  roundBestLabel = '0 m',
  allTimeLabel = '0 m',
  fortuneMult = 1,
  primaryLabel = 'Kick',
  primaryDisabled = false,
  onPrimary,
  rageAvailable = false,
  rageArmed = false,
  rageBusy = false,
  roundDone = false,
  competitive = false,
  onArmRage,
  doubleSpeedArmed = false,
  doubleSpeedBusy = false,
  doubleSpeedCost = 250,
  canAffordDoubleSpeed = true,
  onArmDoubleSpeed,
  rageError = '',
  doubleSpeedError = '',
  onNewRound = null,
  onChangeMode = null,
  devTools = null,
  runNotice = '',
}) {
  return (
    <div className="px-3 sm:px-4 py-2.5 bg-slate-950/95 border-t border-slate-800/90 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onPrimary}
            disabled={primaryDisabled}
            className="px-4 py-2 rounded-xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 active:scale-[0.98] text-slate-950 font-black text-xs uppercase tracking-wider shadow-[0_4px_14px_rgba(245,158,11,0.35)] transition disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
          >
            {primaryLabel}
          </button>

          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-100 truncate max-w-[340px] sm:max-w-[440px]">
              {message}
            </p>
            <p className="text-[11px] text-slate-400 tabular-nums flex flex-wrap gap-x-2.5 gap-y-0.5">
              <span>Go <span className="text-orange-200 font-semibold">{attempt}/{maxAttempts}</span></span>
              <span>Best <span className="text-sky-200 font-semibold">{roundBestLabel}</span></span>
              <span>PR <span className="text-amber-200 font-semibold">{allTimeLabel}</span></span>
              <span>Wind <span className="text-slate-200 font-medium">{windLabel}</span></span>
              {fortuneMult === 3 ? (
                <span className="text-amber-300 font-semibold">Fortune ×3</span>
              ) : fortuneMult === 0.75 ? (
                <span className="text-rose-300 font-semibold">Fortune −25%</span>
              ) : null}
              {runNotice ? <span className="text-amber-300/90">{runNotice}</span> : null}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          {!roundDone ? (
            rageAvailable || rageArmed ? (
              <button
                type="button"
                onClick={onArmRage}
                disabled={rageBusy || rageArmed || (competitive && !rageAvailable && !rageArmed)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition disabled:opacity-60 ${
                  rageArmed
                    ? 'border-rose-300 bg-rose-500/35 text-rose-50 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                    : 'border-rose-500/50 bg-rose-500/20 hover:bg-rose-500/30 text-rose-100'
                }`}
              >
                {rageBusy ? 'Chugging…' : rageArmed ? '⚡ Drink armed' : '⚡ +80% Drink'}
              </button>
            ) : (
              <span
                className="px-2.5 py-1.5 rounded-xl border border-slate-800 bg-slate-900/70 text-[11px] text-slate-400"
                title="Weekly energy drink refills Monday"
              >
                ⚡ Refills Mon
              </span>
            )
          ) : null}

          {!roundDone ? (
            <button
              type="button"
              onClick={onArmDoubleSpeed}
              disabled={doubleSpeedBusy || doubleSpeedArmed || !canAffordDoubleSpeed}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition disabled:opacity-45 ${
                doubleSpeedArmed
                  ? 'border-cyan-300 bg-cyan-500/30 text-cyan-50 shadow-[0_0_16px_rgba(34,211,238,0.4)]'
                  : 'border-cyan-500/45 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-100'
              }`}
            >
              {doubleSpeedBusy
                ? 'Buying…'
                : doubleSpeedArmed
                  ? '🚀 ×2 armed'
                  : `🚀 ×2 · ${doubleSpeedCost}`}
            </button>
          ) : null}

          {!competitive && typeof onNewRound === 'function' ? (
            <button
              type="button"
              onClick={onNewRound}
              className="px-2.5 py-1.5 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-200 text-xs font-medium transition"
            >
              New round
            </button>
          ) : null}
          {!competitive && typeof onChangeMode === 'function' ? (
            <button
              type="button"
              onClick={onChangeMode}
              className="px-2.5 py-1.5 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-200 text-xs font-medium transition"
            >
              Mode
            </button>
          ) : null}
        </div>
      </div>

      {rageError ? <p className="text-xs text-rose-300">{rageError}</p> : null}
      {doubleSpeedError ? <p className="text-xs text-rose-300">{doubleSpeedError}</p> : null}
      {devTools}
      <span className="hidden" data-phase={phase} />
    </div>
  );
}
