import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, ExternalLink, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'pill' | 'link' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'pill',
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } =
    usePWAInstall();
  const [showGuideToast, setShowGuideToast] = useState(false);

  // If opened via ?install=1 in a top-level tab, show ready prompt or close automatically on install
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('install') === '1' && !isInIframe && !isInstalled) {
      setShowGuideToast(true);
    }
  }, [isInIframe, isInstalled]);

  useEffect(() => {
    if (isInstalled && showGuideToast) {
      setShowGuideToast(false);
    }
  }, [isInstalled, showGuideToast]);

  const handleInstallClick = async () => {
    if (isInstallable && !isInstalled) {
      const accepted = await install();
      if (accepted) {
        setShowGuideToast(false);
        return;
      }
    }
    setShowGuideToast(true);
  };

  const directInstallUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?install=1`
      : '/?install=1';

  const modalMarkup =
    showGuideToast && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
            <div className="w-full max-w-[420px] rounded-[28px] bg-[#EEF2EF]/96 backdrop-blur-2xl border border-white/80 p-6 text-left shadow-[0_28px_60px_-14px_rgba(6,20,27,0.55)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0A898B] to-[#0465AD] text-white flex items-center justify-center shadow-md shrink-0">
                    {isInstalled ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : isIOS ? (
                      <Share className="w-5 h-5" />
                    ) : (
                      <Download className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-extrabold text-[#1D2D35] leading-tight">
                      {isInstalled ? 'VanDox Installed' : 'Install VanDox App'}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5B6E73] truncate">
                      Offline-Ready PWA • Wi-Fi Calls &amp; Chat
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuideToast(false)}
                  className="p-1.5 rounded-lg text-[#5B6E73] hover:bg-white/80 hover:text-[#1D2D35] transition cursor-pointer shrink-0"
                  aria-label="Close install instructions"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 rounded-2xl bg-[#F6FAF8] border border-[#CFE3DC] p-4 space-y-2.5 text-xs sm:text-[13px] text-[#354950] leading-relaxed">
                {isInstalled ? (
                  <p>
                    <strong className="text-[#1D2D35]">Ready to Use:</strong>{' '}
                    VanDox WiFi Messenger is already installed on your device.
                  </p>
                ) : isInstallable ? (
                  <p>
                    <strong className="text-[#1D2D35]">1-Tap Install Ready:</strong>{' '}
                    Tap <strong className="text-[#0E8F8E]">Install VanDox Now</strong> below to add VanDox directly to your home screen or desktop apps.
                  </p>
                ) : isIOS ? (
                  <>
                    <p>
                      <strong className="text-[#1D2D35]">iPhone / iPad (Safari):</strong>{' '}
                      Tap the <strong className="text-[#0E8F8E]">Share</strong> icon at the bottom of Safari, then select{' '}
                      <strong className="text-[#0E8F8E]">Add to Home Screen</strong>.
                    </p>
                  </>
                ) : isInIframe ? (
                  <p>
                    <strong className="text-[#1D2D35]">Preview Window Blocked:</strong>{' '}
                    Browser security prevents direct app installs inside a preview frame. Open VanDox in a full browser tab below, then tap{' '}
                    <strong className="text-[#0E8F8E]">Install</strong>.
                  </p>
                ) : (
                  <>
                    <p>
                      <strong className="text-[#1D2D35]">Chrome / Edge / Android:</strong>{' '}
                      Tap the <strong className="text-[#0E8F8E]">Install icon</strong> in the browser address bar, or open menu (⋮) →{' '}
                      <strong className="text-[#0E8F8E]">Install App</strong> /{' '}
                      <strong className="text-[#0E8F8E]">Add to Home Screen</strong>.
                    </p>
                  </>
                )}
              </div>

              <div className="mt-4 space-y-2.5">
                {!isInstalled && isInstallable && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await install();
                      if (ok) setShowGuideToast(false);
                    }}
                    className="w-full rounded-xl vandox-gold-btn py-3 px-4 text-xs sm:text-sm font-extrabold text-slate-950 flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Install VanDox Now</span>
                  </button>
                )}

                {!isInstalled && isInIframe && !isInstallable && (
                  <a
                    href={directInstallUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full rounded-xl bg-white hover:bg-[#F5FAF8] border border-[#BFE0D8] py-2.5 px-4 text-xs sm:text-[13px] font-bold text-[#0E8F8E] flex items-center justify-center gap-2 transition shadow-sm"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>Open Full Tab to Install</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => setShowGuideToast(false)}
                  className="w-full rounded-xl bg-[#1F6A5A] hover:bg-[#18574A] py-2.5 text-xs sm:text-sm font-bold text-white shadow-[0_10px_20px_-6px_rgba(31,106,90,0.5)] transition cursor-pointer"
                >
                  {isInstallable ? 'Close' : 'Got It'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {variant === 'link' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="inline-flex items-center gap-1 text-[#226055] hover:text-slate-900 transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{isInstalled ? 'App Installed' : 'Install App'}</span>
        </button>
      ) : variant === 'card' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full py-2.5 px-4 rounded-xl vandox-gold-btn text-slate-950 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer"
        >
          {isInstalled ? (
            <CheckCircle2 className="w-4 h-4 text-slate-950 shrink-0" />
          ) : isIOS ? (
            <Share className="w-4 h-4 text-slate-950 shrink-0" />
          ) : (
            <Download className="w-4 h-4 text-slate-950 shrink-0" />
          )}
          <span>
            {isInstalled
              ? 'VanDox App Installed'
              : 'Install VanDox App (Offline Ready)'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleInstallClick}
          className="inline-flex items-center gap-1.5 vandox-gold-btn text-slate-950 font-bold px-3 sm:px-4 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-sm shadow-md transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isInstalled ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-slate-950 shrink-0" />
          ) : isIOS ? (
            <Share className="w-3.5 h-3.5 text-slate-950 shrink-0" />
          ) : (
            <Download className="w-3.5 h-3.5 text-slate-950 shrink-0" />
          )}
          <span>{isInstalled ? 'Installed' : 'Install App'}</span>
        </button>
      )}

      {modalMarkup}
    </>
  );
};
