import React, { useState } from 'react';
import { CheckCircle2, Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'pill' | 'link' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'pill',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideToast, setShowGuideToast] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable && !isInstalled) {
      await install();
      return;
    }
    setShowGuideToast(true);
  };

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
          className="inline-flex items-center gap-1.5 vandox-gold-btn text-slate-950 font-bold px-3.5 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm transition whitespace-nowrap shrink-0 cursor-pointer"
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

      {showGuideToast && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl vandox-card p-5 text-left shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#1D2D35]">
                {isInstalled ? 'VanDox Already Installed' : 'Install VanDox App'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideToast(false)}
                className="p-1.5 rounded-lg text-[#5B6E73] hover:bg-[#E8F5F3] hover:text-[#1D2D35] cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-2.5 text-xs sm:text-sm text-[#42555C] leading-relaxed">
              {isInstalled ? (
                'VanDox WiFi Messenger is installed on your device and ready for offline voice notes.'
              ) : isIOS ? (
                <>
                  1. Tap <strong className="text-[#1D2D35]">Share</strong> in Safari.
                  <br />
                  2. Tap <strong className="text-[#1D2D35]">Add to Home Screen</strong>.
                  <br />
                  3. Launch VanDox anytime—even offline.
                </>
              ) : (
                <>
                  Open your browser&apos;s address bar or menu and select{' '}
                  <strong className="text-[#1D2D35]">Install VanDox</strong> /{' '}
                  <strong className="text-[#1D2D35]">Add to Home Screen</strong> for instant offline launch.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setShowGuideToast(false)}
              className="mt-4 w-full h-10 rounded-xl vandox-teal-btn text-xs font-bold text-white cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
