import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { WebRTCCall } from '../types/vandox';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export type CallUIState = 'idle' | 'calling' | 'ringing' | 'connected';

interface UseWebRTCParams {
  roomCode: string;
  currentUid: string;
  deviceAlias: string;
  isApproved: boolean;
}

export function useWebRTC({
  roomCode,
  currentUid,
  deviceAlias,
  isApproved,
}: UseWebRTCParams) {
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const activeCallIdRef = useRef<string | null>(null);
  const unsubCandidatesRef = useRef<(() => void) | null>(null);
  const remoteCandidatesAddedRef = useRef<Set<string>>(new Set());

  const [callState, setCallState] = useState<CallUIState>('idle');
  const [activeCall, setActiveCall] = useState<WebRTCCall | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const cleanupMediaAndPeer = useCallback(() => {
    if (unsubCandidatesRef.current) {
      unsubCandidatesRef.current();
      unsubCandidatesRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.close();
      } catch {
        // Ignore close errors
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    remoteCandidatesAddedRef.current.clear();
    activeCallIdRef.current = null;
    setIsMuted(false);
    setCallState('idle');
    setActiveCall(null);
  }, []);

  const setupPeerConnection = useCallback(
    async (
      callId: string,
      candidateSubcollection: 'callerCandidates' | 'calleeCandidates'
    ) => {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
      } catch {
        setMicError(
          'Microphone permission is required for P2P Wi-Fi voice calls.'
        );
        throw new Error(
          'Microphone access was denied. Enable microphone permission and try again.'
        );
      }

      setMicError(null);
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.ontrack = (event) => {
        if (remoteAudioRef.current && event.streams[0]) {
          remoteAudioRef.current.srcObject = event.streams[0];
          remoteAudioRef.current.play().catch(() => {});
        }
      };

      const candidatesPath = `rooms/${roomCode}/calls/${callId}/${candidateSubcollection}`;
      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        const json = event.candidate.toJSON();
        const payload: Record<string, unknown> = {
          candidate: (json.candidate || '').slice(0, 1024),
          senderUid: currentUid,
        };
        if (json.sdpMid !== undefined && json.sdpMid !== null) {
          payload.sdpMid = String(json.sdpMid).slice(0, 64);
        }
        if (json.sdpMLineIndex !== undefined && json.sdpMLineIndex !== null) {
          payload.sdpMLineIndex = json.sdpMLineIndex;
        }
        if (json.usernameFragment !== undefined && json.usernameFragment !== null) {
          payload.usernameFragment = String(json.usernameFragment).slice(0, 128);
        }
        addDoc(collection(db, candidatesPath), payload).catch(() => {});
      };

      return pc;
    },
    [roomCode, currentUid]
  );

  // Listen to active calls in this bridge room
  useEffect(() => {
    if (!roomCode || !currentUid || !isApproved) {
      cleanupMediaAndPeer();
      return;
    }

    const callsPath = `rooms/${roomCode}/calls`;
    const q = query(
      collection(db, callsPath),
      where('status', 'in', ['ringing', 'connected'])
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as WebRTCCall),
        }));

        // Prioritize our active call or an incoming ringing call for us
        const relevant =
          docs.find((c) => c.id === activeCallIdRef.current) ||
          docs.find(
            (c) =>
              c.status === 'ringing' &&
              c.callerUid !== currentUid &&
              (c.calleeUid === currentUid || c.calleeUid === 'all')
          ) ||
          null;

        if (!relevant) {
          if (activeCallIdRef.current) {
            cleanupMediaAndPeer();
          } else {
            setActiveCall(null);
            setCallState('idle');
          }
          return;
        }

        setActiveCall(relevant);

        // Caller side: apply answer when callee answers
        if (
          relevant.callerUid === currentUid &&
          relevant.status === 'connected' &&
          relevant.answer &&
          pcRef.current &&
          !pcRef.current.currentRemoteDescription
        ) {
          pcRef.current
            .setRemoteDescription(
              new RTCSessionDescription({
                type: relevant.answer.type as RTCSdpType,
                sdp: relevant.answer.sdp,
              })
            )
            .then(() => {
              setCallState('connected');
            })
            .catch(() => {});
        }

        // Incoming call ringing alert
        if (
          relevant.status === 'ringing' &&
          relevant.callerUid !== currentUid &&
          relevant.caller !== deviceAlias &&
          !activeCallIdRef.current
        ) {
          setCallState('ringing');
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, callsPath);
      }
    );

    return () => {
      unsub();
    };
  }, [roomCode, currentUid, deviceAlias, isApproved, cleanupMediaAndPeer]);

  const startCall = useCallback(
    async (calleeUid: string, calleeAlias: string) => {
      if (!isApproved) return;
      setMicError(null);

      const callId = `call_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      activeCallIdRef.current = callId;
      setCallState('calling');

      try {
        const pc = await setupPeerConnection(callId, 'callerCandidates');
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        const callPath = `rooms/${roomCode}/calls/${callId}`;
        await setDoc(doc(db, callPath), {
          caller: deviceAlias.slice(0, 48) || 'Member',
          callerUid: currentUid,
          callee: calleeAlias.slice(0, 48) || 'Circle',
          calleeUid: calleeUid.slice(0, 128) || 'all',
          status: 'ringing',
          offer: {
            type: offer.type,
            sdp: (offer.sdp || '').slice(0, 32768),
          },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const calleeCandPath = `rooms/${roomCode}/calls/${callId}/calleeCandidates`;
        unsubCandidatesRef.current = onSnapshot(
          collection(db, calleeCandPath),
          (snap) => {
            snap.docChanges().forEach((change) => {
              if (change.type === 'added' && pc.remoteDescription) {
                const key = change.doc.id;
                if (remoteCandidatesAddedRef.current.has(key)) return;
                remoteCandidatesAddedRef.current.add(key);
                const data = change.doc.data() as RTCIceCandidateInit;
                pc.addIceCandidate(new RTCIceCandidate(data)).catch(() => {});
              }
            });
          }
        );
      } catch (err) {
        cleanupMediaAndPeer();
        setMicError(
          err instanceof Error ? err.message : 'Unable to start P2P audio call.'
        );
      }
    },
    [isApproved, setupPeerConnection, roomCode, deviceAlias, currentUid, cleanupMediaAndPeer]
  );

  const answerCall = useCallback(async () => {
    if (!activeCall?.id || !activeCall.offer) return;
    const callId = activeCall.id;
    activeCallIdRef.current = callId;
    setMicError(null);

    try {
      const pc = await setupPeerConnection(callId, 'calleeCandidates');
      await pc.setRemoteDescription(
        new RTCSessionDescription({
          type: activeCall.offer.type as RTCSdpType,
          sdp: activeCall.offer.sdp,
        })
      );

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const callPath = `rooms/${roomCode}/calls/${callId}`;
      await updateDoc(doc(db, callPath), {
        status: 'connected',
        callee: deviceAlias.slice(0, 48) || 'Member',
        calleeUid: currentUid,
        answer: {
          type: answer.type,
          sdp: (answer.sdp || '').slice(0, 32768),
        },
        updatedAt: serverTimestamp(),
      });

      setCallState('connected');

      const callerCandPath = `rooms/${roomCode}/calls/${callId}/callerCandidates`;
      unsubCandidatesRef.current = onSnapshot(
        collection(db, callerCandPath),
        (snap) => {
          snap.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const key = change.doc.id;
              if (remoteCandidatesAddedRef.current.has(key)) return;
              remoteCandidatesAddedRef.current.add(key);
              const data = change.doc.data() as RTCIceCandidateInit;
              pc.addIceCandidate(new RTCIceCandidate(data)).catch(() => {});
            }
          });
        }
      );
    } catch (err) {
      cleanupMediaAndPeer();
      setMicError(
        err instanceof Error ? err.message : 'Unable to answer P2P call.'
      );
    }
  }, [activeCall, setupPeerConnection, roomCode, deviceAlias, currentUid, cleanupMediaAndPeer]);

  const endCall = useCallback(async () => {
    const callId = activeCallIdRef.current || activeCall?.id;
    cleanupMediaAndPeer();
    if (callId && roomCode) {
      const callPath = `rooms/${roomCode}/calls/${callId}`;
      await updateDoc(doc(db, callPath), {
        status: 'ended',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [activeCall?.id, cleanupMediaAndPeer, roomCode]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  }, [isMuted]);

  useEffect(() => {
    return () => {
      cleanupMediaAndPeer();
    };
  }, [cleanupMediaAndPeer]);

  return {
    remoteAudioRef,
    callState,
    activeCall,
    isMuted,
    micError,
    startCall,
    answerCall,
    declineCall: endCall,
    endCall,
    toggleMute,
  };
}
