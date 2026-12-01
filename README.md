# 🌐 VanDox WiFi Messenger (`VanDox`)

**A Private, SIM-Free, Offline-First Global Wi-Fi Voice Bridge Powered by Hybrid AI**  
*Built for the **#BuildHybridAI 2026 Hackathon***

---

## 🔗 Live App & Demo Video
- **🌐 Live PWA App:** [https://vandox-ai.web.app](https://vandox-ai.web.app)
- **🎬 Hackathon Demo Video:** [https://youtu.be/VIxYFQA0Aqg](https://youtu.be/VIxYFQA0Aqg)

---

## 📖 Overview
Millions of households worldwide use Wi-Fi-only tablets and spare smartphones without a SIM card or phone number. **VanDox WiFi Messenger** is an installable Progressive Web App (PWA) that turns any Wi-Fi-only device into an encrypted, private voice messaging and peer-to-peer Wi-Fi audio calling bridge—connecting families and close circles globally (e.g., USA ↔ India) without public social media accounts, SIM cards, or permanent cloud data retention.

---

## ⚡ Hybrid AI Architecture (`firebase/ai`)
VanDox actively uses the official **`firebase/ai`** SDK (`getAI`, `getGenerativeModel`, `InferenceMode.PREFER_ON_DEVICE`) at runtime to balance privacy, offline resilience, and cross-border translation:

- **⚡ On-Device AI (`Gemini Nano` — Offline & Private):**
  - **Local Voice Transcription & Summarization:** Processes voice notes directly on-device without sending raw audio to external servers.
  - **Real-Time Tone & Kindness Check:** Evaluates messages locally before queuing or sending.
  - **One-Tap Smart Replies:** Suggests contextual quick responses even when offline.
- **☁️ Cloud AI (`Gemini Cloud` — Online Global Bridge):**
  - **Cross-Language Translation (`English ↔ Gujarati / Hindi`):** Translates voice messages in one tap, paired with browser **Web Speech API Text-to-Speech** playback.
- **Live Hybrid Telemetry Pill:** Displays the active inference engine in real time (`On-Device AI • Gemini Nano`, `Cloud AI • Global Bridge`, or `Offline Outbox Mode`).

---

## 🛡️ Key Features & Zero-Cost Security Guardrails
- **SIM-Free Multi-Room Isolation (`VDX-XXXXXX`):** Hosts sign in via **Google Auth** to generate collision-free 6-character room codes and 1-click invite links (`?room=VDX-XXXXXX`). Guests join worldwide via **Firebase Anonymous Auth** (`request.auth.uid`)—no phone number required.
- **Host Knock-to-Join Approval:** Room creators can toggle a waiting-room approval gate so unapproved users cannot enter a private bridge.
- **Encrypted P2P Wi-Fi Audio Calling (WebRTC):** Peer-to-peer Wi-Fi voice calls signaled via Cloud Firestore with incoming ringing alerts, mute toggle, and live AI captions.
- **Offline Outbox Auto-Sync:** Queues voice notes locally when offline and automatically delivers them when Wi-Fi reconnects.
- **Spark Plan Free-Tier & Privacy Guardrails:**
  - Enforced **Firebase App Check** and strict Firestore Security Rules (`request.auth != null`).
  - **30-second max voice timer** (staying well below Firestore's 1MB document limit), **10-member room cap**, and **50 messages/day quota**.
  - **24-Hour Auto-Purge:** Voice notes automatically self-delete after 24 hours (`createdAt < Date.now() - 86400000`).

---

## 🛠️ Tech Stack
- **Frontend & PWA:** React (Vite), Tailwind CSS, Lucide Icons, Service Worker (`public/sw.js`), Web Manifest (`public/manifest.json`)
- **Hybrid AI:** Firebase AI Logic SDK (`firebase/ai` — Gemini Nano + Gemini Cloud), Web Speech API
- **Backend & Security:** Firebase Authentication (Google + Anonymous), Cloud Firestore, Firebase App Check
- **Real-Time Audio:** WebRTC (`RTCPeerConnection`)

---

## 🚀 Local Setup & Deployment

1. **Clone the repository:**
   ```bash
   git clone https://github.com
   cd vandox-wifi-messenger
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env` and add your Firebase project credentials and App Check site key:
   ```bash
   cp .env.example .env
   ```

4. **Deploy Firestore Security Rules & Hosting:**
   ```bash
   npx firebase-tools deploy --only hosting,firestore:rules
   ```

5. **Run locally:**
   ```bash
   npm run dev
   ```

---

## 📄 License
This project is licensed under the **Apache-2.0 License** — see the [LICENSE](./LICENSE) file for details.
