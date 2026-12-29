import { useState } from 'react';
import { Download, Smartphone, X, Copy, Check } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) return null;

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{isInstallable ? 'Install App' : 'Install / Android APK'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-modal-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#12161e] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Smartphone className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2
                    id="install-modal-title"
                    className="font-display text-base font-semibold text-neutral-900 dark:text-white"
                  >
                    Install Interceptor
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Home screen app or Android APK package
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/10"
                aria-label="Close install guide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {isIOS ? (
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 p-3.5">
                  <p className="font-semibold text-neutral-900 dark:text-white mb-1">
                    Install on iPhone / iPad
                  </p>
                  <p>
                    1. Open this app in <strong>Safari</strong>.<br />
                    2. Tap the <strong>Share</strong> icon.<br />
                    3. Choose <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-neutral-200 dark:border-white/10 p-3.5">
                  <p className="font-semibold text-neutral-900 dark:text-white mb-1">
                    Option 1 — Instant install on Android (No APK needed)
                  </p>
                  <p>
                    1. Open the published app URL in <strong>Chrome</strong> on your phone.<br />
                    2. Tap the three-dot menu (<strong>⋮</strong>).<br />
                    3. Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 dark:bg-blue-500/10 p-3.5">
                <p className="font-semibold text-neutral-900 dark:text-white mb-1">
                  Option 2 — Package as a real Android .APK
                </p>
                <p>
                  1. Copy your published app URL below.<br />
                  2. Visit <strong>pwabuilder.com</strong> and paste the URL.<br />
                  3. Select <strong>Package for stores → Android → Generate</strong> to download
                  a signed <strong>.apk</strong> ready to install on your device.
                </p>
                {currentUrl && (
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-white dark:bg-[#0e1117] px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        URL copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy app URL
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-xl bg-neutral-100 dark:bg-white/10 py-2 text-xs font-medium text-neutral-900 dark:text-white hover:bg-neutral-200 dark:hover:bg-white/15 transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
