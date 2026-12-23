import { useEffect, useMemo, useState } from 'react';

const noticeStorageKey = (uid) => `onboarding-owner-notice:${uid || 'anon'}`;

export default function OnboardingOwnerNotice({ uid }) {
  const [tasks, setTasks] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!uid) return undefined;
    fetch('https://mentor.countrylion.co.uk/api/owner-outstanding-tasks', {
      credentials: 'include',
    })
      .then((res) => res.json().catch(() => ({})))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.tasks) ? data.tasks : [];
        setTasks(list);
        if (list.length === 0) return;
        try {
          if (sessionStorage.getItem(noticeStorageKey(uid)) === '1') return;
        } catch {
          /* ignore */
        }
        setOpen(true);
      })
      .catch(() => {
        if (!cancelled) setTasks([]);
      });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const grouped = useMemo(
    () => ({
      starters: tasks.filter((t) => t.kind === 'starter'),
      leavers: tasks.filter((t) => t.kind === 'leaver'),
    }),
    [tasks],
  );

  const handleClose = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(noticeStorageKey(uid), '1');
    } catch {
      /* ignore */
    }
  };

  if (!open || tasks.length === 0) return null;

  const renderGroup = (heading, items) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2">
        <p className="text-xs font-mono uppercase tracking-[0.16em] text-cl-muted">
          {heading}
        </p>
        <ul className="space-y-1">
          {items.map((item) => (
            <li
              key={`${item.kind}:${item.personId}:${item.taskId}`}
              className="text-sm text-cl-fg"
            >
              <span className="font-semibold">{item.personName}</span>
              {' · '}
              {item.title}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[86] flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-cl-border bg-cl-elevated p-5 shadow-2xl space-y-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-cl-muted">
            Onboarding
          </p>
          <h2 className="mt-1 text-xl font-semibold text-cl-fg">
            You have {tasks.length} outstanding task{tasks.length === 1 ? '' : 's'}
          </h2>
          <p className="mt-1 text-sm text-cl-muted">
            These are still open for new starters or leavers assigned to you.
          </p>
        </div>

        <div className="max-h-72 overflow-y-auto space-y-4">
          {renderGroup('New starters', grouped.starters)}
          {renderGroup('Leavers', grouped.leavers)}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl border border-cl-border px-4 py-2 text-sm font-semibold text-cl-fg"
          >
            Close
          </button>
          <a
            href="https://mentor.countrylion.co.uk"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Open Onboarding
          </a>
        </div>
      </div>
    </div>
  );
}
