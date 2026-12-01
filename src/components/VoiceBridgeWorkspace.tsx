import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Languages,
  Loader2,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneOff,
  RefreshCw,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Square,
  Trash2,
  UserCheck,
  Users,
  UserX,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { NavSectionKey } from './Navbar';
import { useWebRTC } from '../hooks/useWebRTC';
import {
  summarizeAndCheckTone,
  transcribeAudioBase64,
  translateMessageText,
  type AISourceTag,
} from '../lib/hybridAi';
import {
  approveOrRejectMember,
  deleteVoiceMessage,
  MAX_AUDIO_BASE64_LEN,
  MAX_RECORDING_SEC,
  sendVoiceOrTextMessage,
  updateMessageTranslation,
  updateRoomRequireApproval,
} from '../lib/roomService';
import type {
  BridgeRoom,
  LanguageCode,
  OutboxMessage,
  RoomMember,
  VoiceMessage,
  VoiceMessagePayload,
} from '../types/vandox';

interface VoiceBridgeWorkspaceProps {
  room: BridgeRoom;
  currentUid: string;
  currentMember: RoomMember | null;
  members: RoomMember[];
  messages: VoiceMessage[];
  outbox: OutboxMessage[];
  isOnline: boolean;
  activeNav: NavSectionKey;
  onSelectNav: (nav: NavSectionKey) => void;
  onReportAISource: (source: AISourceTag) => void;
  onEnqueueOutbox: (item: OutboxMessage) => void;
  onFlushOutbox: () => Promise<void> | void;
  onLeaveRoom: () => void;
}

interface RecordedClip {
  audioBase64: string;
  audioMimeType: string;
  durationSec: number;
  previewUrl: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const LANG_SHORT: Record<LanguageCode, string> = {
  en: 'EN',
  gu: 'ગુજ',
  hi: 'हिं',
};

const LANG_LABELS: Record<LanguageCode, string> = {
  en: 'English',
  gu: 'ગુજરાતી',
  hi: 'हिन्दी',
};

const TTS_LOCALES: Record<LanguageCode, string> = {
  en: 'en-US',
  gu: 'gu-IN',
  hi: 'hi-IN',
};

function formatClock(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Now';
  }
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio clip.'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export const VoiceBridgeWorkspace: React.FC<VoiceBridgeWorkspaceProps> = ({
  room,
  currentUid,
  currentMember,
  members,
  messages,
  outbox,
  isOnline,
  activeNav,
  onSelectNav,
  onReportAISource,
  onEnqueueOutbox,
  onFlushOutbox,
  onLeaveRoom,
}) => {
  const isHost = room.hostUid === currentUid;
  const isApproved = Boolean(currentMember && currentMember.status === 'approved');
  const deviceAlias = currentMember?.alias || 'Family Device';
  const preferredLang: LanguageCode = currentMember?.language || 'en';

  const approvedMembers = useMemo(
    () => members.filter((m) => m.status === 'approved'),
    [members]
  );
  const otherMembers = useMemo(
    () => approvedMembers.filter((m) => m.uid !== currentUid),
    [approvedMembers, currentUid]
  );
  const knockingMembers = useMemo(
    () => members.filter((m) => m.status === 'knocking'),
    [members]
  );

  // Chronological order (oldest -> newest) for natural WhatsApp-style chat scroll
  const chatMessages = useMemo(() => [...messages].reverse(), [messages]);

  // WebRTC P2P Audio Call hook
  const {
    remoteAudioRef,
    callState,
    activeCall,
    isMuted,
    micError,
    startCall,
    answerCall,
    declineCall,
    endCall,
    toggleMute,
  } = useWebRTC({
    roomCode: room.code,
    currentUid,
    deviceAlias,
    isApproved,
  });

  // UI & Modal state
  const [showSettings, setShowSettings] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [togglingApproval, setTogglingApproval] = useState(false);

  // Chat composer state
  const [recipientUid, setRecipientUid] = useState<string>('all');
  const [draftText, setDraftText] = useState<string>('');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSec, setRecordingSec] = useState<number>(0);
  const [recordedClip, setRecordedClip] = useState<RecordedClip | null>(null);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [kindnessReminder, setKindnessReminder] = useState<{
    note: string;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef<number>(0);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Message translation & speech state
  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>({});
  const [localTranslations, setLocalTranslations] = useState<
    Record<string, { translation: string; lang: LanguageCode }>
  >({});
  const [openTranslateId, setOpenTranslateId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  // Simple AI Language Translator Helper state
  const [quickTrText, setQuickTrText] = useState('Hello family, how is everyone doing today?');
  const [quickTrLang, setQuickTrLang] = useState<LanguageCode>('gu');
  const [quickTrResult, setQuickTrResult] = useState<string>('');
  const [quickTrBusy, setQuickTrBusy] = useState(false);

  const isChatView = activeNav === 'bridge' || activeNav === 'chats';

  // Auto-scroll chat to newest message
  useEffect(() => {
    if (isChatView) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages.length, isChatView]);

  // Clean up recording & TTS on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
      }
      if (recordStreamRef.current) {
        recordStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordedClip?.previewUrl) {
        URL.revokeObjectURL(recordedClip.previewUrl);
      }
    };
  }, [recordedClip]);

  const handleCopy = async (kind: 'code' | 'link') => {
    const value =
      kind === 'code'
        ? room.code
        : `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setWorkspaceNotice(`${kind === 'code' ? 'Room Code' : 'Invite Link'}: ${value}`);
    }
  };

  const handleToggleApproval = async () => {
    if (!isHost || togglingApproval) return;
    setTogglingApproval(true);
    setWorkspaceError(null);
    try {
      await updateRoomRequireApproval(room.code, !room.requireApproval);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to update room setting.'
      );
    } finally {
      setTogglingApproval(false);
    }
  };

  const handleMemberDecision = async (
    targetUid: string,
    decision: 'approved' | 'rejected'
  ) => {
    setWorkspaceError(null);
    try {
      await approveOrRejectMember(room.code, targetUid, decision);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to update request.'
      );
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setWorkspaceError(null);
    setWorkspaceNotice(null);
    setKindnessReminder(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setWorkspaceError(
        'Voice recording is unavailable here. You can type and send text messages below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      recordStreamRef.current = stream;
      recordChunksRef.current = [];
      recordSecondsRef.current = 0;
      setRecordingSec(0);

      if (recordedClip?.previewUrl) {
        URL.revokeObjectURL(recordedClip.previewUrl);
      }
      setRecordedClip(null);

      const mimeType = pickSupportedRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, {
            mimeType,
            audioBitsPerSecond: 32000,
          })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (recordStreamRef.current) {
          recordStreamRef.current.getTracks().forEach((t) => t.stop());
          recordStreamRef.current = null;
        }
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(recordChunksRef.current, { type: finalMime });
        const finalSec = Math.max(1, Math.min(MAX_RECORDING_SEC, recordSecondsRef.current));

        if (blob.size === 0) {
          setWorkspaceError('No audio captured. Please speak closer to the mic.');
          return;
        }

        try {
          const base64 = await blobToBase64(blob);
          if (base64.length > MAX_AUDIO_BASE64_LEN) {
            setWorkspaceError('Recording was slightly too long. Keep clips under 30 seconds.');
            return;
          }
          const previewUrl = URL.createObjectURL(blob);
          setRecordedClip({
            audioBase64: base64,
            audioMimeType: finalMime.split(';')[0] || 'audio/webm',
            durationSec: finalSec,
            previewUrl,
          });
        } catch (err) {
          setWorkspaceError(
            err instanceof Error ? err.message : 'Unable to save recorded audio.'
          );
        }
      };

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.continuous = true;
          rec.interimResults = false;
          rec.lang = TTS_LOCALES[preferredLang];
          rec.onresult = (event) => {
            let captured = '';
            for (let i = event.resultIndex; i < event.results.length; i += 1) {
              if (event.results[i].isFinal) {
                captured += `${event.results[i][0].transcript} `;
              }
            }
            if (captured.trim()) {
              setDraftText((prev) =>
                `${prev ? `${prev.trim()} ` : ''}${captured.trim()}`.slice(0, 1200)
              );
            }
          };
          rec.onerror = () => {};
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // ignore
        }
      }

      recorder.start(250);
      setIsRecording(true);

      recordTimerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordingSec(recordSecondsRef.current);
        if (recordSecondsRef.current >= MAX_RECORDING_SEC) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setWorkspaceError(
        'Microphone permission denied. Allow mic access or send a text message.'
      );
    }
  };

  const clearRecordedClip = () => {
    if (recordedClip?.previewUrl) {
      URL.revokeObjectURL(recordedClip.previewUrl);
    }
    setRecordedClip(null);
    setRecordingSec(0);
  };

  const handleSendNote = async (bypassKindness = false) => {
    setWorkspaceError(null);
    setWorkspaceNotice(null);

    if (!recordedClip && !draftText.trim()) {
      return;
    }

    setIsSending(true);
    try {
      let transcriptText = draftText.trim().slice(0, 1200);

      if (!transcriptText && recordedClip && isOnline) {
        const stt = await transcribeAudioBase64(
          recordedClip.audioBase64,
          recordedClip.audioMimeType
        );
        if (stt.transcript) {
          transcriptText = stt.transcript.slice(0, 1200);
          onReportAISource(stt.aiSource);
        }
      }

      const analysis = await summarizeAndCheckTone(transcriptText);
      onReportAISource(analysis.aiSource);

      if (analysis.kindnessStatus === 'gentle_reminder' && !bypassKindness) {
        setKindnessReminder({ note: analysis.kindnessNote });
        setIsSending(false);
        return;
      }

      const recipientMember =
        recipientUid === 'all'
          ? null
          : approvedMembers.find((m) => m.uid === recipientUid) || null;

      const createdAtMs = Date.now();
      const id = `msg_${createdAtMs}_${Math.random().toString(36).slice(2, 7)}`;

      const payload: VoiceMessagePayload = {
        id,
        senderUid: currentUid,
        senderAlias: deviceAlias.slice(0, 48),
        recipientUid: recipientMember ? recipientMember.uid : 'all',
        recipientAlias: recipientMember ? recipientMember.alias : 'Everyone',
        audioBase64: recordedClip?.audioBase64 || '',
        audioMimeType: recordedClip?.audioMimeType || '',
        durationSec: recordedClip?.durationSec || 0,
        transcript: transcriptText,
        summary: analysis.summary.slice(0, 400),
        translation: '',
        translatedLang: '',
        kindnessStatus: analysis.kindnessStatus,
        kindnessNote: analysis.kindnessNote.slice(0, 240),
        aiSource: analysis.aiSource,
        createdAtMs,
      };

      if (isOnline) {
        await sendVoiceOrTextMessage(room, payload);
      } else {
        onEnqueueOutbox({
          id,
          roomCode: room.code,
          createdAtMs,
          payload,
        });
        setWorkspaceNotice('Saved offline — will send automatically when Wi-Fi returns.');
      }

      setDraftText('');
      setKindnessReminder(null);
      clearRecordedClip();
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to send message.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleTranslateMessage = async (
    msg: VoiceMessage,
    targetLang: LanguageCode
  ) => {
    const sourceText = msg.transcript || msg.summary;
    if (!sourceText) return;

    setTranslatingIds((prev) => ({ ...prev, [msg.id]: true }));
    setWorkspaceError(null);
    try {
      const res = await translateMessageText(sourceText, targetLang);
      onReportAISource(res.aiSource);
      setLocalTranslations((prev) => ({
        ...prev,
        [msg.id]: { translation: res.translation, lang: targetLang },
      }));
      setOpenTranslateId(null);
      if (isOnline) {
        await updateMessageTranslation(
          room.code,
          msg.id,
          res.translation,
          targetLang
        );
      }
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to translate message.'
      );
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [msg.id]: false }));
    }
  };

  const handleSpeakText = (
    msgId: string,
    text: string,
    lang: LanguageCode
  ) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setWorkspaceError('Audio playback is not supported in this browser.');
      return;
    }
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = TTS_LOCALES[lang];
    utterance.rate = 0.96;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const handleDeleteMessage = async (msgId: string) => {
    setWorkspaceError(null);
    try {
      await deleteVoiceMessage(room.code, msgId);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to delete message.'
      );
    }
  };

  // Waiting for Host Approval view
  if (!isApproved) {
    return (
      <div className="w-full max-w-md mx-auto my-auto px-4 py-8">
        <div className="vandox-card rounded-3xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E8F5F3] border border-[#BEE3DE] flex items-center justify-center text-[#0E9594]">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-bold text-amber-800">
              <Loader2 className="w-3 h-3 animate-spin" />
              Waiting for Host Approval
            </span>
            <h2 className="mt-3 font-display text-xl font-bold text-[#1D2D35]">
              Joining {room.name}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#52656A]">
              Device <strong className="text-[#1D2D35]">{deviceAlias}</strong> is waiting in{' '}
              <span className="font-mono-code font-bold text-[#0E9594]">{room.code}</span>. Once{' '}
              <strong>{room.hostName}</strong> approves, Chats and Calls open right away.
            </p>
          </div>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="w-full h-11 rounded-xl border border-[#CFDAD2] bg-white hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-xs font-bold text-[#1D2D35] flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Cancel &amp; Leave</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto px-2.5 sm:px-5 py-2.5 sm:py-4 flex-1 flex flex-col gap-2.5 sm:gap-3">
      {/* Hidden audio element for incoming P2P WebRTC call */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Clean WhatsApp-Style Top Room Header */}
      <section className="vandox-card rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-base sm:text-lg font-extrabold text-[#1D2D35] truncate">
              {room.name}
            </h1>
            <button
              type="button"
              onClick={() => handleCopy('code')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#E8F5F3] hover:bg-[#D7EEEA] border border-[#BEE3DE] px-2 py-0.5 font-mono-code text-[11px] font-bold text-[#0E9594] shrink-0 cursor-pointer"
              title="Tap to copy room code"
            >
              <span>{copiedType === 'code' ? 'Copied!' : room.code}</span>
              <Copy className="w-3 h-3" />
            </button>
          </div>
          <p className="text-[11px] text-[#52656A] truncate">
            {approvedMembers.length} {approvedMembers.length === 1 ? 'person' : 'people'} in circle
            {outbox.length > 0 ? ` · ${outbox.length} queued offline` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleCopy('link')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFDAD2] bg-white hover:bg-[#F2FAF9] px-2.5 sm:px-3 py-2 text-xs font-semibold text-[#1D2D35] cursor-pointer"
            title="Copy Invite Link"
          >
            {copiedType === 'link' ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <Share2 className="w-4 h-4 text-[#0E9594]" />
            )}
            <span className="hidden sm:inline">
              {copiedType === 'link' ? 'Copied!' : 'Invite'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#CFDAD2] bg-white hover:bg-[#F2FAF9] text-[#1D2D35] cursor-pointer relative"
            aria-label="Room Settings"
            title="Room Settings"
          >
            <Settings className="w-4 h-4" />
            {knockingMembers.length > 0 && isHost && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
                {knockingMembers.length}
              </span>
            )}
          </button>
        </div>
      </section>

      {/* Simple 2-Part WhatsApp Tabs: CHATS & CALLS */}
      <div
        role="tablist"
        aria-label="Chats and Calls"
        className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#E8F1E1] border border-[#CFDDC4] shadow-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isChatView}
          onClick={() => onSelectNav('chats')}
          className={`h-11 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
            isChatView
              ? 'bg-gradient-to-r from-[#0E9594] to-[#0B74B8] text-white shadow-md'
              : 'text-[#354950] hover:bg-white/60'
          }`}
        >
          <MessageCircle className="w-4 h-4" />
          <span>Chats</span>
          {messages.length > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                isChatView
                  ? 'bg-white/25 text-white'
                  : 'bg-[#0E9594]/15 text-[#0E9594]'
              }`}
            >
              {messages.length}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeNav === 'calls'}
          onClick={() => onSelectNav('calls')}
          className={`h-11 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
            activeNav === 'calls'
              ? 'bg-gradient-to-r from-[#0E9594] to-[#0B74B8] text-white shadow-md'
              : 'text-[#354950] hover:bg-white/60'
          }`}
        >
          <Phone className="w-4 h-4" />
          <span>Calls</span>
          {callState !== 'idle' && (
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          )}
        </button>
      </div>

      {/* Host Pending Join Request Banner (1-Tap Approve/Decline) */}
      {isHost && knockingMembers.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50/95 p-3 shadow-sm space-y-2">
          {knockingMembers.map((km) => (
            <div
              key={km.uid}
              className="flex items-center justify-between gap-2 rounded-xl bg-white border border-amber-200 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#1D2D35] truncate">
                  {km.alias} wants to join
                </p>
                <p className="text-[11px] text-[#52656A] truncate">
                  {km.location} • {LANG_LABELS[km.language]}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleMemberDecision(km.uid, 'approved')}
                  className="inline-flex items-center gap-1 rounded-lg vandox-teal-btn px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleMemberDecision(km.uid, 'rejected')}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-xs font-bold text-rose-700 cursor-pointer"
                >
                  <UserX className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Alerts */}
      {(workspaceError || micError) && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800 flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {workspaceError || micError}
          </span>
          <button
            type="button"
            onClick={() => setWorkspaceError(null)}
            className="font-bold underline shrink-0 cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {workspaceNotice && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            {workspaceNotice}
          </span>
          <button
            type="button"
            onClick={() => setWorkspaceNotice(null)}
            className="font-bold underline shrink-0 cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* Active / Ringing Call Banner */}
      {callState !== 'idle' && activeCall && (
        <section className="rounded-2xl border border-[#0E9594]/40 bg-gradient-to-r from-[#0E4D48] to-[#0B4F6C] text-white p-3.5 sm:p-4 shadow-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <PhoneCall
                className={`w-5 h-5 ${
                  callState === 'ringing' || callState === 'calling'
                    ? 'animate-pulse text-[#FACC15]'
                    : 'text-emerald-300'
                }`}
              />
            </div>
            <div>
              <p className="font-display text-sm sm:text-base font-bold">
                {callState === 'ringing'
                  ? `Incoming Call from ${activeCall.caller}`
                  : callState === 'calling'
                  ? `Calling ${activeCall.callee}…`
                  : `On Call • ${
                      activeCall.callerUid === currentUid
                        ? activeCall.callee
                        : activeCall.caller
                    }`}
              </p>
              <p className="text-[11px] text-slate-200">
                Wi-Fi Encrypted Audio Call
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {callState === 'ringing' ? (
              <>
                <button
                  type="button"
                  onClick={answerCall}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs font-bold text-slate-950 cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                  Accept
                </button>
                <button
                  type="button"
                  onClick={declineCall}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  Decline
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMute}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {isMuted ? (
                    <MicOff className="w-4 h-4 text-amber-300" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                  {isMuted ? 'Unmute' : 'Mute'}
                </button>
                <button
                  type="button"
                  onClick={endCall}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  End Call
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* ================================================================== */}
      {/* PART 1: CHATS / BRIDGE (WhatsApp-Style Messages + 1-Tap Voice)     */}
      {/* ================================================================== */}
      {isChatView && (
        <section className="vandox-card rounded-3xl flex-1 flex flex-col overflow-hidden min-h-[420px] max-h-[calc(100dvh-210px)]">
          {/* Scrollable Chat Thread */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5 bg-[#F2F7F1]/70">
            {chatMessages.length === 0 && outbox.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-8 space-y-2">
                <div className="w-12 h-12 rounded-full bg-[#E8F5F3] flex items-center justify-center text-[#0E9594]">
                  <MessageCircle className="w-6 h-6" />
                </div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#1D2D35]">
                  Say hello to {room.name}
                </h2>
                <p className="text-xs text-[#52656A] max-w-xs">
                  Type a message below or tap the mic to send a quick voice note.
                </p>
              </div>
            ) : (
              <>
                {chatMessages.map((msg) => {
                  const isMine = msg.senderUid === currentUid;
                  const canDelete = isMine || isHost;
                  const localTr = localTranslations[msg.id];
                  const activeTranslation =
                    localTr?.translation || msg.translation || '';
                  const activeTranslatedLang =
                    localTr?.lang || msg.translatedLang || '';
                  const spokenText =
                    activeTranslation || msg.transcript || msg.summary;
                  const spokenLang: LanguageCode =
                    activeTranslatedLang || preferredLang;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[86%] sm:max-w-[74%] rounded-2xl px-3.5 py-2.5 shadow-sm border ${
                          isMine
                            ? 'bg-[#DCF7ED] border-[#B4E6D4] rounded-br-sm text-[#14292B]'
                            : 'bg-white border-[#DCE6DF] rounded-bl-sm text-[#1D2D35]'
                        }`}
                      >
                        {/* Sender Name (if not mine or directed to someone) */}
                        {(!isMine || msg.recipientUid !== 'all') && (
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[11px] font-bold text-[#0E9594]">
                              {isMine ? 'You' : msg.senderAlias}
                              {msg.recipientUid !== 'all'
                                ? ` → ${msg.recipientAlias}`
                                : ''}
                            </span>
                          </div>
                        )}

                        {/* Voice Audio Player */}
                        {msg.audioBase64 && (
                          <div className="mb-1.5">
                            <audio
                              controls
                              preload="metadata"
                              src={`data:${msg.audioMimeType || 'audio/webm'};base64,${msg.audioBase64}`}
                              className="w-full min-w-[210px] sm:min-w-[250px] h-9"
                            />
                          </div>
                        )}

                        {/* Message Text / Voice Transcript */}
                        {(msg.transcript || msg.summary) && (
                          <p className="text-[13px] sm:text-sm leading-snug whitespace-pre-wrap break-words">
                            {msg.transcript || msg.summary}
                          </p>
                        )}

                        {/* Translation Output */}
                        {activeTranslation && (
                          <div className="mt-1.5 pt-1.5 border-t border-black/10 text-xs text-[#1D2D35]">
                            <span className="text-[10px] font-bold text-[#8A6100] block">
                              {activeTranslatedLang
                                ? LANG_LABELS[activeTranslatedLang]
                                : 'Translated'}
                            </span>
                            <p className="font-medium mt-0.5">{activeTranslation}</p>
                          </div>
                        )}

                        {/* Compact Bubble Footer: Time + Translate + Listen + Delete */}
                        <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2 text-[10.5px] text-[#52656A]">
                          {(msg.transcript || msg.summary) && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenTranslateId(
                                  openTranslateId === msg.id ? null : msg.id
                                )
                              }
                              className="inline-flex items-center gap-0.5 hover:text-[#0E9594] font-semibold cursor-pointer"
                              title="Translate message"
                            >
                              <Languages className="w-3 h-3" />
                              <span>Translate</span>
                            </button>
                          )}

                          {spokenText && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSpeakText(msg.id, spokenText, spokenLang)
                              }
                              className="inline-flex items-center gap-0.5 hover:text-[#0E9594] font-semibold cursor-pointer"
                              title="Read aloud"
                            >
                              {speakingMsgId === msg.id ? (
                                <>
                                  <VolumeX className="w-3 h-3 text-rose-600" />
                                  <span className="text-rose-600">Stop</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3 h-3" />
                                  <span>Listen</span>
                                </>
                              )}
                            </button>
                          )}

                          <span>{formatClock(msg.createdAtMs)}</span>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(msg.id)}
                              className="hover:text-rose-600 cursor-pointer"
                              aria-label="Delete message"
                              title="Delete"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Language Picker Pop-in when user taps Translate */}
                        {openTranslateId === msg.id && (
                          <div className="mt-2 pt-2 border-t border-black/10 flex items-center gap-1.5">
                            {(['en', 'gu', 'hi'] as const).map((lang) => (
                              <button
                                key={lang}
                                type="button"
                                disabled={Boolean(translatingIds[msg.id])}
                                onClick={() => handleTranslateMessage(msg, lang)}
                                className="rounded-lg border border-[#CFDAD2] bg-white hover:bg-[#E8F5F3] px-2.5 py-1 text-[11px] font-bold text-[#1D2D35] cursor-pointer"
                              >
                                {translatingIds[msg.id] ? '…' : LANG_SHORT[lang]}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Offline Queued Bubbles */}
                {outbox.map((item) => (
                  <div key={item.id} className="flex flex-col items-end opacity-80">
                    <div className="max-w-[82%] rounded-2xl rounded-br-sm px-3.5 py-2 bg-amber-50 border border-amber-200 text-xs text-amber-950">
                      <p>{item.payload.transcript || 'Voice note queued'}</p>
                      <span className="text-[10px] font-semibold text-amber-700">
                        Waiting for Wi-Fi…
                      </span>
                    </div>
                  </div>
                ))}
              </>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Gentle Reminder Banner (only if triggered) */}
          {kindnessReminder && (
            <div className="border-t border-amber-200 bg-amber-50 px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="text-amber-950 font-medium">{kindnessReminder.note}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSendNote(true)}
                  className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  Send Anyway
                </button>
                <button
                  type="button"
                  onClick={() => setKindnessReminder(null)}
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 cursor-pointer"
                >
                  Edit
                </button>
              </div>
            </div>
          )}

          {/* WhatsApp-Style Bottom Chat Input Bar */}
          <div className="border-t border-[#D6E3D7] bg-white/95 p-2.5 sm:p-3 space-y-2">
            {/* Recipient Pill when multiple family members exist */}
            {otherMembers.length > 0 && (
              <div className="flex items-center gap-2 text-[11px] text-[#52656A] px-1">
                <span className="font-semibold">To:</span>
                <select
                  aria-label="Send message to"
                  value={recipientUid}
                  onChange={(e) => setRecipientUid(e.target.value)}
                  className="rounded-lg border border-[#D6E0DA] bg-[#F7FAF6] px-2 py-0.5 text-[11px] font-semibold text-[#1D2D35] focus:outline-none cursor-pointer"
                >
                  <option value="all">Everyone ({approvedMembers.length})</option>
                  {otherMembers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.alias}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Recorded Clip Preview Bar */}
            {recordedClip && !isRecording && (
              <div className="flex items-center gap-2 rounded-xl bg-[#F2FAF9] border border-[#BEE3DE] px-2.5 py-1.5">
                <audio controls src={recordedClip.previewUrl} className="flex-1 h-8" />
                <button
                  type="button"
                  onClick={clearRecordedClip}
                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  aria-label="Discard voice clip"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {isRecording ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-2">
                <div className="flex items-center gap-2.5 text-rose-700 font-bold text-xs sm:text-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
                  <span>Recording {formatDuration(recordingSec)} / 0:30</span>
                </div>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-white" />
                  <span>Stop</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={1200}
                  value={draftText}
                  onChange={(e) => {
                    setDraftText(e.target.value);
                    if (kindnessReminder) setKindnessReminder(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendNote(false);
                    }
                  }}
                  placeholder={
                    recordedClip
                      ? 'Add caption (optional) & tap Send…'
                      : 'Type a message…'
                  }
                  className="flex-1 h-11 rounded-full border border-[#CFDAD2] bg-[#F7FAF6] px-4 text-sm text-[#1D2D35] placeholder:text-[#7A8C91] focus:border-[#0E9594] focus:bg-white focus:outline-none"
                />

                {!recordedClip && (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="w-11 h-11 rounded-full bg-[#E8F5F3] hover:bg-[#D5EFEA] border border-[#BEE3DE] text-[#0E9594] flex items-center justify-center shrink-0 cursor-pointer transition"
                    aria-label="Record voice note"
                    title="Record voice note"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={isSending || (!recordedClip && !draftText.trim())}
                  onClick={() => handleSendNote(false)}
                  className="w-11 h-11 rounded-full vandox-teal-btn text-white flex items-center justify-center shrink-0 disabled:opacity-45 cursor-pointer transition"
                  aria-label="Send message"
                  title="Send"
                >
                  {isSending ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ================================================================== */}
      {/* PART 2: CALLS (WhatsApp-Style Family Voice Calling)                */}
      {/* ================================================================== */}
      {activeNav === 'calls' && (
        <section className="vandox-card rounded-3xl p-4 sm:p-5 space-y-4">
          {/* Big 1-Tap Group Wi-Fi Call Card */}
          <div className="rounded-2xl bg-gradient-to-r from-[#0E9594] to-[#0B74B8] p-4 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-md">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold">
                Call Everyone in {room.name}
              </h2>
              <p className="text-xs text-white/85">
                Free Wi-Fi voice call • No SIM or phone number needed
              </p>
            </div>
            <button
              type="button"
              disabled={!isOnline || callState !== 'idle' || otherMembers.length === 0}
              onClick={() => startCall('all', room.name)}
              className="inline-flex items-center justify-center gap-2 rounded-xl vandox-gold-btn px-5 py-3 text-xs sm:text-sm font-extrabold text-slate-950 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Phone className="w-4 h-4" />
              <span>Call All</span>
            </button>
          </div>

          {/* Individual People List */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-[#52656A] px-1">
              Family Circle ({approvedMembers.length})
            </h3>

            {otherMembers.length === 0 ? (
              <div className="rounded-2xl border border-[#DCE6DF] bg-white/80 p-6 text-center space-y-2">
                <Users className="w-8 h-8 mx-auto text-[#0E9594]/70" />
                <p className="font-display text-sm font-bold text-[#1D2D35]">
                  No one else is here yet
                </p>
                <p className="text-xs text-[#52656A]">
                  Share code <strong className="font-mono-code text-[#0E9594]">{room.code}</strong> or tap Invite above to bring your family into this circle.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E4ECE6] rounded-2xl border border-[#DCE6DF] bg-white/95 overflow-hidden">
                {approvedMembers.map((member) => {
                  const isSelf = member.uid === currentUid;
                  return (
                    <div
                      key={member.uid}
                      className="p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-full ${member.avatarColor} text-white font-display font-bold text-base flex items-center justify-center shrink-0`}
                        >
                          {member.alias.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-display text-sm font-bold text-[#1D2D35] truncate">
                              {member.alias}
                            </p>
                            {isSelf && (
                              <span className="text-[11px] font-semibold text-[#52656A]">
                                (You)
                              </span>
                            )}
                            {member.role === 'host' && (
                              <span className="rounded bg-[#E8F5F3] px-1.5 py-0.5 text-[10px] font-bold text-[#0E9594]">
                                Host
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#52656A] truncate">
                            {member.location} • {LANG_LABELS[member.language]}
                          </p>
                        </div>
                      </div>

                      {!isSelf && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRecipientUid(member.uid);
                              onSelectNav('chats');
                            }}
                            className="w-10 h-10 rounded-full border border-[#CFDAD2] bg-white hover:bg-[#F2FAF9] text-[#0E9594] flex items-center justify-center cursor-pointer"
                            aria-label={`Chat with ${member.alias}`}
                            title="Chat"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={!isOnline || callState !== 'idle'}
                            onClick={() => startCall(member.uid, member.alias)}
                            className="inline-flex items-center gap-1.5 rounded-full vandox-teal-btn px-4 py-2 text-xs font-bold text-white disabled:opacity-45 cursor-pointer"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ================================================================== */}
      {/* SIMPLE AI TRANSLATOR & PRIVACY HELPER (Top-bar AI Engine tab)      */}
      {/* ================================================================== */}
      {activeNav === 'ai' && (
        <section className="vandox-card rounded-3xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#1D2D35]">
                AI Voice &amp; Language Helper
              </h2>
              <p className="text-xs text-[#52656A]">
                Translate any message between English, ગુજરાતી, and हिन्दी or listen aloud.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectNav('chats')}
              className="rounded-xl vandox-teal-btn px-3.5 py-2 text-xs font-bold text-white cursor-pointer shrink-0"
            >
              Back to Chats
            </button>
          </div>

          <div className="rounded-2xl border border-[#DCE6DF] bg-[#F7FAF6] p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-2">
              <input
                type="text"
                value={quickTrText}
                onChange={(e) => setQuickTrText(e.target.value)}
                placeholder="Type something to translate…"
                className="rounded-xl border border-[#D6E0DA] bg-white px-3 py-2 text-xs sm:text-sm text-[#1D2D35] focus:border-[#0E9594] focus:outline-none"
              />
              <select
                value={quickTrLang}
                onChange={(e) => setQuickTrLang(e.target.value as LanguageCode)}
                className="rounded-xl border border-[#D6E0DA] bg-white px-3 py-2 text-xs font-medium text-[#1D2D35] focus:border-[#0E9594] focus:outline-none cursor-pointer"
              >
                <option value="gu">ગુજરાતી (Gujarati)</option>
                <option value="hi">हिन्दी (Hindi)</option>
                <option value="en">English</option>
              </select>
              <button
                type="button"
                disabled={quickTrBusy || !quickTrText.trim()}
                onClick={async () => {
                  setQuickTrBusy(true);
                  try {
                    const res = await translateMessageText(quickTrText, quickTrLang);
                    onReportAISource(res.aiSource);
                    setQuickTrResult(res.translation);
                  } finally {
                    setQuickTrBusy(false);
                  }
                }}
                className="rounded-xl vandox-teal-btn px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {quickTrBusy ? 'Translating…' : 'Translate'}
              </button>
            </div>

            {quickTrResult && (
              <div className="rounded-xl border border-[#CFE3DC] bg-white p-3 flex items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-medium text-[#1D2D35]">
                  {quickTrResult}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    handleSpeakText('quick-tr', quickTrResult, quickTrLang)
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CFDAD2] bg-[#F2FAF9] px-2.5 py-1.5 text-xs font-bold text-[#0E9594] cursor-pointer shrink-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Listen</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ================================================================== */}
      {/* SIMPLE ROOM SETTINGS MODAL                                         */}
      {/* ================================================================== */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm">
          <div className="w-full max-w-md vandox-card rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#1D2D35]">
                Room Settings
              </h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="p-1.5 rounded-lg text-[#5B6E73] hover:bg-[#E8F5F3] cursor-pointer"
                aria-label="Close settings"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#F4FAF8] border border-[#CFE3DC] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#52656A]">Room Code</span>
                <span className="font-mono-code text-sm font-extrabold text-[#0E9594]">
                  {room.code}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopy('code')}
                  className="rounded-xl border border-[#CFDAD2] bg-white py-2 text-xs font-bold text-[#1D2D35] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#0E9594]" />
                  <span>{copiedType === 'code' ? 'Copied!' : 'Copy Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('link')}
                  className="rounded-xl border border-[#CFDAD2] bg-white py-2 text-xs font-bold text-[#1D2D35] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#0E9594]" />
                  <span>{copiedType === 'link' ? 'Copied!' : 'Invite Link'}</span>
                </button>
              </div>
            </div>

            {isHost && (
              <div className="rounded-2xl border border-[#DCE6DF] bg-white p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#1D2D35]">
                    Approve New Joiners
                  </p>
                  <p className="text-[11px] text-[#52656A]">
                    Ask you before new people enter
                  </p>
                </div>
                <button
                  type="button"
                  disabled={togglingApproval}
                  onClick={handleToggleApproval}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition ${
                    room.requireApproval
                      ? 'vandox-teal-btn text-white'
                      : 'border border-[#CFDAD2] bg-slate-100 text-[#52656A]'
                  }`}
                >
                  {room.requireApproval ? 'ON' : 'OFF'}
                </button>
              </div>
            )}

            {outbox.length > 0 && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-amber-950">
                  {outbox.length} message{outbox.length > 1 ? 's' : ''} waiting for Wi-Fi
                </p>
                {isOnline && (
                  <button
                    type="button"
                    onClick={() => onFlushOutbox()}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Send Now</span>
                  </button>
                )}
              </div>
            )}

            <p className="text-[11px] text-[#52656A] text-center">
              All messages &amp; voice notes auto-delete after 24 hours. Live calls stay private peer-to-peer.
            </p>

            <button
              type="button"
              onClick={() => {
                setShowSettings(false);
                onLeaveRoom();
              }}
              className="w-full h-11 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Leave Family Circle</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
