import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CozyDepotCanvas from './CozyDepotCanvas';
import {
  BUILD_CATEGORIES,
  BUILDABLE_ORDER,
  BUILDINGS,
  COACH_NAMES,
  COACH_ORDER,
  COACH_TIERS,
  ERAS,
  ROUTES,
  canCoachRunRoute,
  computeStats,
  createInitialDepotState,
  expansionTileCost,
  formatMoney,
  formatTimer,
  getActiveMilestones,
  getEraInfo,
  getNextEraRequirements,
  isAdjacentToOwned,
  levelFromXp,
  loadDepotState,
  nextCoachFacing,
  previewRoute,
  routeLockReason,
  saveDepotState,
  spriteUrl,
  tileKey,
} from '../lib/cozyDepotData';
import {
  isDepotMuted,
  playCollect,
  playDispatch,
  playEraUp,
  playExpand,
  playPlace,
  playPolish,
  setDepotMuted,
} from '../lib/cozyDepotAudio';

function ThumbIcon({ itemKey, era = 1 }) {
  const def = BUILDINGS[itemKey];
  if (itemKey === 'hq') {
    const spr = getEraInfo(era).hqSprite;
    return <img src={spriteUrl(spr)} alt="" className="w-12 h-12 object-contain drop-shadow" />;
  }
  if (def?.sprite) {
    return <img src={spriteUrl(def.sprite)} alt="" className="w-12 h-12 object-contain drop-shadow" />;
  }
  if (itemKey === 'bay') {
    return (
      <div className="w-11 h-11 rounded-lg bg-slate-600 border-2 border-amber-300/90 flex items-center justify-center shadow-inner">
        <span className="text-[10px] font-black text-amber-200 tracking-wider">P</span>
      </div>
    );
  }
  if (itemKey === 'road') {
    return (
      <div className="w-11 h-11 rounded-lg bg-slate-700 border border-stone-300/80 flex items-center justify-center shadow-inner">
        <div className="w-1 h-7 border-l-2 border-dashed border-amber-100/90" />
      </div>
    );
  }
  if (itemKey === 'decor_garden') {
    return (
      <div className="w-11 h-11 rounded-lg bg-emerald-100 border border-emerald-700/30 flex items-center justify-center text-2xl shadow-inner">
        <span aria-hidden>🌷</span>
      </div>
    );
  }
  return null;
}

export function CozyDepotSandbox() {
  const [state, setState] = useState(() => loadDepotState());
  const [activeTab, setActiveTab] = useState('routes');
  const [buildCat, setBuildCat] = useState('facilities');
  const [activeTool, setActiveTool] = useState(null); // { mode: 'build', key } | { mode: 'move', id, key } | { mode: 'expand' }
  const [selected, setSelected] = useState(null); // { kind: 'placement' | 'coach', id }
  const [timeOfDay, setTimeOfDay] = useState('golden');
  const [muted, setMuted] = useState(() => isDepotMuted());
  const [simSpeed, setSimSpeed] = useState(1);
  const [showDev, setShowDev] = useState(false);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [zoomNonce, setZoomNonce] = useState(null);
  const [toast, setToast] = useState('');
  const [tickNow, setTickNow] = useState(() => Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const rootRef = useRef(null);
  const fxQueueRef = useRef([]);
  const toastTimerRef = useRef(0);

  const fsActive = isFullscreen || pseudoFullscreen;

  // Sync with native browser fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      setIsFullscreen(active);
      if (!active) setPseudoFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) {
      try {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch {
        setPseudoFullscreen(false);
      }
      return;
    }
    if (pseudoFullscreen) {
      setPseudoFullscreen(false);
      return;
    }
    const el = rootRef.current;
    if (el && (el.requestFullscreen || el.webkitRequestFullscreen)) {
      try {
        if (el.requestFullscreen) await el.requestFullscreen();
        else el.webkitRequestFullscreen();
        return;
      } catch {
        setPseudoFullscreen(true);
        return;
      }
    }
    setPseudoFullscreen(true);
  }, [pseudoFullscreen]);

  const flashToast = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2600);
  }, []);

  // Auto-save whenever state updates
  useEffect(() => {
    saveDepotState(state);
  }, [state]);

  // Rotate parked/ready coach through all 4 orientations (SE -> SW -> NW -> NE) and sync its bay
  const handleRotateCoach = useCallback((coachId) => {
    playPlace();
    setState((prev) => {
      const target = prev.coaches.find((c) => c.id === coachId);
      if (!target || (target.status !== 'idle' && target.status !== 'ready')) return prev;
      const nextFacing = nextCoachFacing(target.facing);
      return {
        ...prev,
        coaches: prev.coaches.map((c) => (c.id === coachId ? { ...c, facing: nextFacing } : c)),
        placements: prev.placements.map((p) => (
          p.id === target.bayId && p.type === 'bay' ? { ...p, facing: nextFacing } : p
        )),
      };
    });
  }, []);

  // Rotate parking bay through all 4 orientations (SE -> SW -> NW -> NE) and sync any parked coach inside
  const handleRotateBay = useCallback((bayId) => {
    playPlace();
    setState((prev) => {
      const bay = prev.placements.find((p) => p.id === bayId && p.type === 'bay');
      if (!bay) return prev;
      const nextFacing = nextCoachFacing(bay.facing);
      return {
        ...prev,
        placements: prev.placements.map((p) => (p.id === bayId ? { ...p, facing: nextFacing } : p)),
        coaches: prev.coaches.map((c) => (
          c.bayId === bayId && (c.status === 'idle' || c.status === 'ready')
            ? { ...c, facing: nextFacing }
            : c
        )),
      };
    });
  }, []);

  // Esc cancels active build/move/expand tool (or exits pseudo-fullscreen); R rotates bay tool, selected bay, or selected coach
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (activeTool || selected) {
          setActiveTool(null);
          setSelected(null);
        } else if (pseudoFullscreen) {
          setPseudoFullscreen(false);
        }
      } else if (e.key === 'r' || e.key === 'R') {
        const tag = e.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (activeTool?.key === 'bay') {
          setActiveTool((prev) => (prev ? { ...prev, facing: nextCoachFacing(prev.facing) } : prev));
          playPlace();
        } else if (selected?.kind === 'placement') {
          const p = state.placements.find((item) => item.id === selected.id);
          if (p?.type === 'bay') handleRotateBay(p.id);
        } else if (selected?.kind === 'coach') {
          handleRotateCoach(selected.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTool, selected, pseudoFullscreen, state.placements, handleRotateBay, handleRotateCoach]);

  // 250ms simulation loop for route timers & smooth transition to driving_in -> ready
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setTickNow(now);
      setState((prev) => {
        let changed = false;
        const coaches = prev.coaches.map((c) => {
          if (c.status === 'on_route' && c.routeEndsAt) {
            const delta = simSpeed > 1 ? 250 * (simSpeed - 1) : 0;
            const nextEnds = c.routeEndsAt - delta;
            if (now >= nextEnds) {
              changed = true;
              return { ...c, status: 'driving_in', routeEndsAt: now };
            }
            if (delta > 0) {
              changed = true;
              return { ...c, routeEndsAt: nextEnds };
            }
          }
          return c;
        });
        return changed ? { ...prev, coaches } : prev;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [simSpeed]);

  const stats = useMemo(() => computeStats(state), [state]);
  const lvl = useMemo(() => levelFromXp(state.xp), [state.xp]);
  const nextEraReq = useMemo(() => getNextEraRequirements(state), [state]);
  const milestones = useMemo(() => getActiveMilestones(state), [state]);
  const expandCost = useMemo(() => expansionTileCost(state.stats.tilesExpanded), [state.stats.tilesExpanded]);

  const readyCoaches = useMemo(() => state.coaches.filter((c) => c.status === 'ready'), [state.coaches]);
  const idleCoaches = useMemo(() => state.coaches.filter((c) => c.status === 'idle'), [state.coaches]);
  const activeRouteCoaches = useMemo(
    () => state.coaches.filter((c) => c.status === 'on_route' || c.status === 'driving_out' || c.status === 'driving_in'),
    [state.coaches],
  );
  const bayById = useMemo(() => {
    const map = new Map();
    for (const p of state.placements) {
      if (p.type === 'bay') map.set(p.id, p);
    }
    return map;
  }, [state.placements]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setDepotMuted(next);
  };

  const handleCoachAnimDone = useCallback((coachId, kind) => {
    setState((prev) => ({
      ...prev,
      coaches: prev.coaches.map((c) => {
        if (c.id !== coachId) return c;
        if (kind === 'out' && c.status === 'driving_out') {
          return { ...c, status: 'on_route' };
        }
        if (kind === 'in' && c.status === 'driving_in') {
          return { ...c, status: 'ready' };
        }
        return c;
      }),
    }));
  }, []);

  const handleCollectCoach = useCallback((coachId) => {
    let earned = 0;
    let xpGain = 0;
    let fxPos = { x: 4.5, y: 4.5 };
    setState((prev) => {
      const target = prev.coaches.find((c) => c.id === coachId && c.status === 'ready');
      if (!target) return prev;
      earned = Number(target.pendingFare) || 0;
      xpGain = Number(target.pendingXp) || 0;
      const bay = prev.placements.find((p) => p.id === target.bayId);
      if (bay) fxPos = { x: bay.x, y: bay.y };
      return {
        ...prev,
        money: prev.money + earned,
        xp: prev.xp + xpGain,
        coaches: prev.coaches.map((c) => (
          c.id === coachId
            ? {
              ...c,
              status: 'idle',
              routeId: null,
              routeEndsAt: null,
              routeDurationMs: 0,
              pendingFare: 0,
              pendingXp: 0,
              polished: false,
              trips: (c.trips || 0) + 1,
            }
            : c
        )),
        stats: {
          ...prev.stats,
          routesCompleted: prev.stats.routesCompleted + 1,
          totalEarned: prev.stats.totalEarned + earned,
        },
      };
    });
    if (earned > 0) {
      playCollect();
      fxQueueRef.current.push({
        type: 'collect',
        x: fxPos.x,
        y: fxPos.y,
        text: `+${formatMoney(earned)} · +${xpGain} XP`,
        color: '#fef08a',
      });
    }
  }, []);

  const handleCollectAll = () => {
    const readyIds = state.coaches.filter((c) => c.status === 'ready').map((c) => c.id);
    if (!readyIds.length) return;
    let totalFare = 0;
    let totalXp = 0;
    setState((prev) => {
      const nextCoaches = prev.coaches.map((c) => {
        if (c.status !== 'ready') return c;
        const bay = prev.placements.find((p) => p.id === c.bayId);
        totalFare += Number(c.pendingFare) || 0;
        totalXp += Number(c.pendingXp) || 0;
        fxQueueRef.current.push({
          type: 'collect',
          x: bay?.x ?? 4.5,
          y: bay?.y ?? 4.5,
          text: `+${formatMoney(c.pendingFare)}`,
          color: '#fef08a',
        });
        return {
          ...c,
          status: 'idle',
          routeId: null,
          routeEndsAt: null,
          routeDurationMs: 0,
          pendingFare: 0,
          pendingXp: 0,
          polished: false,
          trips: (c.trips || 0) + 1,
        };
      });
      return {
        ...prev,
        money: prev.money + totalFare,
        xp: prev.xp + totalXp,
        coaches: nextCoaches,
        stats: {
          ...prev.stats,
          routesCompleted: prev.stats.routesCompleted + readyIds.length,
          totalEarned: prev.stats.totalEarned + totalFare,
        },
      };
    });
    if (totalFare > 0) {
      playCollect();
      flashToast(`Collected ${formatMoney(totalFare)} & ${totalXp} XP from ${readyIds.length} coach${readyIds.length === 1 ? '' : 'es'}!`);
    }
  };

  const handleDispatch = (routeId, preferredCoachId = null) => {
    const route = ROUTES.find((r) => r.id === routeId);
    if (!route) return;
    const lock = routeLockReason(route, state);
    if (lock) {
      flashToast(lock);
      return;
    }
    const candidate = preferredCoachId
      ? state.coaches.find((c) => c.id === preferredCoachId && canCoachRunRoute(c, route))
      : state.coaches.find((c) => canCoachRunRoute(c, route));
    if (!candidate) {
      flashToast('No eligible idle coach ready — wait or buy another.');
      return;
    }
    const prevInfo = previewRoute(route, candidate, state);
    const durMs = prevInfo.durationSec * 1000;
    const now = Date.now();
    playDispatch();
    setState((prev) => ({
      ...prev,
      coaches: prev.coaches.map((c) => (
        c.id === candidate.id
          ? {
            ...c,
            status: 'driving_out',
            routeId: route.id,
            routeDurationMs: durMs,
            routeEndsAt: now + durMs,
            pendingFare: prevInfo.fare,
            pendingXp: prevInfo.xp,
          }
          : c
      )),
    }));
    const bay = bayById.get(candidate.bayId);
    fxQueueRef.current.push({
      type: 'dispatch',
      x: bay?.x ?? 4.5,
      y: bay?.y ?? 4.5,
      text: `${candidate.name} departing!`,
      color: '#fde68a',
    });
    flashToast(`${candidate.name} departed on ${route.shortName} (${formatMoney(prevInfo.fare)})`);
  };

  const handleTileClick = (x, y) => {
    const tk = tileKey(x, y);
    const ownedSet = new Set(state.ownedTiles);

    // Meadow expansion (works both in Expand mode and by clicking adjacent unowned tile directly!)
    if (!ownedSet.has(tk)) {
      if (!isAdjacentToOwned(ownedSet, x, y)) return;
      const cost = expansionTileCost(state.stats.tilesExpanded);
      if (state.money < cost) {
        flashToast(`Need ${formatMoney(cost)} to expand onto this meadow tile.`);
        return;
      }
      playExpand();
      setState((prev) => ({
        ...prev,
        money: prev.money - cost,
        ownedTiles: [...prev.ownedTiles, tk],
        stats: {
          ...prev.stats,
          tilesExpanded: prev.stats.tilesExpanded + 1,
        },
      }));
      fxQueueRef.current.push({
        type: 'collect',
        x,
        y,
        text: 'Land Claimed!',
        color: '#bbf7d0',
      });
      return;
    }

    if (!activeTool) {
      setSelected(null);
      return;
    }

    if (activeTool.mode === 'move') {
      const moving = state.placements.find((p) => p.id === activeTool.id);
      if (!moving) {
        setActiveTool(null);
        return;
      }
      const occupied = state.placements.find((p) => p.x === x && p.y === y && p.id !== moving.id);
      if (occupied) {
        flashToast('That yard tile is already occupied.');
        return;
      }
      playPlace();
      setState((prev) => ({
        ...prev,
        placements: prev.placements.map((p) => (
          p.id === moving.id
            ? {
              ...p,
              x,
              y,
              ...(p.type === 'bay' ? { facing: activeTool.facing || p.facing || 'SE' } : {}),
              placedAt: Date.now(),
            }
            : p
        )),
        coaches: moving.type === 'bay'
          ? prev.coaches.map((c) => (
            c.bayId === moving.id && (c.status === 'idle' || c.status === 'ready')
              ? { ...c, facing: activeTool.facing || moving.facing || 'SE' }
              : c
          ))
          : prev.coaches,
      }));
      setActiveTool(null);
      setSelected({ kind: 'placement', id: moving.id });
      return;
    }

    if (activeTool.mode === 'build') {
      const def = BUILDINGS[activeTool.key];
      if (!def) return;
      const occupied = state.placements.find((p) => p.x === x && p.y === y);
      if (occupied) {
        flashToast('Tile already occupied — choose an open yard tile.');
        return;
      }
      if (state.era < def.era) {
        flashToast(`Unlocks in Era ${getEraInfo(def.era).roman}.`);
        return;
      }
      if (state.money < def.cost) {
        flashToast(`Need ${formatMoney(def.cost)} to build ${def.name}.`);
        return;
      }
      playPlace();
      const newId = `${activeTool.key}_${state.nextId}`;
      setState((prev) => ({
        ...prev,
        money: prev.money - def.cost,
        nextId: prev.nextId + 1,
        placements: [
          ...prev.placements,
          {
            id: newId,
            type: activeTool.key,
            x,
            y,
            ...(activeTool.key === 'bay' ? { facing: activeTool.facing || 'SE' } : {}),
            placedAt: Date.now(),
          },
        ],
      }));
      fxQueueRef.current.push({
        type: 'place',
        x,
        y,
        text: def.badge || def.name,
        color: '#fef3c7',
      });
      // Keep roads/trees/bays active for cozy multi-placement!
      if (!['road', 'tree_oak', 'tree_autumn', 'decor_garden', 'bay'].includes(activeTool.key)) {
        setActiveTool(null);
      }
    }
  };

  const handleBuyCoach = (tierId) => {
    const tier = COACH_TIERS[tierId];
    if (!tier) return;
    if (state.era < tier.era) {
      flashToast(`Unlocks in Era ${getEraInfo(tier.era).roman}.`);
      return;
    }
    const usedBays = new Set(state.coaches.map((c) => c.bayId));
    const freeBay = state.placements.find((p) => p.type === 'bay' && !usedBays.has(p.id));
    if (!freeBay) {
      flashToast('Build another Parking Bay in the Build tab first!');
      return;
    }
    if (state.money < tier.cost) {
      flashToast(`Need ${formatMoney(tier.cost)} to buy ${tier.shortName}.`);
      return;
    }
    const usedNames = new Set(state.coaches.map((c) => c.name));
    const name = COACH_NAMES.find((n) => !usedNames.has(n)) || `Lion #${state.coaches.length + 1}`;
    playCollect();
    setState((prev) => ({
      ...prev,
      money: prev.money - tier.cost,
      nextId: prev.nextId + 1,
      coaches: [
        ...prev.coaches,
        {
          id: `coach_${prev.nextId}`,
          name,
          tierId,
          bayId: freeBay.id,
          facing: freeBay.facing || 'SE',
          status: 'idle',
          routeId: null,
          routeEndsAt: null,
          routeDurationMs: 0,
          pendingFare: 0,
          pendingXp: 0,
          polished: false,
          trips: 0,
        },
      ],
    }));
    fxQueueRef.current.push({
      type: 'collect',
      x: freeBay.x,
      y: freeBay.y,
      text: `Welcome ${name}!`,
      color: '#fde68a',
    });
    flashToast(`${name} (${tier.shortName}) parked in your yard!`);
  };

  const handlePolishCoach = (coachId) => {
    const cost = 20;
    const coach = state.coaches.find((c) => c.id === coachId);
    if (!coach || coach.polished) return;
    if (state.money < cost) {
      flashToast('Need £20 to polish this coach.');
      return;
    }
    playPolish();
    setState((prev) => ({
      ...prev,
      money: prev.money - cost,
      coaches: prev.coaches.map((c) => (c.id === coachId ? { ...c, polished: true } : c)),
    }));
    const bay = bayById.get(coach.bayId);
    fxQueueRef.current.push({
      type: 'collect',
      x: bay?.x ?? 4.5,
      y: bay?.y ?? 4.5,
      text: 'Sparkling! +10%',
      color: '#bae6fd',
    });
  };

  const handleSellPlacement = (placementId) => {
    const target = state.placements.find((p) => p.id === placementId);
    if (!target) return;
    const def = BUILDINGS[target.type];
    if (!def?.removable) return;
    if (target.type === 'bay' && state.coaches.some((c) => c.bayId === target.id)) {
      flashToast('Move or finish the coach in this bay before removing it.');
      return;
    }
    const refund = Math.round((def.cost || 0) * 0.7);
    playPlace();
    setState((prev) => ({
      ...prev,
      money: prev.money + refund,
      placements: prev.placements.filter((p) => p.id !== placementId),
    }));
    setSelected(null);
    flashToast(`Removed ${def.name} (+${formatMoney(refund)} refund)`);
  };

  const handleClaimMilestone = (m) => {
    playCollect();
    setState((prev) => ({
      ...prev,
      money: prev.money + m.reward,
      xp: prev.xp + 25,
      claimedMilestones: [...(prev.claimedMilestones || []), m.id],
    }));
    fxQueueRef.current.push({
      type: 'collect',
      x: 4,
      y: 4,
      text: `Milestone! +${formatMoney(m.reward)}`,
      color: '#fef08a',
    });
    flashToast(`Claimed "${m.title}" (+${formatMoney(m.reward)})`);
  };

  const handleAdvanceEra = () => {
    if (!nextEraReq || !nextEraReq.canAdvance) return;
    const next = nextEraReq.nextEra;
    playEraUp();
    setState((prev) => ({
      ...prev,
      era: next.id,
      money: prev.money - next.fee,
      xp: prev.xp + 120,
    }));
    fxQueueRef.current.push({
      type: 'era',
      x: 4,
      y: 4,
      text: `ERA ${next.roman}: ${next.name}!`,
      color: '#fef08a',
    });
    flashToast(`Welcome to Era ${next.roman} — ${next.name}!`);
  };

  const handleReset = () => {
    const fresh = createInitialDepotState();
    setState(fresh);
    setSelected(null);
    setActiveTool(null);
    setRecenterNonce((n) => n + 1);
    flashToast('Yard reset to starter village depot.');
  };

  const selectedPlacement = selected?.kind === 'placement'
    ? state.placements.find((p) => p.id === selected.id)
    : null;
  const selectedCoach = selected?.kind === 'coach'
    ? state.coaches.find((c) => c.id === selected.id)
    : null;
  const totalReadyFare = readyCoaches.reduce((acc, c) => acc + (Number(c.pendingFare) || 0), 0);

  return (
    <div
      ref={rootRef}
      className={`overflow-hidden bg-[#f7f0e2] text-[#2f2218] ${
        fsActive
          ? `${pseudoFullscreen ? 'fixed inset-0 z-50' : ''} flex flex-col h-screen w-screen rounded-none border-0`
          : 'w-full rounded-2xl border border-[#5c4028]/45 shadow-[0_24px_60px_rgba(20,14,8,0.35)]'
      }`}
    >
      {/* Warm Storybook Top HUD Bar */}
      <header className="shrink-0 px-4 py-2.5 bg-gradient-to-r from-[#3c2618] via-[#4a2f1e] to-[#3c2618] text-[#fbf5e8] flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#c8963e]/70">
        {/* Era Crest + Title + Level */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#b91c1c] to-[#7f1d1d] border-2 border-[#f3c669] flex flex-col items-center justify-center shrink-0 shadow-md">
            <span className="text-[7px] font-bold uppercase tracking-widest text-amber-200 leading-none">ERA</span>
            <span className="text-base font-black text-amber-100 leading-none mt-0.5">{stats.eraInfo.roman}</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-black tracking-tight text-amber-50 truncate">
                Country Lion Depot
              </h2>
              <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-400/20 text-amber-200 border border-amber-300/35">
                {stats.eraInfo.name}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[10px] font-extrabold text-amber-300 tabular-nums">Lv {lvl.level}</span>
              <div className="w-24 sm:w-32 h-1.5 rounded-full bg-black/35 overflow-hidden border border-amber-200/20">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-yellow-200 transition-all duration-300"
                  style={{ width: `${Math.round(lvl.progress * 100)}%` }}
                />
              </div>
              <span className="text-[9px] text-amber-100/70 tabular-nums hidden sm:inline">
                {lvl.xpIntoLevel}/{lvl.xpNeeded} XP
              </span>
            </div>
          </div>
        </div>

        {/* Core Economy Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1 rounded-xl bg-black/25 border border-amber-300/35 flex items-center gap-1.5">
            <span className="text-xs" aria-hidden>💷</span>
            <span className="text-sm font-black text-amber-200 tabular-nums">{formatMoney(state.money)}</span>
          </div>
          <div
            className="px-2.5 py-1 rounded-xl bg-black/25 border border-amber-200/20 flex items-center gap-1.5 text-xs font-bold"
            title="Coaches parked / Parking bays built"
          >
            <span aria-hidden>🚌</span>
            <span className="tabular-nums">{stats.fleetCount}/{stats.bayCount}</span>
          </div>
          <div
            className="px-2.5 py-1 rounded-xl bg-black/25 border border-emerald-300/30 flex items-center gap-1.5 text-xs font-bold text-emerald-200"
            title="Depot Charm raises passenger tips (+5% per 10 Charm, max +40%)"
          >
            <span aria-hidden>★</span>
            <span className="tabular-nums">{stats.charm}</span>
            {stats.charmTipPct > 0 && (
              <span className="text-[10px] text-emerald-300/90">+{stats.charmTipPct}%</span>
            )}
          </div>
        </div>

        {/* Ambience, Audio, Camera & Dev Tools */}
        <div className="flex items-center gap-1.5">
          <div className="hidden md:flex items-center rounded-lg bg-black/25 p-0.5 border border-white/10 text-[10px] font-bold">
            {[
              { id: 'morning', label: '☀️' },
              { id: 'golden', label: '🌤' },
              { id: 'dusk', label: '🌙' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTimeOfDay(t.id)}
                title={`Lighting: ${t.id}`}
                className={`px-2 py-1 rounded-md transition ${
                  timeOfDay === t.id ? 'bg-amber-400/90 text-stone-900' : 'text-amber-100/75 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="px-2 py-1.5 rounded-lg bg-black/25 hover:bg-black/40 border border-white/10 text-xs"
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            type="button"
            onClick={() => setZoomNonce((prev) => ({ delta: -0.18, seq: (prev?.seq || 0) + 1 }))}
            title="Zoom out"
            className="px-2 py-1.5 rounded-lg bg-black/25 hover:bg-black/40 border border-white/10 text-xs font-black leading-none"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setZoomNonce((prev) => ({ delta: 0.18, seq: (prev?.seq || 0) + 1 }))}
            title="Zoom in"
            className="px-2 py-1.5 rounded-lg bg-black/25 hover:bg-black/40 border border-white/10 text-xs font-black leading-none"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setRecenterNonce((n) => n + 1)}
            title="Recenter yard"
            className="px-2 py-1.5 rounded-lg bg-black/25 hover:bg-black/40 border border-white/10 text-xs"
          >
            ⌖
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            title={fsActive ? 'Exit fullscreen' : 'Fullscreen'}
            aria-label={fsActive ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="px-2 py-1.5 rounded-lg bg-black/25 hover:bg-black/40 border border-white/10 text-xs font-bold leading-none"
          >
            {fsActive ? '⤡' : '⛶'}
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowDev((v) => !v)}
              className="px-2 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/35 text-[10px] font-bold uppercase tracking-wider text-amber-200"
            >
              Test
            </button>
            {showDev && (
              <div className="absolute right-0 top-10 z-40 w-48 rounded-xl bg-[#2f1e14] border border-amber-300/40 shadow-2xl p-2.5 space-y-2 text-xs text-amber-50">
                <p className="text-[9px] font-bold uppercase tracking-widest text-amber-300/80">Sandbox Playtest</p>
                <button
                  type="button"
                  onClick={() => setSimSpeed((s) => (s === 1 ? 3 : 1))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/30 hover:bg-black/45 text-left font-bold flex justify-between"
                >
                  <span>Route Speed</span>
                  <span className="text-amber-300">{simSpeed}×</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playCollect();
                    setState((prev) => ({ ...prev, money: prev.money + 500 }));
                    flashToast('Sandbox grant: +£500');
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-emerald-700/70 hover:bg-emerald-600/80 font-bold"
                >
                  + £500 Grant
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleReset();
                    setShowDev(false);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-rose-900/70 hover:bg-rose-800/80 font-bold"
                >
                  Reset Yard
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main 60fps Isometric Diorama Canvas Stage */}
      <div
        className={`relative w-full bg-[#8ac067] overflow-hidden ${
          fsActive ? 'flex-1 min-h-0' : 'h-[540px] sm:h-[600px] lg:h-[640px]'
        }`}
      >
        <CozyDepotCanvas
          state={state}
          activeTool={activeTool}
          selectedId={selected?.id || null}
          timeOfDay={timeOfDay}
          simSpeed={simSpeed}
          recenterNonce={recenterNonce}
          zoomNonce={zoomNonce}
          fxQueueRef={fxQueueRef}
          onTileClick={handleTileClick}
          onCollectCoach={handleCollectCoach}
          onSelectPlacement={(id) => {
            setActiveTool(null);
            setSelected({ kind: 'placement', id });
          }}
          onSelectCoach={(id) => {
            setActiveTool(null);
            setSelected({ kind: 'coach', id });
          }}
          onCoachAnimDone={handleCoachAnimDone}
        />

        {/* Subtle Top-Left Quick Action Pills */}
        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2 pointer-events-none">
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              setActiveTool((prev) => (prev?.mode === 'expand' ? null : { mode: 'expand' }));
            }}
            className={`pointer-events-auto px-3 py-1.5 rounded-full text-xs font-extrabold shadow-lg border transition ${
              activeTool?.mode === 'expand'
                ? 'bg-amber-400 text-stone-900 border-amber-700'
                : 'bg-[#fbf5e8]/95 hover:bg-white text-[#3c2618] border-[#c8963e]/70'
            }`}
          >
            🌿 Expand Yard · {formatMoney(expandCost)}
          </button>

          {readyCoaches.length > 0 && (
            <button
              type="button"
              onClick={handleCollectAll}
              className="pointer-events-auto px-3.5 py-1.5 rounded-full text-xs font-black shadow-lg bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-stone-950 border-2 border-amber-700/60 animate-bounce"
            >
              💰 Collect All ({readyCoaches.length}) · {formatMoney(totalReadyFare)}
            </button>
          )}
        </div>

        {/* Active Tool Banner */}
        {activeTool && (
          <div className="absolute top-3 right-3 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#3c2618]/92 text-amber-50 border border-amber-300/60 shadow-xl text-xs font-bold">
            <span>
              {activeTool.mode === 'expand' && 'Click a highlighted meadow tile to expand'}
              {activeTool.mode === 'move' && `Move ${BUILDINGS[activeTool.key]?.name || 'item'} · click an open yard tile`}
              {activeTool.mode === 'build' && `Place ${BUILDINGS[activeTool.key]?.name || activeTool.key} · click an open yard tile`}
            </span>
            {activeTool.key === 'bay' && (
              <button
                type="button"
                onClick={() => {
                  playPlace();
                  setActiveTool((prev) => (prev ? { ...prev, facing: nextCoachFacing(prev.facing) } : prev));
                }}
                title="Rotate parking bay (R)"
                className="px-2 py-0.5 rounded-full bg-amber-400/25 hover:bg-amber-400/40 text-amber-200 border border-amber-300/40 text-[10px] font-black"
              >
                ↻ {activeTool.facing || 'SE'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-black"
            >
              Esc
            </button>
          </div>
        )}

        {/* Toast feedback pill */}
        {toast && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-[#3c2618]/92 text-amber-100 border border-amber-300/55 shadow-xl text-xs font-bold pointer-events-none">
            {toast}
          </div>
        )}

        {/* Contextual Floating Inspector for clicked Building / Bay */}
        {selectedPlacement && !activeTool && (() => {
          const def = BUILDINGS[selectedPlacement.type];
          if (!def) return null;
          return (
            <div className="absolute bottom-3 right-3 w-72 rounded-2xl bg-[#fbf5e8]/96 backdrop-blur-sm border-2 border-[#c8963e]/70 shadow-2xl p-3.5 text-[#2f2218]">
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 rounded-xl bg-[#efe5d0] border border-[#c8963e]/40 flex items-center justify-center shrink-0">
                  <ThumbIcon itemKey={selectedPlacement.type} era={state.era} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-black leading-tight">{def.name}</h3>
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="text-xs font-bold text-stone-500 hover:text-stone-900"
                    >
                      ✕
                    </button>
                  </div>
                  {def.badge && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-emerald-700/12 text-emerald-800 border border-emerald-700/25 text-[10px] font-extrabold">
                      {def.badge}
                    </span>
                  )}
                  <p className="text-[11px] text-stone-600 mt-1 leading-snug">{def.blurb}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-3 pt-2.5 border-t border-stone-300/70">
                {selectedPlacement.type === 'bay' && (
                  <button
                    type="button"
                    onClick={() => handleRotateBay(selectedPlacement.id)}
                    title="Rotate parking bay (R) — SE / SW / NW / NE"
                    className="px-2.5 py-1.5 rounded-lg bg-[#efe5d0] hover:bg-[#e5d5b6] text-[#3c2618] border border-[#d4be96] text-xs font-bold transition"
                  >
                    ↻ {selectedPlacement.facing || 'SE'}
                  </button>
                )}
                {def.movable && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTool({
                        mode: 'move',
                        id: selectedPlacement.id,
                        key: selectedPlacement.type,
                        ...(selectedPlacement.type === 'bay' ? { facing: selectedPlacement.facing || 'SE' } : {}),
                      });
                      setSelected(null);
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-[#4a2f1e] hover:bg-[#3c2618] text-amber-100 text-xs font-bold transition"
                  >
                    Move
                  </button>
                )}
                {def.removable && (
                  <button
                    type="button"
                    onClick={() => handleSellPlacement(selectedPlacement.id)}
                    className="flex-1 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 text-xs font-bold transition"
                  >
                    Sell (+{formatMoney(Math.round((def.cost || 0) * 0.7))})
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {/* Contextual Floating Inspector for clicked Coach */}
        {selectedCoach && !activeTool && (() => {
          const tier = COACH_TIERS[selectedCoach.tierId] || COACH_TIERS.classic;
          const remSec = selectedCoach.routeEndsAt ? Math.max(0, (selectedCoach.routeEndsAt - tickNow) / 1000) : 0;
          const activeRoute = selectedCoach.routeId ? ROUTES.find((r) => r.id === selectedCoach.routeId) : null;
          return (
            <div className="absolute bottom-3 right-3 w-76 rounded-2xl bg-[#fbf5e8]/96 backdrop-blur-sm border-2 border-[#c8963e]/70 shadow-2xl p-3.5 text-[#2f2218]">
              <div className="flex items-start gap-3">
                <div className="w-16 h-14 rounded-xl bg-[#efe5d0] border border-[#c8963e]/40 flex items-center justify-center shrink-0">
                  <img src={spriteUrl(tier.sprite)} alt="" className="w-14 h-12 object-contain" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black leading-tight">{selectedCoach.name}</h3>
                      <p className="text-[11px] font-semibold text-stone-600">{tier.name}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      className="text-xs font-bold text-stone-500 hover:text-stone-900"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                      {selectedCoach.status === 'idle'
                        ? 'Ready in Bay'
                        : selectedCoach.status === 'ready'
                          ? `Collect ${formatMoney(selectedCoach.pendingFare)}`
                          : `${activeRoute?.shortName || 'On route'} · ${formatTimer(remSec)}`}
                    </span>
                    {selectedCoach.polished && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-300 text-[10px] font-bold">
                        ✨ +10%
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-3 pt-2.5 border-t border-stone-300/70">
                {selectedCoach.status === 'ready' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        handleCollectCoach(selectedCoach.id);
                        setSelected(null);
                      }}
                      className="flex-1 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-black"
                    >
                      Collect {formatMoney(selectedCoach.pendingFare)}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRotateCoach(selectedCoach.id)}
                      title="Rotate coach (R) — SE / SW / NW / NE"
                      className="px-2.5 py-1.5 rounded-lg bg-[#efe5d0] hover:bg-[#e5d5b6] text-[#3c2618] border border-[#d4be96] text-xs font-bold"
                    >
                      ↻ {selectedCoach.facing || 'SE'}
                    </button>
                  </>
                ) : selectedCoach.status === 'idle' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveTab('routes')}
                      className="flex-1 py-1.5 rounded-lg bg-[#991b1b] hover:bg-[#7f1d1d] text-amber-50 text-xs font-bold"
                    >
                      Send on Route
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRotateCoach(selectedCoach.id)}
                      title="Rotate coach (R) — SE / SW / NW / NE"
                      className="px-2.5 py-1.5 rounded-lg bg-[#efe5d0] hover:bg-[#e5d5b6] text-[#3c2618] border border-[#d4be96] text-xs font-bold"
                    >
                      ↻ {selectedCoach.facing || 'SE'}
                    </button>
                    {!selectedCoach.polished && (
                      <button
                        type="button"
                        onClick={() => handlePolishCoach(selectedCoach.id)}
                        className="px-3 py-1.5 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 border border-sky-300 text-xs font-bold"
                      >
                        ✨ Polish £20
                      </button>
                    )}
                  </>
                ) : (
                  <span className="text-[11px] font-semibold text-stone-500">Returns in {formatTimer(remSec)}</span>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Clean 4-Tab Bottom Dock */}
      <section className={`shrink-0 bg-[#f7f0e2] border-t-2 border-[#c8963e]/60 ${fsActive ? 'max-h-[34vh] overflow-y-auto' : ''}`}>
        <div className="px-3 sm:px-4 pt-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#d9c9ab]">
          <nav className="flex gap-1 overflow-x-auto">
            {[
              { id: 'routes', label: `Routes`, badge: readyCoaches.length || null },
              { id: 'build', label: 'Build' },
              { id: 'fleet', label: `Fleet (${stats.fleetCount}/${stats.bayCount})` },
              {
                id: 'era',
                label: 'Era & Goals',
                badge: (nextEraReq?.canAdvance || milestones.some((m) => m.done)) ? '!' : null,
              },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`relative px-4 py-2 rounded-t-xl text-xs sm:text-sm font-extrabold transition flex items-center gap-1.5 ${
                  activeTab === t.id
                    ? 'bg-[#fffaf0] text-[#3c2618] border border-b-0 border-[#d9c9ab]'
                    : 'text-[#6e523a] hover:text-[#3c2618]'
                }`}
              >
                <span>{t.label}</span>
                {t.badge && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-[#b91c1c] text-amber-50 leading-none">
                    {t.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="hidden sm:flex items-center gap-3 pb-1.5 text-[11px] font-bold text-[#6e523a]">
            <span>Trips: {state.stats.routesCompleted}</span>
            {stats.totalTimeReduction > 0 && (
              <span className="text-emerald-800">-{Math.round(stats.totalTimeReduction * 100)}% Route Time</span>
            )}
            {stats.facilityFareBonus > 0 && (
              <span className="text-amber-800">+{Math.round(stats.facilityFareBonus * 100)}% Facility Fares</span>
            )}
          </div>
        </div>

        <div className="p-3 sm:p-4 bg-[#fffaf0] min-h-[178px]">
          {/* ROUTES TAB */}
          {activeTab === 'routes' && (
            <div className="space-y-3">
              {activeRouteCoaches.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-[#e8dac0]">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#6e523a]">Active</span>
                  {activeRouteCoaches.map((c) => {
                    const r = ROUTES.find((rt) => rt.id === c.routeId);
                    const rem = c.routeEndsAt ? Math.max(0, (c.routeEndsAt - tickNow) / 1000) : 0;
                    const pct = c.routeDurationMs > 0
                      ? Math.max(0, Math.min(100, Math.round((1 - (rem * 1000) / c.routeDurationMs) * 100)))
                      : 0;
                    return (
                      <div key={c.id} className="px-3 py-1 rounded-full bg-[#f3e8d2] border border-[#d4be96] flex items-center gap-2 text-xs">
                        <span className="font-extrabold text-[#3c2618]">{c.name}</span>
                        <span className="text-stone-600">{r?.shortName}</span>
                        <div className="w-14 h-1.5 rounded-full bg-stone-300 overflow-hidden">
                          <div className="h-full bg-amber-600 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="font-mono font-bold text-[#78350f] tabular-nums">{formatTimer(rem)}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {ROUTES.map((route) => {
                  const lock = routeLockReason(route, state);
                  const bestCoach = idleCoaches
                    .filter((c) => canCoachRunRoute(c, route))
                    .sort((a, b) => (COACH_TIERS[b.tierId]?.tier || 1) - (COACH_TIERS[a.tierId]?.tier || 1))[0]
                    || state.coaches.find((c) => (COACH_TIERS[c.tierId]?.tier || 1) >= route.minTier)
                    || state.coaches[0];
                  const prevInfo = previewRoute(route, bestCoach, state);
                  const canGo = !lock && idleCoaches.some((c) => canCoachRunRoute(c, route));
                  return (
                    <div
                      key={route.id}
                      className={`rounded-xl p-3 border transition flex flex-col justify-between gap-2 ${
                        lock
                          ? 'bg-stone-100/80 border-stone-300/80 opacity-70'
                          : 'bg-[#fdf8ee] border-[#dcc7a2] hover:border-[#b91c1c]/45 shadow-sm'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-black text-[#2f2218] leading-tight">{route.name}</h3>
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-black text-white shrink-0"
                            style={{ backgroundColor: route.accent }}
                          >
                            {formatTimer(prevInfo.durationSec)}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 mt-1 leading-snug">{route.description}</p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#eadcc2]">
                        <div className="text-xs">
                          <span className="font-black text-emerald-800">{formatMoney(prevInfo.fare)}</span>
                          <span className="text-[10px] font-bold text-stone-500 ml-1.5">+{prevInfo.xp} XP</span>
                        </div>
                        {lock ? (
                          <span className="text-[10px] font-extrabold text-stone-600">{lock}</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canGo}
                            onClick={() => handleDispatch(route.id, bestCoach?.id)}
                            className={`px-3 py-1 rounded-lg text-xs font-black transition ${
                              canGo
                                ? 'bg-[#991b1b] hover:bg-[#7f1d1d] text-amber-50 shadow-sm'
                                : 'bg-stone-300 text-stone-500 cursor-not-allowed'
                            }`}
                          >
                            {canGo ? 'Dispatch' : 'Busy'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* BUILD TAB */}
          {activeTab === 'build' && (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5">
                {BUILD_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setBuildCat(cat.id)}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold transition ${
                      buildCat === cat.id
                        ? 'bg-[#3c2618] text-amber-100'
                        : 'bg-[#efe5d0] text-[#5c4028] hover:bg-[#e5d5b6]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {BUILDABLE_ORDER.map((k) => BUILDINGS[k])
                  .filter((def) => def.category === buildCat)
                  .map((def) => {
                    const locked = state.era < def.era;
                    const cantAfford = state.money < def.cost;
                    const selectedTool = activeTool?.mode === 'build' && activeTool.key === def.key;
                    return (
                      <button
                        key={def.key}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          if (locked) return;
                          setSelected(null);
                          setActiveTool(
                            selectedTool
                              ? null
                              : {
                                mode: 'build',
                                key: def.key,
                                ...(def.key === 'bay' ? { facing: 'SE' } : {}),
                              },
                          );
                        }}
                        className={`text-left rounded-xl p-2.5 border transition flex items-start gap-2.5 ${
                          selectedTool
                            ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/35'
                            : locked
                              ? 'bg-stone-100 border-stone-300 opacity-60 cursor-not-allowed'
                              : 'bg-[#fdf8ee] border-[#dcc7a2] hover:border-[#b91c1c]/50 shadow-sm'
                        }`}
                      >
                        <div className="w-14 h-14 rounded-lg bg-[#f1e6d0] border border-[#d6c09a] flex items-center justify-center shrink-0">
                          <ThumbIcon itemKey={def.key} era={state.era} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1">
                            <p className="text-xs font-black text-[#2f2218] leading-tight">{def.name}</p>
                          </div>
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-emerald-700/12 text-emerald-800 text-[9px] font-extrabold">
                            {def.badge}
                          </span>
                          <p className={`text-xs font-black mt-1 ${locked ? 'text-stone-500' : (cantAfford ? 'text-rose-700' : 'text-[#78350f]')}`}>
                            {locked ? `Era ${getEraInfo(def.era).roman}` : formatMoney(def.cost)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* FLEET TAB */}
          {activeTab === 'fleet' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-[#6e523a]">Buy Coaches</p>
                <div className="space-y-2">
                  {COACH_ORDER.map((tid) => {
                    const tier = COACH_TIERS[tid];
                    const locked = state.era < tier.era;
                    const noBay = stats.fleetCount >= stats.bayCount;
                    const cantAfford = state.money < tier.cost;
                    return (
                      <div
                        key={tid}
                        className={`rounded-xl p-2.5 border flex items-center gap-3 ${
                          locked ? 'bg-stone-100 border-stone-300 opacity-65' : 'bg-[#fdf8ee] border-[#dcc7a2]'
                        }`}
                      >
                        <div className="w-16 h-12 rounded-lg bg-[#efe5d0] border border-[#d6c09a] flex items-center justify-center shrink-0">
                          <img src={spriteUrl(tier.sprite)} alt="" className="w-14 h-10 object-contain" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-[#2f2218]">{tier.name}</p>
                          <p className="text-[10px] text-stone-600">{tier.fareMult}× Fare · {tier.speedMult}× Speed</p>
                        </div>
                        <button
                          type="button"
                          disabled={locked || noBay || cantAfford}
                          onClick={() => handleBuyCoach(tid)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black shrink-0 transition ${
                            locked || noBay || cantAfford
                              ? 'bg-stone-300 text-stone-500 cursor-not-allowed'
                              : 'bg-[#991b1b] hover:bg-[#7f1d1d] text-amber-50'
                          }`}
                        >
                          {locked ? `Era ${getEraInfo(tier.era).roman}` : (noBay ? 'Need Bay' : formatMoney(tier.cost))}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-[#6e523a]">
                  Your Coaches ({stats.fleetCount}/{stats.bayCount})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[196px] overflow-y-auto pr-1">
                  {state.coaches.map((c) => {
                    const tier = COACH_TIERS[c.tierId] || COACH_TIERS.classic;
                    const rem = c.routeEndsAt ? Math.max(0, (c.routeEndsAt - tickNow) / 1000) : 0;
                    return (
                      <div key={c.id} className="rounded-xl p-2.5 bg-[#fdf8ee] border border-[#dcc7a2] flex items-center gap-2.5">
                        <img src={spriteUrl(tier.sprite)} alt="" className="w-12 h-9 object-contain shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-[#2f2218] truncate">{c.name}</p>
                          <p className="text-[10px] font-bold text-stone-600">
                            {c.status === 'idle' && 'Idle in bay'}
                            {c.status === 'ready' && 'Ready to collect!'}
                            {(c.status === 'on_route' || c.status === 'driving_out' || c.status === 'driving_in') && `En route · ${formatTimer(rem)}`}
                          </p>
                        </div>
                        {(c.status === 'idle' || c.status === 'ready') && (
                          <button
                            type="button"
                            onClick={() => handleRotateCoach(c.id)}
                            title={`Rotate coach (now ${c.facing || 'SE'})`}
                            className="px-2 py-1 rounded-lg bg-[#efe5d0] hover:bg-[#e5d5b6] text-[#3c2618] border border-[#d4be96] text-[10px] font-black"
                          >
                            ↻
                          </button>
                        )}
                        {c.status === 'ready' && (
                          <button
                            type="button"
                            onClick={() => handleCollectCoach(c.id)}
                            className="px-2 py-1 rounded-lg bg-amber-400 text-stone-950 text-[10px] font-black"
                          >
                            Collect
                          </button>
                        )}
                        {c.status === 'idle' && !c.polished && (
                          <button
                            type="button"
                            onClick={() => handlePolishCoach(c.id)}
                            title="Polish for +10% fare on next trip"
                            className="px-2 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 border border-sky-300 text-[10px] font-bold"
                          >
                            ✨ £20
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ERA & GOALS TAB */}
          {activeTab === 'era' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Era Advancement Card */}
              <div className="rounded-xl p-3.5 bg-gradient-to-br from-[#f6ebd3] to-[#efe0be] border-2 border-[#c8963e]/70 space-y-3">
                {nextEraReq ? (
                  <>
                    <div className="flex items-center gap-3">
                      <img
                        src={spriteUrl(nextEraReq.nextEra.hqSprite)}
                        alt=""
                        className="w-20 h-16 object-contain drop-shadow shrink-0"
                      />
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-[#8a5b1f]">
                          Next Era · {nextEraReq.nextEra.roman}
                        </p>
                        <h3 className="text-base font-black text-[#2f2218] leading-tight">
                          {nextEraReq.nextEra.name}
                        </h3>
                        <p className="text-[11px] text-stone-700 leading-snug mt-0.5">
                          {nextEraReq.nextEra.tagline}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {nextEraReq.checks.map((ch) => (
                        <div
                          key={ch.id}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center justify-between gap-2 ${
                            ch.ok
                              ? 'bg-emerald-100/80 border-emerald-500/40 text-emerald-900'
                              : 'bg-white/60 border-[#d4be96] text-stone-700'
                          }`}
                        >
                          <span className="truncate">{ch.ok ? '✓' : '○'} {ch.label}</span>
                          <span className="text-[10px] opacity-80 shrink-0">{ch.detail}</span>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={!nextEraReq.canAdvance}
                      onClick={handleAdvanceEra}
                      className={`w-full py-2 rounded-xl text-sm font-black uppercase tracking-wider transition shadow ${
                        nextEraReq.canAdvance
                          ? 'bg-gradient-to-r from-[#b91c1c] to-[#991b1b] hover:from-[#dc2626] hover:to-[#b91c1c] text-amber-100 border border-amber-300'
                          : 'bg-stone-300 text-stone-500 cursor-not-allowed'
                      }`}
                    >
                      {nextEraReq.canAdvance
                        ? `Advance to Era ${nextEraReq.nextEra.roman} (${formatMoney(nextEraReq.nextEra.fee)})`
                        : 'Complete checklist to advance'}
                    </button>
                  </>
                ) : (
                  <div className="text-center py-6 space-y-1">
                    <p className="text-2xl" aria-hidden>🏆</p>
                    <h3 className="text-base font-black text-[#3c2618]">
                      Era {ERAS[ERAS.length - 1].roman} — {ERAS[ERAS.length - 1].name}
                    </h3>
                    <p className="text-xs text-stone-700">
                      You have built the finest countryside coach depot in Britain! (+45% Heritage Fare bonus active)
                    </p>
                  </div>
                )}
              </div>

              {/* Cozy Milestones */}
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-[#6e523a]">Active Goals</p>
                {milestones.length === 0 ? (
                  <p className="text-sm font-bold text-emerald-800 py-4">All cozy depot milestones completed!</p>
                ) : (
                  <div className="space-y-2">
                    {milestones.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl p-3 border flex items-center justify-between gap-3 ${
                          m.done ? 'bg-emerald-50 border-emerald-500/60' : 'bg-[#fdf8ee] border-[#dcc7a2]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-[#2f2218]">{m.title}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="w-28 h-1.5 rounded-full bg-stone-300 overflow-hidden">
                              <div
                                className={`h-full transition-all ${m.done ? 'bg-emerald-600' : 'bg-amber-600'}`}
                                style={{ width: `${Math.round((m.current / m.target) * 100)}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-bold text-stone-600 tabular-nums">
                              {m.current}/{m.target}
                            </span>
                          </div>
                        </div>
                        {m.done ? (
                          <button
                            type="button"
                            onClick={() => handleClaimMilestone(m)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow"
                          >
                            Claim +{formatMoney(m.reward)}
                          </button>
                        ) : (
                          <span className="text-xs font-black text-[#8a5b1f] shrink-0">+{formatMoney(m.reward)}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default CozyDepotSandbox;
