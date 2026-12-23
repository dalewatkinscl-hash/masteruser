const CHUNK_RELOAD_KEY = 'cl_chunk_reload_at';

export function isChunkLoadError(error) {
  const msg = String(error?.message || error || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|ChunkLoadError|error loading dynamically imported module|Unable to preload CSS/i.test(msg);
}

export function forceFreshReload() {
  const go = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('_r', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  };
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    go();
  };
  const timer = window.setTimeout(finish, 300);
  try {
    const tasks = [];
    if ('caches' in window && window.caches?.keys) {
      tasks.push(
        window.caches.keys()
          .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
          .catch(() => {}),
      );
    }
    if ('serviceWorker' in navigator && navigator.serviceWorker?.getRegistrations) {
      tasks.push(
        navigator.serviceWorker.getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {}),
      );
    }
    if (tasks.length === 0) {
      window.clearTimeout(timer);
      finish();
      return;
    }
    Promise.allSettled(tasks).finally(() => {
      window.clearTimeout(timer);
      finish();
    });
  } catch {
    window.clearTimeout(timer);
    finish();
  }
}

export function tryChunkAutoReload(error) {
  if (!isChunkLoadError(error)) return false;
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
    if (Date.now() - last < 15000) return false;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
  forceFreshReload();
  return true;
}

export function clearReloadQueryParam() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('_r')) return;
    url.searchParams.delete('_r');
    const clean = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', clean);
  } catch {
    /* ignore */
  }
}
