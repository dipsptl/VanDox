import React from 'react';
import { BookOpen, Cloud, LogOut, Radio, Zap } from 'lucide-react';
import type { InferenceEngineState } from '../types/vandox';
import { PWAInstallButton } from './PWAInstallButton';
import { VanDoxLogo } from './VanDoxLogo';

export type NavSectionKey = 'bridge' | 'contacts' | 'outbox' | 'ai';

interface NavbarProps {
  engineState: InferenceEngineState;
  activeNav: NavSectionKey;
  isInRoom?: boolean;
  isSignedIn?: boolean;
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
        className={`text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer pb-0.5 ${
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
    <header className="sticky top-0 z-30 w-full shrink-0">
      {/* Full-Width Warm Ivory Top Navigation Bar — Logo locked dead-center */}
      <div className="w-full bg-[#FAFBE8]/95 backdrop-blur-md border-b border-[#226055]/12">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-12 sm:h-14 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Left 1fr Column: Bridge & Contacts right-aligned next to center logo */}
          <div className="flex items-center justify-end pr-2 sm:pr-5">
            <nav
              aria-label="Primary Navigation Left"
              className="hidden md:flex items-center gap-4 lg:gap-6"
            >
              {renderNavLink('bridge', 'Bridge')}
              {renderNavLink('contacts', 'Contacts')}
            </nav>
          </div>

          {/* Center Auto Column: VanDox Logo mathematically dead-center */}
          <button
            type="button"
            onClick={onHomeClick}
            className="justify-self-center flex items-center justify-center bg-transparent cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E9594] rounded-xl px-1 shrink-0"
            aria-label="VanDox Home"
          >
            <VanDoxLogo tone="light" className="hidden sm:inline-flex" />
            <VanDoxLogo compact tone="light" className="sm:hidden" />
          </button>

          {/* Right 1fr Column: Outbox & AI Engine + Install App + Sign Out pinned right */}
          <div className="flex items-center justify-between pl-2 sm:pl-5 gap-2">
            <nav
              aria-label="Primary Navigation Right"
              className="hidden md:flex items-center gap-4 lg:gap-6"
            >
              {renderNavLink('outbox', 'Outbox')}
              {renderNavLink('ai', 'AI Engine')}
            </nav>
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PWAInstallButton variant="pill" />
              {isSignedIn && onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 rounded-full border border-[#226055]/25 bg-white/85 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-[#1D2D35] px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="w-3 h-3 shrink-0" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Transparent Row Below Logo Bar (No background box; Badge & Guide on the right) */}
      <div
        className={`w-full ${
          isInRoom
            ? 'bg-[#EAF3D8]/90 border-b border-[#226055]/10'
            : 'bg-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 flex items-center justify-between gap-2 text-[11px] sm:text-xs">
          <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 font-medium truncate ${
              isInRoom
                ? 'text-[#2E424A]'
                : 'text-slate-100 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]'
            }`}
          >
            {statusConfig.icon}
            <span className="truncate">{statusConfig.label}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                isInRoom
                  ? 'bg-white/75 border border-[#C6DACB] text-[#226055]'
                  : 'bg-slate-900/55 backdrop-blur-md border border-white/25 text-emerald-200'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
              {statusConfig.badge}
            </span>
            <button
              type="button"
              onClick={onOpenGuide}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-semibold transition-colors shrink-0 cursor-pointer ${
                isInRoom
                  ? 'bg-white/85 hover:bg-white border border-[#C6DACB] text-[#226055]'
                  : 'bg-white/85 hover:bg-white border border-white/50 text-[#1D2D35] shadow-sm'
              }`}
            >
              <BookOpen className="w-3 h-3 text-[#0E9594]" />
              <span>Guide</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
