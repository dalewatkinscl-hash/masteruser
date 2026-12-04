import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getAccessibleExternalPortals, groupExternalPortalsByCategory } from '../config/portals';
import { ExternalLinkIcon, GridAppsIcon, PortalCategoryIcon, SearchIcon } from './PortalIcons';

export default function PortalAppSwitcher() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const portals = useMemo(() => getAccessibleExternalPortals(user, t), [user, t]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open && portals.length > 6) {
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
    if (!open) {
      setFilter('');
    }
  }, [open, portals.length]);

  if (!portals.length) return null;

  const q = filter.trim().toLowerCase();
  const visible = q
    ? portals.filter(
      (p) => p.label.toLowerCase().includes(q)
        || p.roleLabel.toLowerCase().includes(q)
        || p.category.toLowerCase().includes(q),
    )
    : portals;
  const groupedVisible = groupExternalPortalsByCategory(visible);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label="Country Lion Portals"
        title="Country Lion Portals"
        className={`btn btn-ghost btn-square min-h-11 min-w-11 transition-colors ${
          open ? 'bg-cl-surface text-cl-fg' : 'text-base-content/75 hover:text-base-content'
        }`}
      >
        <GridAppsIcon className="w-5 h-5" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Country Lion Portals"
          className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-16 sm:top-full sm:mt-2 sm:w-96 rounded-2xl border border-cl-border bg-cl-elevated shadow-2xl z-[60] overflow-hidden text-cl-fg"
        >
          <div className="px-4 py-3 border-b border-cl-border flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-cl-fg">Country Lion Portals</p>
              <p className="text-[11px] text-cl-muted">Opens in a new browser tab</p>
            </div>
            <span className="text-[11px] font-mono text-cl-muted">{portals.length}</span>
          </div>

          {portals.length > 6 && (
            <div className="px-3 pt-3">
              <div className="relative">
                <SearchIcon className="w-3.5 h-3.5 text-cl-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={inputRef}
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filter portals…"
                  className="cl-input w-full text-xs rounded-lg pl-8 pr-3 py-2"
                />
              </div>
            </div>
          )}

          <div className="p-3 max-h-[65vh] overflow-y-auto scrollbar-thin">
            {visible.length === 0 ? (
              <p className="text-xs text-cl-muted text-center py-4">No matching portals.</p>
            ) : (
              <div className="space-y-3.5">
                {groupedVisible.map((group) => (
                  <div key={group.category} className="space-y-2">
                    <p className="px-1 text-[10px] font-mono uppercase tracking-[0.14em] text-cl-muted">
                      {group.category}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {group.portals.map((portal) => (
                        <a
                          key={portal.key}
                          href={portal.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setOpen(false)}
                          className="group flex items-start gap-2.5 rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3 py-2.5 transition-colors min-w-0"
                        >
                          <span className="p-1.5 rounded-lg bg-cl-elevated border border-cl-border text-cl-accent shrink-0 mt-0.5">
                            <PortalCategoryIcon iconKey={portal.iconKey} className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <p className="text-xs font-semibold text-cl-fg truncate">{portal.label}</p>
                              <ExternalLinkIcon className="w-3 h-3 text-cl-muted group-hover:text-cl-fg shrink-0" />
                            </div>
                            <p className="text-[10px] text-cl-muted truncate mt-0.5">{portal.roleLabel}</p>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
