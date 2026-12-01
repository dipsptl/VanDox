import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  BridgeRoom,
  LanguageCode,
  OutboxMessage,
  RoomMember,
  VoiceMessage,
  VoiceMessagePayload,
} from '../types/vandox';

export const MESSAGE_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_RECORDING_SEC = 30;
export const MAX_AUDIO_BASE64_LEN = 650000;
export const MAX_ROOM_MEMBERS = 10;
export const MAX_DAILY_MESSAGES = 50;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AVATAR_COLORS = [
  'bg-teal-600',
  'bg-sky-600',
  'bg-amber-600',
  'bg-emerald-600',
  'bg-indigo-600',
  'bg-rose-600',
];

function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function getUtcDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

async function generateUniqueRoomCode(): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    const candidate = `VDX-${suffix}`;
    const snap = await getDoc(doc(db, 'rooms', candidate));
    if (!snap.exists()) {
      return candidate;
    }
  }
  throw new Error('Could not allocate a unique room code. Please try again.');
}

export async function createBridgeRoom(params: {
  roomName: string;
  hostUid: string;
  hostAlias: string;
  location: string;
  language: LanguageCode;
  requireApproval: boolean;
}): Promise<string> {
  const code = await generateUniqueRoomCode();
  const roomPath = `rooms/${code}`;
  const memberPath = `rooms/${code}/members/${params.hostUid}`;
  const today = getUtcDateString();

  const roomDoc = {
    code,
    name: params.roomName.trim().slice(0, 64) || 'Family Voice Bridge',
    hostUid: params.hostUid,
    hostName: params.hostAlias.trim().slice(0, 64) || 'Bridge Host',
    requireApproval: Boolean(params.requireApproval),
    memberCount: 1,
    dailyMessageCount: 0,
    dailyMessageDate: today,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, roomPath), roomDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, roomPath);
  }

  const hostMemberDoc = {
    uid: params.hostUid,
    alias: params.hostAlias.trim().slice(0, 48) || 'Host',
    location: params.location.trim().slice(0, 48) || 'USA · Wi-Fi',
    language: params.language,
    role: 'host' as const,
    status: 'approved' as const,
    avatarColor: pickAvatarColor(params.hostUid),
    joinedAt: serverTimestamp(),
    lastSeen: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, memberPath), hostMemberDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, memberPath);
  }

  return code;
}

export async function joinBridgeRoom(params: {
  roomCode: string;
  uid: string;
  alias: string;
  location: string;
  language: LanguageCode;
}): Promise<void> {
  const code = params.roomCode.trim().toUpperCase();
  if (!/^VDX-[A-Z0-9]{6}$/.test(code)) {
    throw new Error('Enter a valid 6-character code like VDX-K9P4M2.');
  }

  const roomPath = `rooms/${code}`;
  let roomSnap;
  try {
    roomSnap = await getDoc(doc(db, roomPath));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, roomPath);
  }

  if (!roomSnap.exists()) {
    throw new Error(
      `Bridge room ${code} was not found. Double-check the code or ask the host to create it.`
    );
  }

  const roomData = roomSnap.data() as BridgeRoom;
  const memberPath = `rooms/${code}/members/${params.uid}`;

  let existingMemberSnap;
  try {
    existingMemberSnap = await getDoc(doc(db, memberPath));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, memberPath);
  }

  const safeAlias = params.alias.trim().slice(0, 48) || 'Family Device';
  const safeLocation = params.location.trim().slice(0, 48) || 'Global Wi-Fi';

  if (existingMemberSnap.exists()) {
    const existing = existingMemberSnap.data() as RoomMember;
    if (existing.status === 'rejected') {
      throw new Error('Access to this voice bridge was declined by the host.');
    }
    try {
      await updateDoc(doc(db, memberPath), {
        alias: safeAlias,
        location: safeLocation,
        language: params.language,
        lastSeen: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, memberPath);
    }
    return;
  }

  if (roomData.memberCount >= MAX_ROOM_MEMBERS) {
    throw new Error(
      `This bridge room is full (${MAX_ROOM_MEMBERS} active devices max).`
    );
  }

  try {
    await updateDoc(doc(db, roomPath), {
      memberCount: roomData.memberCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, roomPath);
  }

  const isHost = roomData.hostUid === params.uid;
  const initialStatus = isHost
    ? 'approved'
    : roomData.requireApproval
    ? 'knocking'
    : 'approved';

  try {
    await setDoc(doc(db, memberPath), {
      uid: params.uid,
      alias: safeAlias,
      location: safeLocation,
      language: params.language,
      role: isHost ? 'host' : 'member',
      status: initialStatus,
      avatarColor: pickAvatarColor(params.uid),
      joinedAt: serverTimestamp(),
      lastSeen: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, memberPath);
  }
}

export async function approveOrRejectMember(
  roomCode: string,
  targetUid: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  const memberPath = `rooms/${roomCode}/members/${targetUid}`;
  try {
    await updateDoc(doc(db, memberPath), {
      status,
      lastSeen: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, memberPath);
  }
}

export async function updateRoomRequireApproval(
  roomCode: string,
  requireApproval: boolean
): Promise<void> {
  const roomPath = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, roomPath), {
      requireApproval,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, roomPath);
  }
}

export async function sendVoiceOrTextMessage(
  room: BridgeRoom,
  payload: VoiceMessagePayload
): Promise<void> {
  const today = getUtcDateString();
  const nextCount =
    room.dailyMessageDate === today ? room.dailyMessageCount + 1 : 1;

  if (nextCount > MAX_DAILY_MESSAGES) {
    throw new Error(
      `Daily bridge quota reached (${MAX_DAILY_MESSAGES} notes/day). Resets at midnight UTC.`
    );
  }

  if (payload.audioBase64.length > MAX_AUDIO_BASE64_LEN) {
    throw new Error(
      'Voice recording exceeds the 30-second Spark payload cap. Please record a shorter clip.'
    );
  }

  const messagePath = `rooms/${room.code}/messages/${payload.id}`;
  const roomPath = `rooms/${room.code}`;

  const docBody = {
    id: payload.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
    senderUid: payload.senderUid.slice(0, 128),
    senderAlias: payload.senderAlias.slice(0, 48) || 'Member',
    recipientUid: payload.recipientUid.slice(0, 128) || 'all',
    recipientAlias: payload.recipientAlias.slice(0, 48) || 'Everyone',
    audioBase64: payload.audioBase64,
    audioMimeType: payload.audioMimeType.slice(0, 64),
    durationSec: Math.max(0, Math.min(MAX_RECORDING_SEC, Math.round(payload.durationSec))),
    transcript: payload.transcript.slice(0, 1200),
    summary: payload.summary.slice(0, 400),
    translation: payload.translation.slice(0, 1200),
    translatedLang: payload.translatedLang,
    kindnessStatus: payload.kindnessStatus,
    kindnessNote: payload.kindnessNote.slice(0, 240),
    aiSource: payload.aiSource,
    createdAtMs: payload.createdAtMs,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, messagePath), docBody);
    await updateDoc(doc(db, roomPath), {
      dailyMessageCount: nextCount,
      dailyMessageDate: today,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, messagePath);
  }
}

export async function updateMessageTranslation(
  roomCode: string,
  messageId: string,
  translation: string,
  translatedLang: LanguageCode
): Promise<void> {
  const messagePath = `rooms/${roomCode}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, messagePath), {
      translation: translation.slice(0, 1200),
      translatedLang,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, messagePath);
  }
}

export async function deleteVoiceMessage(
  roomCode: string,
  messageId: string
): Promise<void> {
  const messagePath = `rooms/${roomCode}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, messagePath));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, messagePath);
  }
}

export async function purgeExpiredMessages(
  roomCode: string,
  allMessages: VoiceMessage[]
): Promise<void> {
  const cutoff = Date.now() - MESSAGE_TTL_MS;
  const expired = allMessages.filter((m) => m.createdAtMs < cutoff);
  await Promise.all(
    expired.map((m) =>
      deleteDoc(doc(db, `rooms/${roomCode}/messages/${m.id}`)).catch(() => {})
    )
  );
}

function outboxStorageKey(roomCode: string): string {
  return `vandox_outbox_${roomCode.toUpperCase()}`;
}

export function loadOutboxQueue(roomCode: string): OutboxMessage[] {
  try {
    const raw = localStorage.getItem(outboxStorageKey(roomCode));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OutboxMessage[]) : [];
  } catch {
    return [];
  }
}

export function saveOutboxQueue(
  roomCode: string,
  items: OutboxMessage[]
): void {
  try {
    localStorage.setItem(outboxStorageKey(roomCode), JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOutboxMessage(item: OutboxMessage): OutboxMessage[] {
  const existing = loadOutboxQueue(item.roomCode);
  const next = [item, ...existing];
  saveOutboxQueue(item.roomCode, next);
  return next;
}

export function removeOutboxMessage(
  roomCode: string,
  id: string
): OutboxMessage[] {
  const existing = loadOutboxQueue(roomCode);
  const next = existing.filter((m) => m.id !== id);
  saveOutboxQueue(roomCode, next);
  return next;
}
