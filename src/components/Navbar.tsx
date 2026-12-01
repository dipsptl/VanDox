import React from 'react';
import { BookOpen, Cloud, LogOut, Radio, WifiOff, Zap } from 'lucide-react';
import type { InferenceEngineState } from '../types/vandox';
import { PWAInstallButton } from './PWAInstallButton';
import { VanDoxLogo } from './VanDoxLogo';

export type NavSectionKey = 'bridge' | 'chats' | 'calls' | 'ai';

interface NavbarProps {
  engineState: InferenceEngineState;
  activeNav: NavSectionKey;
  isInRoom?: boolean;
  isSignedIn?: boolean;
  isOnline?: boolean;
  onSelectNav: (section: NavSectionKey) => void;
  onOpenGuide: () => void;
  onHomeClick: () => void;
  onSignOut?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  engineState,
  activeNav,
  isInRoom = false,
  isSignedIn = false,
  isOnline = true,
  onSelectNav,
  onOpenGuide,
  onHomeClick,
  onSignOut,
}) => {
  const statusConfig = {
    on_device: {
      icon: <Zap className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />,
      label: 'On-Device AI (Gemini Nano • Offline & Private)',
      badge: 'Hybrid Nano Ready',
    },
    in_cloud: {
      icon: <Cloud className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />,
      label: 'Hybrid Cloud Bridge (Gemini Cloud Connected)',
      badge: 'Cloud Bridge Active',
    },
    offline_outbox: {
      icon: <Radio className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />,
      label: 'Offline Outbox Mode (Local Nano • Queued for Wi-Fi)',
      badge: 'Offline Outbox',
    },
  }[engineState];

  const handleNavClick = (id: NavSectionKey) => {
    if (isInRoom) {
      onSelectNav(id);
    } else if (id === 'bridge') {
      onHomeClick();
    } else {
      onOpenGuide();
    }
  };

  const renderNavLink = (id: NavSectionKey, label: string) => {
    const isActive = activeNav === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => handleNavClick(id)}
        className={`text-xs lg:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer pb-0.5 ${
          isActive
            ? 'text-[#1D2D35] border-b-2 border-[#0E9594]'
            : 'text-[#52656A] hover:text-[#1D2D35]'
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <header className="fixed top-0 inset-x-0 z-40 w-full shrink-0">
      {/* Full-Width Yellowish Off-White Top Bar with Dead-Center VanDox Logo */}
      <div className="w-full bg-[#F8FBF1]/90 backdrop-blur-xl border-b border-[#E3E7C6] shadow-[0_6px_20px_-10px_rgba(6,20,27,0.22)]">
        <div className="max-w-7xl mx-auto px-2.5 sm:px-4 lg:px-6 h-11 sm:h-12 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          {/* Left Column: Bridge & Chats (md+), empty balanced spacer on mobile so logo stays dead-center */}
          <div className="flex items-center justify-end pr-1 md:pr-3 lg:pr-5 min-w-0">
            <nav
              aria-label="Primary Navigation Left"
              className="hidden md:flex items-center gap-3 lg:gap-6"
            >
              {renderNavLink('bridge', 'Bridge')}
              {renderNavLink('chats', 'Chats')}
            </nav>
          </div>

          {/* Dead-Center VanDox Logo across Mobile, Tablet, and Desktop */}
          <button
            type="button"
            onClick={onHomeClick}
            className="justify-self-center flex items-center justify-center bg-transparent cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E9594] rounded-lg p-0 m-0 shrink-0"
            aria-label="VanDox Home"
          >
            <VanDoxLogo tone="light" />
          </button>

          {/* Right Column: Calls & AI Engine (md+) + Install App + Sign Out */}
          <div className="flex items-center justify-end md:justify-between md:pl-3 lg:pl-5 gap-1.5 sm:gap-2 min-w-0">
            <nav
              aria-label="Primary Navigation Right"
              className="hidden md:flex items-center gap-3 lg:gap-6"
            >
              {renderNavLink('calls', 'Calls')}
              {renderNavLink('ai', 'AI Engine')}
            </nav>
            <div className="md:ml-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PWAInstallButton variant="pill" />
              {isSignedIn && onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 rounded-full border border-[#226055]/25 bg-white/85 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-[#1D2D35] px-2 sm:px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="w-3 h-3 shrink-0" />
                  <span className="hidden lg:inline">Sign Out</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Transparent Status Strip on Landing / Simple Offline Notice Inside Room */}
      {!isInRoom ? (
        <div className="w-full bg-transparent py-0.5">
          <div className="max-w-7xl mx-auto px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2 text-[10.5px] sm:text-xs">
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 font-medium min-w-0 text-slate-100 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]"
            >
              {statusConfig.icon}
              <span className="sm:hidden truncate">
                {engineState === 'offline_outbox'
                  ? 'Offline Outbox'
                  : engineState === 'in_cloud'
                  ? 'Hybrid Cloud AI'
                  : 'On-Device AI · Nano'}
              </span>
              <span className="hidden sm:inline truncate">{statusConfig.label}</span>
            </div>
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap text-emerald-200 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                <span className="sm:hidden">Hybrid AI</span>
                <span className="hidden sm:inline">{statusConfig.badge}</span>
              </span>
              <button
                type="button"
                onClick={onOpenGuide}
                className="inline-flex items-center gap-1 font-semibold transition-colors shrink-0 cursor-pointer text-white/95 hover:text-[#FACC15] drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]"
              >
                <BookOpen className="w-3 h-3 text-[#38BDF8]" />
                <span>Guide</span>
              </button>
            </div>
          </div>
        </div>
      ) : !isOnline ? (
        <div className="w-full bg-amber-100/95 border-b border-amber-300 py-1 px-3 text-center text-[11px] font-semibold text-amber-950 flex items-center justify-center gap-1.5">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline — your messages will auto-send when Wi-Fi returns.</span>
        </div>
      ) : null}
    </header>
  );
};
