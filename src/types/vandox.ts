import type { Timestamp } from 'firebase/firestore';

export type LanguageCode = 'en' | 'gu' | 'hi';

export type InferenceEngineState = 'on_device' | 'in_cloud' | 'offline_outbox';

export type AISourceTag = 'on_device' | 'in_cloud' | 'local_fallback';

export interface BridgeRoom {
  code: string;
  name: string;
  hostUid: string;
  hostName: string;
  requireApproval: boolean;
  memberCount: number;
  dailyMessageCount: number;
  dailyMessageDate: string;
  createdAt: Timestamp | unknown;
  updatedAt: Timestamp | unknown;
}

export interface RoomMember {
  uid: string;
  alias: string;
  location: string;
  language: LanguageCode;
  role: 'host' | 'member';
  status: 'approved' | 'knocking' | 'rejected';
  avatarColor: string;
  joinedAt: Timestamp | unknown;
  lastSeen: Timestamp | unknown;
}

export interface VoiceMessage {
  id: string;
  senderUid: string;
  senderAlias: string;
  recipientUid: string;
  recipientAlias: string;
  audioBase64: string;
  audioMimeType: string;
  durationSec: number;
  transcript: string;
  summary: string;
  translation: string;
  translatedLang: '' | LanguageCode;
  kindnessStatus: 'safe' | 'gentle_reminder' | 'pending';
  kindnessNote: string;
  aiSource: AISourceTag;
  createdAtMs: number;
  createdAt: Timestamp | unknown;
}

export type VoiceMessagePayload = Omit<VoiceMessage, 'createdAt'>;

export interface OutboxMessage {
  id: string;
  roomCode: string;
  createdAtMs: number;
  payload: VoiceMessagePayload;
}

export interface WebRTCCall {
  id?: string;
  caller: string;
  callerUid: string;
  callee: string;
  calleeUid: string;
  status: 'ringing' | 'connected' | 'ended';
  offer?: {
    type: string;
    sdp: string;
  };
  answer?: {
    type: string;
    sdp: string;
  };
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}
