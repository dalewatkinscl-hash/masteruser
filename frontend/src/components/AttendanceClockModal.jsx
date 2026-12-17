import { useCallback, useEffect, useRef, useState } from 'react';
import { saveAttendanceLateReason, submitAttendanceClock } from '../lib/attendanceClient';

const READER_ID = 'hub-attendance-qr-reader';

function cameraErrorMessage(err) {
  const name = err?.name || '';
  const raw = String(err?.message || err || '');
  if (name === 'NotAllowedError' || /permission|not allowed|denied/i.test(raw)) {
    return 'Camera permission was blocked. Allow camera access for this site in your browser settings, then try again.';
  }
  if (name === 'NotFoundError' || /requested device not found|no camera/i.test(raw)) {
    return 'No camera was found on this device.';
  }
  if (name === 'NotReadableError' || /could not start video source|in use/i.test(raw)) {
    return 'Camera is in use by another app. Close other camera apps and try again.';
  }
  if (!window.isSecureContext) {
    return 'Camera needs a secure (HTTPS) connection.';
  }
  return raw || 'Could not start camera.';
}

function formatClockTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export default function AttendanceClockModal({
  open,
  user,
  defaultMode = 'in',
  onClose,
}) {
  const [mode, setMode] = useState(defaultMode);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [latePrompt, setLatePrompt] = useState(null);
  const [lateReason, setLateReason] = useState('');
  const [savingReason, setSavingReason] = useState(false);
  const [reasonError, setReasonError] = useState('');

  const scannerRef = useRef(null);
  const handlingRef = useRef(false);
  const startingRef = useRef(false);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner) {
      try {
        if (typeof scanner.pause === 'function') {
          try {
            scanner.pause(true);
          } catch {
            // ignore
          }
        }
        await scanner.stop();
      } catch {
        // ignore
      }
      try {
        await scanner.clear();
      } catch {
        // ignore
      }
    }
    const el = document.getElementById(READER_ID);
    if (el) {
      el.innerHTML = '';
      el.style.display = 'none';
    }
    setScanning(false);
  }, []);

  const handleDecoded = useCallback(
    (token) => {
      if (!token || handlingRef.current) return;
      handlingRef.current = true;
      setBusy(true);
      setError('');
      setMessage('');

      window.setTimeout(async () => {
        try {
          await stopScanner();
          const data = await submitAttendanceClock({
            token: String(token).trim(),
            type: modeRef.current,
            user,
          });
          if (!data.ok) {
            throw new Error(data.error || 'Clocking failed.');
          }
          const matchedText = data.matched
            ? ` Matched ${data.matched.type.replace('_', ' ')} (${data.matched.status}).`
            : ' No expected event matched.';
          setMessage(
            `Clocked ${data.type} at ${new Date(data.at).toLocaleTimeString('en-GB')}.${matchedText}`,
          );
          if (data.type === 'in' && (data.wasLate || data.matched?.status === 'late')) {
            setLatePrompt({
              irregularityId: data.irregularityId || null,
              expectedEventId: data.matched?.id || null,
              actualAt: data.at,
              expectedAt: data.expectedAt || null,
              lateMinutes: data.lateMinutes || 0,
              eventType: data.matched?.type || 'shift_start',
            });
            setLateReason('');
            setReasonError('');
          }
        } catch (err) {
          setError(err?.message || 'Clocking failed.');
        } finally {
          setBusy(false);
          handlingRef.current = false;
        }
      }, 0);
    },
    [stopScanner, user],
  );

  const startScanner = useCallback(async () => {
    if (scanning || busy || scannerRef.current || startingRef.current) return;
    startingRef.current = true;
    setError('');
    handlingRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia) {
      startingRef.current = false;
      setError('This browser does not support camera access.');
      return;
    }
    if (!window.isSecureContext) {
      startingRef.current = false;
      setError('Camera needs a secure (HTTPS) connection.');
      return;
    }

    const readerEl = document.getElementById(READER_ID);
    if (!readerEl) {
      startingRef.current = false;
      setError('Scanner area missing. Please close and try again.');
      return;
    }

    readerEl.style.display = 'block';
    setScanning(true);

    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const config = {
      fps: isMobile ? 5 : 10,
      qrbox: isMobile ? 220 : 260,
    };

    const cameraAttempts = [{ facingMode: 'environment' }, { facingMode: 'user' }];
    let lastError = null;

    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const scanner = new Html5Qrcode(READER_ID, { verbose: false });
      scannerRef.current = scanner;

      let started = false;
      for (const cameraConfig of cameraAttempts) {
        try {
          await scanner.start(cameraConfig, config, handleDecoded, () => {});
          started = true;
          break;
        } catch (err) {
          lastError = err;
          try {
            await scanner.stop();
          } catch {
            // ignore
          }
        }
      }

      if (!started) {
        try {
          const cameras = await Html5Qrcode.getCameras();
          for (const cam of cameras || []) {
            if (!cam?.id) continue;
            try {
              await scanner.start(cam.id, config, handleDecoded, () => {});
              started = true;
              break;
            } catch (err) {
              lastError = err;
              try {
                await scanner.stop();
              } catch {
                // ignore
              }
            }
          }
        } catch (err) {
          lastError = err;
        }
      }

      if (!started) {
        throw lastError || new Error('Could not start camera.');
      }
    } catch (err) {
      scannerRef.current = null;
      setScanning(false);
      readerEl.innerHTML = '';
      readerEl.style.display = 'none';
      setError(cameraErrorMessage(err));
    } finally {
      startingRef.current = false;
    }
  }, [busy, handleDecoded, scanning]);

  useEffect(() => {
    if (!open) {
      handlingRef.current = true;
      stopScanner().finally(() => {
        handlingRef.current = false;
      });
      return undefined;
    }

    setMode(defaultMode);
    setMessage('');
    setError('');
    setLatePrompt(null);
    setLateReason('');
    setReasonError('');

    const timer = window.setTimeout(() => {
      startScanner();
    }, 50);

    return () => {
      window.clearTimeout(timer);
      handlingRef.current = true;
      stopScanner().finally(() => {
        handlingRef.current = false;
      });
    };
  }, [open, defaultMode]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy && !savingReason) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, savingReason, onClose]);

  const submitLateReason = async (e) => {
    e.preventDefault();
    if (!latePrompt || savingReason) return;
    setSavingReason(true);
    setReasonError('');
    try {
      await saveAttendanceLateReason({
        irregularityId: latePrompt.irregularityId,
        expectedEventId: latePrompt.expectedEventId,
        reason: lateReason,
      });
      setLatePrompt(null);
      setLateReason('');
      setMessage((prev) => `${prev ? `${prev} ` : ''}Late reason saved.`);
    } catch (err) {
      setReasonError(err?.message || 'Could not save reason.');
    } finally {
      setSavingReason(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hub-clock-scanner-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy && !savingReason) {
          onClose?.();
        }
      }}
    >
      <div className="cl-card w-full max-w-md max-h-[92vh] overflow-y-auto bg-[var(--cl-bg-elevated)] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="hub-clock-scanner-title" className="text-lg font-semibold text-cl-fg">
              Clock IN / OUT
            </h3>
            <p className="text-xs text-cl-muted mt-0.5">
              Scan the rolling QR code on the office display.
            </p>
          </div>
          <button
            type="button"
            disabled={busy || savingReason}
            onClick={() => onClose?.()}
            className="p-1.5 rounded-lg text-cl-muted hover:text-cl-fg hover:bg-white/5 disabled:opacity-40 cursor-pointer"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {['in', 'out'].map((value) => (
            <button
              key={value}
              type="button"
              disabled={busy || Boolean(latePrompt)}
              onClick={() => setMode(value)}
              className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                mode === value
                  ? 'cl-keep-white bg-indigo-600 text-white border-indigo-500'
                  : 'bg-cl-surface text-cl-muted border-cl-border hover:text-cl-fg'
              }`}
            >
              Clock {value.toUpperCase()}
            </button>
          ))}
        </div>

        {!latePrompt && (
          <>
            <div
              id={READER_ID}
              className="overflow-hidden rounded-xl bg-black/40 min-h-[240px]"
              style={{ display: 'none' }}
            />

            <div className="flex gap-2">
              {scanning ? (
                <button
                  type="button"
                  onClick={() => {
                    handlingRef.current = true;
                    stopScanner().finally(() => {
                      handlingRef.current = false;
                    });
                  }}
                  className="w-full px-4 py-2 rounded-lg border border-cl-border text-sm text-cl-fg hover:bg-cl-surface-hover cursor-pointer"
                >
                  Stop scanner
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMessage('');
                    setError('');
                    startScanner();
                  }}
                  className="cl-keep-white w-full rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Recording…' : 'Start camera scanner'}
                </button>
              )}
            </div>
          </>
        )}

        {message && (
          <p className="text-sm text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 rounded-lg px-3 py-2">
            {message}
          </p>
        )}
        {error && (
          <p className="text-sm text-red-300 bg-red-500/15 border border-red-500/30 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {latePrompt && (
          <form onSubmit={submitLateReason} className="space-y-3 pt-1 border-t border-cl-border">
            <p className="text-sm text-cl-fg rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2.5">
              Late clock-in at <strong>{formatClockTime(latePrompt.actualAt)}</strong>
              {latePrompt.expectedAt ? (
                <>
                  {' '}
                  (expected <strong>{formatClockTime(latePrompt.expectedAt)}</strong>
                  {latePrompt.lateMinutes ? ` — ${latePrompt.lateMinutes} min late` : ''})
                </>
              ) : null}
              . Please enter a reason below.
            </p>
            <textarea
              className="cl-input min-h-[84px]"
              placeholder="Enter reason for being late…"
              value={lateReason}
              onChange={(e) => setLateReason(e.target.value)}
              autoFocus
            />
            {reasonError && (
              <p className="text-xs text-red-300 bg-red-500/15 border border-red-500/30 rounded-lg px-3 py-2">
                {reasonError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={savingReason}
                onClick={() => onClose?.()}
                className="px-4 py-2 rounded-lg border border-cl-border text-sm text-cl-fg hover:bg-cl-surface-hover cursor-pointer"
              >
                Later
              </button>
              <button
                type="submit"
                disabled={savingReason}
                className="cl-keep-white rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {savingReason ? 'Saving…' : 'Submit reason'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
