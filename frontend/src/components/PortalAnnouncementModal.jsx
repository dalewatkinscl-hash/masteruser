import { useCallback, useEffect, useRef, useState } from 'react';
import { CloseIcon } from './PortalIcons';

export const ANNOUNCEMENT_ID = 'f1-eos-thank-you-2026';
export const ANNOUNCEMENT_TITLE =
  'Huge Thank You: Another Successful Formula One End of Season Party';

const TRACKING_OWNER_UIDS = new Set(['R42J0IYo6OR9QvVEXcyVYCpZ8EF3']);
const TRACKING_OWNER_EMAILS = new Set(['dalewatkins@countrylion.co.uk']);

export function isAnnouncementTrackingOwner(profile) {
  if (!profile) return false;
  const uid = String(profile.uid || '').trim();
  const email = String(profile.email || profile.workEmail || '').trim().toLowerCase();
  return TRACKING_OWNER_UIDS.has(uid) || TRACKING_OWNER_EMAILS.has(email);
}

function dismissalStorageKey(uid) {
  return `cl-announcement-dismissed:${ANNOUNCEMENT_ID}:${uid}`;
}

function sendAnnouncementTracking(event, extra = {}) {
  fetch('/api/recordAnnouncementView', {
    method: 'POST',
    credentials: 'include',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      announcementId: ANNOUNCEMENT_ID,
      event,
      ...extra,
    }),
  }).catch(() => {});
}

/**
 * Full-portal announcement popup shown after login until the user ticks "Don't show again".
 */
export default function PortalAnnouncementModal({ uid }) {
  const [open, setOpen] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const reportedSeenUidRef = useRef(null);

  useEffect(() => {
    if (!uid) {
      reportedSeenUidRef.current = null;
      setOpen(false);
      return;
    }

    try {
      const dismissed = window.localStorage.getItem(dismissalStorageKey(uid)) === '1';
      if (!dismissed) {
        setDontShowAgain(false);
        setOpen(true);
      } else {
        setOpen(false);
      }
    } catch {
      setDontShowAgain(false);
      setOpen(true);
    }
  }, [uid]);

  useEffect(() => {
    if (open && uid && reportedSeenUidRef.current !== uid) {
      reportedSeenUidRef.current = uid;
      sendAnnouncementTracking('seen');
    }
  }, [open, uid]);

  const handleClose = useCallback(() => {
    if (dontShowAgain && uid) {
      try {
        window.localStorage.setItem(dismissalStorageKey(uid), '1');
      } catch {
        // Ignore storage errors (e.g. private browsing restrictions)
      }
    }
    if (uid) {
      sendAnnouncementTracking('dismissed', { dontShowAgain });
    }
    setOpen(false);
  }, [dontShowAgain, uid]);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        handleClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="portal-announcement-title"
    >
      <div
        className="w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl bg-cl-elevated border border-cl-border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-700 px-6 py-5 text-white cl-keep-white shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="btn btn-sm btn-circle btn-ghost absolute right-3 top-3 text-white/90 hover:bg-white/15"
            aria-label="Close announcement"
          >
            <CloseIcon className="w-4 h-4" />
          </button>

          <p className="text-[11px] font-semibold uppercase tracking-wider text-white/85">
            Team Announcement
          </p>
          <h3
            id="portal-announcement-title"
            className="mt-1 pr-8 text-xl font-bold leading-snug text-white"
          >
            Huge Thank You: Another Successful Formula One End of Season Party
          </h3>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto text-sm leading-relaxed text-cl-fg">
          <p>
            A massive thank you to everyone for your hard work in pulling off another hugely
            successful Formula One End of Season Party transport operation. Nights of this scale
            only run smoothly because of the commitment and teamwork across the whole business. I
            have been really impressed by how every corner of the business pulled together on the
            night to deliver this.
          </p>

          <div className="rounded-xl bg-cl-surface border border-cl-border p-4 space-y-3">
            <p className="font-semibold text-cl-fg">
              A few special shout-outs for making it happen:
            </p>
            <ul className="space-y-2.5 text-cl-muted list-disc pl-5">
              <li>
                <span className="text-cl-fg font-medium">Dan Weston</span> for all the planning work
                behind the scenes that set the whole operation up for success.
              </li>
              <li>
                <span className="text-cl-fg font-medium">Michelle, Dan O Dell, Jono and Paul</span>{' '}
                for the brilliant ops support on the night, keeping everything coordinated and on
                track from start to finish.
              </li>
              <li>
                <span className="text-cl-fg font-medium">Every driver on the event</span>, who went
                out, operated the events portal flawlessly, and drove the routes right through into
                the early hours.
              </li>
              <li>
                <span className="text-cl-fg font-medium">
                  All the drivers who covered the remaining work
                </span>
                , keeping our day-to-day operation moving and the wheels turning while the event was
                underway.
              </li>
              <li>
                <span className="text-cl-fg font-medium">The mechanics</span>, some of whom came in
                to drive routes while others came in to make sure there was breakdown cover on the
                night.
              </li>
            </ul>
          </div>

          <p className="font-medium text-cl-fg">
            Thank you again to everyone who played a part in making it another year to be proud
            of. Great work, guys!
          </p>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-cl-border bg-cl-surface/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-sm text-cl-muted hover:text-cl-fg">
            <input
              type="checkbox"
              className="checkbox checkbox-sm checkbox-primary"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
            />
            <span>Don&apos;t show again</span>
          </label>

          <button
            type="button"
            onClick={handleClose}
            className="btn btn-primary btn-sm px-5 text-white cl-keep-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
