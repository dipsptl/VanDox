import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Globe,
  KeyRound,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { User } from 'firebase/auth';
import type { LanguageCode } from '../types/vandox';
import hairRobotMascot from '../assets/images/center_hair_robot_v6.png';

interface LandingViewProps {
  currentUser: User | null;
  initialRoomCode: string;
  authError: string | null;
  isBusy: boolean;
  onGoogleHostSignIn: () => Promise<void>;
  onCreateRoom: (params: {
    roomName: string;
    hostAlias: string;
    location: string;
    language: LanguageCode;
    requireApproval: boolean;
  }) => Promise<void>;
  onJoinRoom: (params: {
    roomCode: string;
    alias: string;
    location: string;
    language: LanguageCode;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

interface FeatureHighlight {
  id: 'privacy' | 'language';
  title: string;
  summary: string;
  detail: string;
  tone: 'teal' | 'gold';
}

const FEATURE_HIGHLIGHTS: FeatureHighlight[] = [
  {
    id: 'privacy',
    title: 'On-Device Privacy First',
    summary:
      'Gemini Nano summarizes notes, checks tone, and drafts quick replies locally.',
    detail:
      'Voice notes are analyzed directly on your device when Gemini Nano is available—no SIM card, carrier tracking, or external phone directory needed. All notes and transcripts automatically self-delete after 24 hours.',
    tone: 'teal',
  },
  {
    id: 'language',
    title: 'Global Language Bridge',
    summary:
      'One-tap English, Gujarati, and Hindi translation with spoken playback.',
    detail:
      'Tap any voice note or live caption to translate seamlessly between English, ગુજરાતી (Gujarati), and हिन्दी (Hindi) with instant natural speech playback.',
    tone: 'gold',
  },
];

const LANGUAGES: Array<{ code: LanguageCode; label: string }> = [
  { code: 'en', label: 'English (Bridge)' },
  { code: 'gu', label: 'ગુજરાતી (Gujarati)' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
];

export const LandingView: React.FC<LandingViewProps> = ({
  currentUser,
  initialRoomCode,
  authError,
  isBusy,
  onGoogleHostSignIn,
  onCreateRoom,
  onJoinRoom,
  onSignOut,
}) => {
  const isGoogleHost = Boolean(currentUser && !currentUser.isAnonymous);

  const [mode, setMode] = useState<'join' | 'create'>('join');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [roomName, setRoomName] = useState('Patel Family Bridge');
  const [alias, setAlias] = useState(
    currentUser?.displayName?.split(' ')[0] || 'Home Base'
  );
  const [location, setLocation] = useState('USA · Wi-Fi');
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [requireApproval, setRequireApproval] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeFeature, setActiveFeature] = useState<FeatureHighlight | null>(null);

  useEffect(() => {
    if (isGoogleHost && currentUser?.displayName && alias === 'Home Base') {
      const first = currentUser.displayName.split(' ')[0];
      if (first) setAlias(first);
    }
  }, [isGoogleHost, currentUser, alias]);

  const effectiveAlias =
    alias.trim() || currentUser?.displayName?.split(' ')[0] || 'Home Base';

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleanedCode = roomCode.trim().toUpperCase();
    if (!/^VDX-[A-Z0-9]{6}$/.test(cleanedCode)) {
      setFormError('Enter a valid 6-character code like VDX-K9P4M2.');
      return;
    }
    if (!alias.trim()) {
      setFormError('Please enter your name or device label.');
      return;
    }
    try {
      await onJoinRoom({
        roomCode: cleanedCode,
        alias: alias.trim(),
        location: location.trim() || 'Global Wi-Fi',
        language,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to join room.');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!isGoogleHost) {
      await onGoogleHostSignIn();
      return;
    }
    if (!roomName.trim()) {
      setFormError('Please enter a name for your private bridge.');
      return;
    }
    try {
      await onCreateRoom({
        roomName: roomName.trim(),
        hostAlias: effectiveAlias,
        location: location.trim() || 'USA · Wi-Fi',
        language,
        requireApproval,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create room.');
    }
  };

  return (
    <div className="relative w-full flex-1 flex flex-col justify-between overflow-x-clip">
      {/* Main Centered Column — clean, proper mobile, tablet, and desktop fit & scroll */}
      <div className="relative z-10 w-full max-w-5xl mx-auto px-3 sm:px-6 pt-2 sm:pt-4 pb-3 sm:pb-5 flex-1 flex flex-col items-center justify-between gap-3">
        {/* Crisp Hero Headline & Subtitle */}
        <div className="text-center max-w-xl mx-auto">
          <h1 className="font-display text-[21px] sm:text-3xl font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_2px_14px_rgba(0,0,0,0.75)]">
            Speak across continents{' '}
            <span className="text-[#38BDF8]">on Wi-Fi.</span>
          </h1>
          <p className="mt-0.5 sm:mt-1 text-[10.5px] sm:text-xs font-medium text-slate-200 drop-shadow-[0_1px_10px_rgba(0,0,0,0.85)]">
            Global Private &amp; SIM-Free WiFi Voice Bridge · Encrypted P2P audio &amp; voice notes
          </p>
        </div>

        {/* Lowered Full Hair Robot (with fitted 3D Teal/White Headset & real 3D hands) + 3D Login Block + Feature Cards */}
        <div className="w-full flex flex-col items-center mt-auto pt-[158px] sm:pt-[190px] space-y-2.5 sm:space-y-3">
          <div className="relative w-full max-w-[336px] sm:max-w-[388px] mx-auto">
            {/* Full Hair Robot with fitted 3D headset positioned lower behind the login block, real 3D hands framing card edges */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              aria-hidden="true"
              className="pointer-events-none select-none absolute left-1/2 -translate-x-1/2 -top-[156px] sm:-top-[188px] w-[355px] sm:w-[425px] z-10 flex justify-center"
            >
              <img
                src={hairRobotMascot}
                alt="VanDox AI Voice Bridge Robot"
                className="w-full h-auto object-contain drop-shadow-[0_12px_26px_rgba(6,20,27,0.52)]"
              />
            </motion.div>

            {/* Compact 3D Translucent Frosted Ivory Login / Join Card */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-20 w-full rounded-2xl bg-[#FCFDF9]/66 backdrop-blur-2xl border border-white/65 border-b-[4px] border-b-[#86CFC5]/85 shadow-[0_28px_54px_-12px_rgba(6,20,27,0.65),0_12px_24px_-8px_rgba(14,149,148,0.32),inset_0_2px_0_rgba(255,255,255,0.92),inset_0_-4px_10px_rgba(14,149,148,0.14)] overflow-hidden transform-gpu"
            >
            {/* Top Teal -> Gold -> Blue Gradient Rim */}
            <div
              aria-hidden="true"
              className="h-[3px] w-full bg-gradient-to-r from-[#0E9594] via-[#F5C316] to-[#0B74B8]"
            />

            <div className="p-3 sm:p-3.5 space-y-2">
              {/* Header + Join Code / Host Room Segmented Toggle pinned right */}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-[#1D2D35] truncate">
                    Enter Your Family Circle
                  </h2>
                  <p className="text-[10.5px] sm:text-[11px] text-[#5B6E73] truncate">
                    Join via 6-char code or sign in as Host
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Bridge Entry Mode"
                  className="inline-flex items-center p-0.5 rounded-lg border border-[#BFE2DD] bg-[#F2FAF9] shrink-0"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'join'}
                    onClick={() => {
                      setFormError(null);
                      setMode('join');
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      mode === 'join'
                        ? 'bg-gradient-to-r from-[#0E9594] to-[#0B74B8] text-white shadow-sm'
                        : 'text-[#1D2D35]/80 hover:text-[#1D2D35]'
                    }`}
                  >
                    Join Code
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'create'}
                    onClick={() => {
                      setFormError(null);
                      setMode('create');
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      mode === 'create'
                        ? 'bg-gradient-to-r from-[#0E9594] to-[#0B74B8] text-white shadow-sm'
                        : 'text-[#1D2D35]/80 hover:text-[#1D2D35]'
                    }`}
                  >
                    Host Room
                  </button>
                </div>
              </div>

            {(authError || formError) && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800"
              >
                {formError || authError}
              </div>
            )}

            {mode === 'join' ? (
              <form onSubmit={handleJoinSubmit} className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  <div className="min-w-0">
                    <label
                      htmlFor="join-room-code"
                      className="block text-[10px] sm:text-[10.5px] font-semibold text-[#1D2D35] mb-0.5 truncate"
                    >
                      6-Char Room Code
                    </label>
                    <div className="relative">
                      <KeyRound className="w-3.5 h-3.5 text-[#0E9594] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="join-room-code"
                        type="text"
                        maxLength={10}
                        value={roomCode}
                        onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                        placeholder="VDX-K9P4M2"
                        className="w-full rounded-xl border border-[#8ED5CC]/90 bg-white/80 pl-7 pr-1.5 py-1.5 text-[11px] sm:text-xs font-mono-code font-semibold uppercase tracking-wide text-[#1D2D35] placeholder:text-[#7A8C91] shadow-[inset_0_1.5px_3px_rgba(15,40,46,0.08)] focus:border-[#0E9594] focus:bg-white/95 focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="join-language"
                      className="block text-[10px] sm:text-[10.5px] font-semibold text-[#1D2D35] mb-0.5 truncate"
                    >
                      Language
                    </label>
                    <select
                      id="join-language"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                      className="w-full rounded-xl border border-white/75 bg-white/80 px-2 py-1.5 text-[11px] sm:text-xs font-medium text-[#1D2D35] shadow-[inset_0_1.5px_3px_rgba(15,40,46,0.08)] focus:border-[#0E9594] focus:bg-white/95 focus:outline-none cursor-pointer"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  <div className="min-w-0">
                    <label
                      htmlFor="join-alias"
                      className="block text-[10px] sm:text-[10.5px] font-semibold text-[#1D2D35] mb-0.5 truncate"
                    >
                      Device Label
                    </label>
                    <input
                      id="join-alias"
                      type="text"
                      maxLength={40}
                      value={alias}
                      onChange={(e) => setAlias(e.target.value)}
                      placeholder="Home Base"
                      className="w-full rounded-xl border border-white/75 bg-white/80 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs text-[#1D2D35] placeholder:text-[#7A8C91] shadow-[inset_0_1.5px_3px_rgba(15,40,46,0.08)] focus:border-[#0E9594] focus:bg-white/95 focus:outline-none"
                      required
                    />
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="join-location"
                      className="block text-[10px] sm:text-[10.5px] font-semibold text-[#1D2D35] mb-0.5 truncate"
                    >
                      Location
                    </label>
                    <input
                      id="join-location"
                      type="text"
                      maxLength={40}
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="USA · Wi-Fi"
                      className="w-full rounded-xl border border-white/75 bg-white/80 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs text-[#1D2D35] placeholder:text-[#7A8C91] shadow-[inset_0_1.5px_3px_rgba(15,40,46,0.08)] focus:border-[#0E9594] focus:bg-white/95 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full rounded-xl bg-gradient-to-r from-[#0E9594] via-[#0B86A8] to-[#0B74B8] hover:brightness-105 text-white font-bold py-2 text-xs shadow-[0_8px_18px_-4px_rgba(11,116,184,0.48),inset_0_1px_0_rgba(255,255,255,0.42)] border-b-2 border-[#085587] active:translate-y-[1px] flex items-center justify-center gap-2 disabled:opacity-60 transition cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>{isBusy ? 'Connecting…' : 'Join Family Bridge'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreateSubmit} className="space-y-2">
                {!isGoogleHost ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      setFormError(null);
                      await onGoogleHostSignIn();
                    }}
                    className="w-full h-8 rounded-xl bg-white/85 hover:bg-white border border-white/75 text-[#1D2D35] px-3 text-[11.5px] font-semibold shadow-[0_4px_10px_-4px_rgba(15,40,46,0.18),inset_0_1px_0_rgba(255,255,255,0.9)] flex items-center justify-center gap-2 disabled:opacity-60 transition cursor-pointer"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>
                      {isBusy ? 'Signing in…' : 'Continue with Google (Host Bridge)'}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#BEE3DE] bg-[#EDF8F6]/85 px-2.5 py-1 text-[11px] text-[#1D2D35]">
                    <span className="font-semibold truncate">
                      Host: {currentUser?.displayName || currentUser?.email}
                    </span>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="font-semibold text-[#0E9594] hover:underline shrink-0 cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  <div className="min-w-0">
                    <label
                      htmlFor="host-room-name"
                      className="block text-[10px] sm:text-[10.5px] font-semibold text-[#1D2D35] mb-0.5 truncate"
                    >
                      Private Bridge Name
                    </label>
                    <input
                      id="host-room-name"
                      type="text"
                      maxLength={64}
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder="Patel Family Bridge"
                      className="w-full rounded-xl border border-white/75 bg-white/80 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs text-[#1D2D35] placeholder:text-[#7A8C91] shadow-[inset_0_1.5px_3px_rgba(15,40,46,0.08)] focus:border-[#0E9594] focus:bg-white/95 focus:outline-none"
                      required
                    />
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="host-language"
                      className="block text-[10px] sm:text-[10.5px] font-semibold text-[#1D2D35] mb-0.5 truncate"
                    >
                      Language
                    </label>
                    <select
                      id="host-language"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                      className="w-full rounded-xl border border-white/75 bg-white/80 px-2 py-1.5 text-[11px] sm:text-xs font-medium text-[#1D2D35] shadow-[inset_0_1.5px_3px_rgba(15,40,46,0.08)] focus:border-[#0E9594] focus:bg-white/95 focus:outline-none cursor-pointer"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
                  <div className="min-w-0">
                    <label
                      htmlFor="host-alias"
                      className="block text-[10px] sm:text-[10.5px] font-semibold text-[#1D2D35] mb-0.5 truncate"
                    >
                      Device Label
                    </label>
                    <input
                      id="host-alias"
                      type="text"
                      maxLength={40}
                      value={alias}
                      onChange={(e) => setAlias(e.target.value)}
                      placeholder="Home Base"
                      className="w-full rounded-xl border border-white/75 bg-white/80 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs text-[#1D2D35] placeholder:text-[#7A8C91] shadow-[inset_0_1.5px_3px_rgba(15,40,46,0.08)] focus:border-[#0E9594] focus:bg-white/95 focus:outline-none"
                      required
                    />
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="host-location"
                      className="block text-[10px] sm:text-[10.5px] font-semibold text-[#1D2D35] mb-0.5 truncate"
                    >
                      Location
                    </label>
                    <input
                      id="host-location"
                      type="text"
                      maxLength={40}
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="USA · Wi-Fi"
                      className="w-full rounded-xl border border-white/75 bg-white/80 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs text-[#1D2D35] placeholder:text-[#7A8C91] shadow-[inset_0_1.5px_3px_rgba(15,40,46,0.08)] focus:border-[#0E9594] focus:bg-white/95 focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-xl border border-white/65 bg-[#F2FAF9]/75 px-2.5 py-1 cursor-pointer">
                  <span className="flex items-center gap-2 text-[10.5px] font-semibold text-[#1D2D35]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0E9594] shrink-0" />
                    <span>Require Host Approval</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={requireApproval}
                    onChange={(e) => setRequireApproval(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#0E9594]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full rounded-xl bg-gradient-to-r from-[#0E9594] via-[#0B86A8] to-[#0B74B8] hover:brightness-105 text-white font-bold py-2 text-xs shadow-[0_8px_18px_-4px_rgba(11,116,184,0.48),inset_0_1px_0_rgba(255,255,255,0.42)] border-b-2 border-[#085587] active:translate-y-[1px] flex items-center justify-center gap-2 disabled:opacity-60 transition cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>
                    {isBusy
                      ? 'Creating Bridge…'
                      : isGoogleHost
                      ? 'Create Family Bridge'
                      : 'Sign In & Create Bridge'}
                  </span>
                </button>
              </form>
            )}
            </div>
          </motion.section>
          </div>

          {/* Bottom Two Compact 3D Translucent Feature Cards Matched to Login Block Width — Zero Overlap */}
          <div className="relative z-20 w-full max-w-[336px] sm:max-w-[388px] mx-auto grid grid-cols-2 gap-1.5 sm:gap-2.5">
            {FEATURE_HIGHLIGHTS.map((item) => {
              const isTeal = item.tone === 'teal';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveFeature(item)}
                  className={`text-left rounded-xl px-2 sm:px-2.5 py-2 backdrop-blur-xl border border-white/60 shadow-[0_12px_26px_-10px_rgba(6,20,27,0.45),inset_0_1px_0_rgba(255,255,255,0.75)] transition-all hover:-translate-y-0.5 flex items-start gap-1.5 sm:gap-2 cursor-pointer ${
                    isTeal
                      ? 'bg-[#EBF7EF]/78 border-b-2 border-b-[#9FD4B6]/85 hover:border-[#0E9594]'
                      : 'bg-[#FAF3D6]/78 border-b-2 border-b-[#DFC67A]/85 hover:border-[#D9A306]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg flex items-center justify-center shrink-0 shadow-sm mt-0.5 ${
                      isTeal
                        ? 'bg-[#1D8C78] text-white'
                        : 'bg-[#F5C316] text-[#1D2D35]'
                    }`}
                  >
                    {isTeal ? (
                      <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                    ) : (
                      <Globe className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-[9.5px] sm:text-[10.5px] font-bold text-[#1D2D35] leading-tight">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-[8.5px] sm:text-[9.5px] text-[#354950] leading-snug">
                      {item.summary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Feature Detail Modal */}
      <AnimatePresence>
        {activeFeature && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="w-full max-w-md vandox-card rounded-3xl p-6 text-left shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#1D2D35]">
                  {activeFeature.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveFeature(null)}
                  className="p-1.5 rounded-lg text-[#5B6E73] hover:bg-[#E8F5F3] cursor-pointer"
                  aria-label="Close feature info"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-xs sm:text-sm text-[#42555C] leading-relaxed">
                {activeFeature.detail}
              </p>
              <button
                type="button"
                onClick={() => setActiveFeature(null)}
                className="mt-5 w-full h-10 rounded-xl vandox-teal-btn text-xs font-bold text-white cursor-pointer"
              >
                Got It
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
