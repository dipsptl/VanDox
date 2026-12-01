import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInGuestAnonymously,
  signInHostWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import { checkOnDeviceNanoSupport, type AISourceTag } from './lib/hybridAi';
import {
  createBridgeRoom,
  enqueueOutboxMessage,
  joinBridgeRoom,
  loadOutboxQueue,
  MESSAGE_TTL_MS,
  purgeExpiredMessages,
  saveOutboxQueue,
  sendVoiceOrTextMessage,
} from './lib/roomService';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type {
  BridgeRoom,
  InferenceEngineState,
  LanguageCode,
  OutboxMessage,
  RoomMember,
  VoiceMessage,
} from './types/vandox';
import { Navbar, type NavSectionKey } from './components/Navbar';
import { LandingView } from './components/LandingView';
import { VoiceBridgeWorkspace } from './components/VoiceBridgeWorkspace';
import landingBackdrop from './assets/images/landing_backdrop.png';

const ACTIVE_ROOM_STORAGE_KEY = 'vandox_active_room';

function readRoomFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('room') || '';
  return raw.trim().toUpperCase();
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [activeNav, setActiveNav] = useState<NavSectionKey>('bridge');

  const [initialRoomCode] = useState<string>(() => readRoomFromUrl());
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(() => {
    const fromUrl = readRoomFromUrl();
    if (fromUrl) return null;
    try {
      return localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const [room, setRoom] = useState<BridgeRoom | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [messages, setMessages] = useState<VoiceMessage[]>([]);
  const [outbox, setOutbox] = useState<OutboxMessage[]>([]);

  const [nanoSupported, setNanoSupported] = useState(false);
  const [lastAISource, setLastAISource] = useState<AISourceTag>('on_device');
  const [infoModal, setInfoModal] = useState<'guide' | 'privacy' | null>(null);

  useEffect(() => {
    testFirestoreConnection();
    checkOnDeviceNanoSupport().then(setNanoSupported);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const engineState: InferenceEngineState = !isOnline
    ? 'offline_outbox'
    : lastAISource === 'in_cloud'
    ? 'in_cloud'
    : nanoSupported || lastAISource === 'on_device'
    ? 'on_device'
    : 'in_cloud';

  const handleReportAISource = useCallback((source: AISourceTag) => {
    if (source === 'on_device' || source === 'in_cloud') {
      setLastAISource(source);
    }
  }, []);

  useEffect(() => {
    if (!activeRoomCode) {
      setOutbox([]);
      return;
    }
    setOutbox(loadOutboxQueue(activeRoomCode));
  }, [activeRoomCode]);

  useEffect(() => {
    if (!authReady || !currentUser || !activeRoomCode) {
      setRoom(null);
      setMembers([]);
      setMessages([]);
      return;
    }

    const roomPath = `rooms/${activeRoomCode}`;
    const unsubRoom = onSnapshot(
      doc(db, roomPath),
      (snap) => {
        if (!snap.exists()) {
          setRoom(null);
          setActiveRoomCode(null);
          localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
          return;
        }
        setRoom(snap.data() as BridgeRoom);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, roomPath);
      }
    );

    const myMemberPath = `rooms/${activeRoomCode}/members/${currentUser.uid}`;
    let unsubMembers: (() => void) | null = null;
    let unsubMessages: (() => void) | null = null;

    const unsubSelfMember = onSnapshot(
      doc(db, myMemberPath),
      (selfSnap) => {
        if (!selfSnap.exists()) {
          setMembers([]);
          setMessages([]);
          return;
        }
        const selfData = selfSnap.data() as RoomMember;

        if (selfData.status === 'rejected') {
          setAuthError('Access to this voice bridge was declined by the host.');
          setActiveRoomCode(null);
          localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
          return;
        }

        if (selfData.status !== 'approved') {
          setMembers([selfData]);
          setMessages([]);
          return;
        }

        if (!unsubMembers) {
          const membersPath = `rooms/${activeRoomCode}/members`;
          unsubMembers = onSnapshot(
            collection(db, membersPath),
            (snap) => {
              const list = snap.docs.map((d) => d.data() as RoomMember);
              setMembers(list);
            },
            (error) => {
              handleFirestoreError(error, OperationType.LIST, membersPath);
            }
          );
        }

        if (!unsubMessages) {
          const messagesPath = `rooms/${activeRoomCode}/messages`;
          const q = query(
            collection(db, messagesPath),
            orderBy('createdAtMs', 'desc')
          );
          unsubMessages = onSnapshot(
            q,
            (snap) => {
              const all = snap.docs.map((d) => d.data() as VoiceMessage);
              const cutoff = Date.now() - MESSAGE_TTL_MS;
              const fresh = all.filter((m) => m.createdAtMs >= cutoff);
              setMessages(fresh);

              if (all.length > fresh.length) {
                purgeExpiredMessages(activeRoomCode, all).catch(() => {});
              }
            },
            (error) => {
              handleFirestoreError(error, OperationType.LIST, messagesPath);
            }
          );
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, myMemberPath);
      }
    );

    return () => {
      unsubRoom();
      unsubSelfMember();
      if (unsubMembers) unsubMembers();
      if (unsubMessages) unsubMessages();
    };
  }, [authReady, currentUser, activeRoomCode]);

  const flushOutbox = useCallback(async () => {
    if (!activeRoomCode || !room || !isOnline) return;
    const queued = loadOutboxQueue(activeRoomCode);
    if (queued.length === 0) return;

    const remaining: OutboxMessage[] = [];
    for (const item of queued) {
      try {
        await sendVoiceOrTextMessage(room, item.payload);
      } catch {
        remaining.push(item);
      }
    }
    saveOutboxQueue(activeRoomCode, remaining);
    setOutbox(remaining);
  }, [activeRoomCode, room, isOnline]);

  useEffect(() => {
    if (isOnline && room && outbox.length > 0) {
      flushOutbox();
    }
  }, [isOnline, room, outbox.length, flushOutbox]);

  const handleEnqueueOutbox = useCallback((item: OutboxMessage) => {
    const next = enqueueOutboxMessage(item);
    setOutbox(next);
  }, []);

  const handleGoogleHostSignIn = async () => {
    setAuthError(null);
    setIsBusy(true);
    try {
      await signInHostWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in failed. Please allow popups and try again.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateRoom = async (params: {
    roomName: string;
    hostAlias: string;
    location: string;
    language: LanguageCode;
    requireApproval: boolean;
  }) => {
    if (!auth.currentUser) {
      throw new Error('Please sign in with Google to host a bridge room.');
    }
    setIsBusy(true);
    setAuthError(null);
    try {
      const code = await createBridgeRoom({
        roomName: params.roomName,
        hostUid: auth.currentUser.uid,
        hostAlias: params.hostAlias,
        location: params.location,
        language: params.language,
        requireApproval: params.requireApproval,
      });
      localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, code);
      setActiveRoomCode(code);
      setActiveNav('bridge');
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinRoom = async (params: {
    roomCode: string;
    alias: string;
    location: string;
    language: LanguageCode;
  }) => {
    setIsBusy(true);
    setAuthError(null);
    try {
      let user = auth.currentUser;
      if (!user) {
        try {
          const cred = await signInGuestAnonymously();
          user = cred.user;
        } catch (anonErr) {
          const errMsg = anonErr instanceof Error ? anonErr.message : '';
          if (
            errMsg.includes('operation-not-allowed') ||
            errMsg.includes('admin-restricted-operation')
          ) {
            throw new Error(
              'Anonymous guest sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Enable Anonymous). Or switch to Host Room and sign in with Google.'
            );
          }
          throw anonErr;
        }
      }

      await joinBridgeRoom({
        roomCode: params.roomCode,
        uid: user.uid,
        alias: params.alias,
        location: params.location,
        language: params.language,
      });

      const normalizedCode = params.roomCode.trim().toUpperCase();
      localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, normalizedCode);
      setActiveRoomCode(normalizedCode);
      setActiveNav('bridge');
    } finally {
      setIsBusy(false);
    }
  };

  const handleLeaveRoom = () => {
    localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    setActiveRoomCode(null);
    setRoom(null);
    setMembers([]);
    setMessages([]);
    setActiveNav('bridge');
  };

  const handleSignOut = async () => {
    handleLeaveRoom();
    await signOutUser();
  };

  const handleHomeClick = () => {
    setAuthError(null);
    setInfoModal(null);
    setActiveNav('bridge');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetSession = async () => {
    setAuthError(null);
    setInfoModal(null);
    handleLeaveRoom();
    if (auth.currentUser) {
      await signOutUser();
    }
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  const currentMember =
    members.find((m) => m.uid === currentUser?.uid) || null;
  const isInRoom = Boolean(currentUser && activeRoomCode && room);

  return (
    <div
      className={`min-h-[100dvh] w-full overflow-x-clip flex flex-col justify-between relative ${
        !isInRoom && authReady
          ? 'bg-[#06141B] text-slate-900'
          : 'vandox-hero-bg text-slate-900'
      }`}
    >
      {/* Full-Page Scrollable Family Stage Backdrop on Landing */}
      {!isInRoom && authReady && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden z-0 bg-[#06141B]"
        >
          <img
            src={landingBackdrop}
            alt=""
            className="w-full h-full object-cover object-center select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#06141B]/35 via-transparent to-[#06141B]/40" />
        </div>
      )}

      {/* 1. Top Navbar */}
      <Navbar
        engineState={engineState}
        activeNav={activeNav}
        isInRoom={isInRoom}
        isSignedIn={Boolean(currentUser)}
        isOnline={isOnline}
        onSelectNav={setActiveNav}
        onOpenGuide={() => setInfoModal('guide')}
        onHomeClick={handleHomeClick}
        onSignOut={handleSignOut}
      />

      {/* 2. Main Stage */}
      <main
        className={`w-full flex-1 flex flex-col relative z-10 ${
          isInRoom
            ? isOnline
              ? 'pt-[48px] sm:pt-[52px]'
              : 'pt-[72px] sm:pt-[76px]'
            : 'pt-[68px] sm:pt-[76px]'
        }`}
      >
        {!authReady ? (
          <div className="w-full max-w-md mx-auto my-auto rounded-3xl vandox-card p-8 text-center text-sm font-semibold text-[#226055]">
            Initializing VanDox Wi-Fi Voice Bridge…
          </div>
        ) : isInRoom && room && currentUser ? (
          <VoiceBridgeWorkspace
            room={room}
            currentUid={currentUser.uid}
            currentMember={currentMember}
            members={members}
            messages={messages}
            outbox={outbox}
            isOnline={isOnline}
            activeNav={activeNav}
            onSelectNav={setActiveNav}
            onReportAISource={handleReportAISource}
            onEnqueueOutbox={handleEnqueueOutbox}
            onFlushOutbox={flushOutbox}
            onLeaveRoom={handleLeaveRoom}
          />
        ) : (
          <LandingView
            currentUser={currentUser}
            initialRoomCode={initialRoomCode}
            authError={authError}
            isBusy={isBusy}
            onGoogleHostSignIn={handleGoogleHostSignIn}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* 3. Centered Padding-Free Bottom Footer Line Directly on Background */}
      <footer
        className={`relative z-10 m-0 p-0 text-center ${
          !isInRoom && authReady
            ? 'bg-transparent text-slate-100/95 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]'
            : 'bg-[#FAFBE8]/92 backdrop-blur-md border-t border-[#226055]/15 text-[#33464D]'
        }`}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-0 text-[11px] sm:text-xs font-medium leading-tight">
          <p>#BuildHybridAI 2026 • Encrypted P2P WebRTC Audio • Auto-Deletes in 24h</p>
          <div className="flex items-center gap-3 font-semibold">
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              className={`transition-colors cursor-pointer ${
                !isInRoom && authReady
                  ? 'text-[#67E8F9] hover:text-white'
                  : 'text-[#226055] hover:text-slate-950'
              }`}
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={handleResetSession}
              className={`transition-colors cursor-pointer ${
                !isInRoom && authReady
                  ? 'text-[#FDE047] hover:text-white'
                  : 'text-[#8A6100] hover:text-slate-950'
              }`}
            >
              Reset Session
            </button>
          </div>
        </div>
      </footer>

      {/* Guide & Privacy Modal */}
      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl vandox-card p-6 text-left shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#1D2D35]">
                {infoModal === 'guide'
                  ? 'How VanDox WiFi Bridge Works'
                  : 'Privacy & 24-Hour Auto-Purge'}
              </h2>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="p-1.5 rounded-lg text-[#5B6E73] hover:bg-[#E8F5F3] hover:text-[#1D2D35] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {infoModal === 'guide' ? (
              <ol className="mt-4 space-y-3 text-xs sm:text-sm text-[#42555C] leading-relaxed">
                <li>
                  <strong className="text-[#226055]">1. Host or Join:</strong>{' '}
                  Sign in with Google to host a private circle and generate a 6-character VDX room code, or enter a code on any Wi-Fi-only device.
                </li>
                <li>
                  <strong className="text-[#226055]">2. Hybrid AI &amp; Translation:</strong>{' '}
                  Gemini Nano summarizes voice notes and checks tone locally on-device, while Gemini Cloud translates between English, ગુજરાતી, and हिन्दी.
                </li>
                <li>
                  <strong className="text-[#8A6100]">3. Offline Outbox &amp; 24h Purge:</strong>{' '}
                  Record voice notes even offline, place encrypted P2P WebRTC audio calls, and rely on automatic 24-hour self-deletion.
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-xs sm:text-sm text-[#42555C] leading-relaxed">
                <p>
                  <strong className="text-[#226055]">SIM-Free &amp; Private:</strong>{' '}
                  VanDox never requires a phone number, SIM card, or contact list upload. Access is scoped strictly by room code and Host approval.
                </p>
                <p>
                  <strong className="text-[#8A6100]">24-Hour Auto-Purge:</strong>{' '}
                  Voice notes and transcripts automatically expire and self-delete from Cloud Firestore after 24 hours, while live P2P WebRTC audio never persists on servers.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setInfoModal(null)}
              className="mt-5 w-full h-10 rounded-xl vandox-teal-btn text-xs font-bold text-white cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
