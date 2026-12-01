# VanDox WiFi Messenger (`VanDox`)

**Global Private & SIM-Free WiFi Voice Bridge** — Built for the **#BuildHybridAI 2026 Hackathon**.

VanDox enables families and close circles worldwide (for example, between the USA and India) to exchange private 30-second voice notes and place encrypted peer-to-peer Wi-Fi audio calls on Wi-Fi-only devices without a SIM card, phone number, or public social messaging account.

---

## Architecture Overview

### 1. Hybrid AI Inference (`firebase/ai`)
VanDox uses the official Firebase AI Logic SDK (`getAI`, `getGenerativeModel`, `GoogleAIBackend`, `InferenceMode.PREFER_ON_DEVICE`) in `src/lib/firebase.ts` and `src/lib/hybridAi.ts`:
- **On-Device AI (Gemini Nano — Offline & Private):**
  - Summarizes and cleans transcripts locally without sending private voice notes to external servers whenever on-device inference is available.
  - Evaluates every note in real time with a **Family Tone & Kindness Check** before queuing or sending.
  - Suggests contextual one-tap **Smart Replies**.
- **Cloud AI (Gemini Cloud — Global Bridge):**
  - Provides one-tap cross-language translation (**English ↔ Gujarati / Hindi**) paired with Web Speech API (`speechSynthesis`) Text-to-Speech playback.
- **Live Hybrid Status Pill:** The top navigation bar dynamically displays the active inference engine (`On-Device AI`, `Cloud AI`, or `Offline Outbox Mode`).

### 2. Peer-to-Peer WebRTC Wi-Fi Audio Calling
Implemented in `src/hooks/useWebRTC.ts` and `src/components/VoiceBridgeWorkspace.tsx`:
- Uses Cloud Firestore signaling under `/rooms/{roomId}/calls/{callId}` with `callerCandidates` and `calleeCandidates` subcollections and Google STUN servers.
- Binds `remoteAudioRef.current.srcObject = event.streams[0]` inside `pc.ontrack` and calls `.play()` against `<audio ref={remoteAudioRef} autoPlay playsInline />` for reliable mobile iOS Safari, Android Chrome, and desktop autoplay.
- Triggers real-time incoming call ringing alerts whenever `data.status === 'ringing'` and `data.caller !== deviceAlias`.
- Includes live AI captions during active calls, mute/unmute toggle, and clear microphone error handling.

### 3. Multi-Room Isolation & Free Spark Plan Guardrails
- **Unique `VDX-XXXXXX` Codes:** Generates collision-checked 6-character alphanumeric room codes and supports 1-click invite URLs (`?room=VDX-XXXXXX`).
- **Host Approval ("Knock to Join"):** Hosts authenticate via Google (`signInWithPopup`) and toggle room approval in real time; guests join via `signInAnonymously()` and wait in a knocking queue until approved.
- **Spark Plan Quotas & Ephemeral Privacy:**
  - **30-second hard recording cap** keeps base64 audio payloads well below Firestore's 1 MB document limit.
  - **10 active members max** per bridge room and **50 messages/day** per room.
  - **24-hour auto-delete:** Automatically filters and deletes Firestore messages older than 24 hours (`createdAtMs < Date.now() - 86400000`).
- **Offline Outbox Queue:** Recordings and notes created offline persist in `localStorage` and auto-sync to Firestore the moment Wi-Fi reconnects.

### 4. Installable Progressive Web App (PWA)
- Configured with `public/manifest.json` (`"display": "standalone"`), `public/sw.js` offline app-shell caching, crisp PNG icons (`192x192`, `512x512`, `maskable-512x512`, `apple-touch-icon.png`), and an in-app install button (`src/components/PWAInstallButton.tsx`).

---

## Local Setup & Verification

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Environment configuration:**
   Copy `.env.example` to `.env` if supplying custom Firebase or App Check keys. In development, Firebase App Check debug token mode (`self.FIREBASE_APPCHECK_DEBUG_TOKEN = true`) is enabled automatically.
3. **Firebase Authentication setup:**
   Ensure **Google** and **Anonymous** sign-in providers are enabled in Firebase Console → Authentication → Sign-in method.
4. **Lint Security Rules & TypeScript:**
   ```bash
   npx eslint firestore.rules
   npm run lint
   ```
5. **Run Development Server (port 3000):**
   ```bash
   npm run dev
   ```
6. **Build for Production:**
   ```bash
   npm run build
   ```
