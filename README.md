# KwaraTrack

**KwaraTrack** is a mobile-first, voice-first civic reporting and public delivery tracking web application built for **Kwara State, Nigeria**. Citizens can report local infrastructure and utility issues in **English, Nigerian Pidgin, Yorùbá, or Hausa** by voice or text, attach up to 3 live stamped camera photos, verify ongoing project progress, and follow verified deliveries in a public Year/Month **Achievement Ledger**—while Kwara State Ministries, Departments, and Agencies (MDAs) triage tickets, publish updates, and manage projects in a dedicated executive web portal.

---

## What KwaraTrack Does

### 1. Citizen Voice App (`/`)
Designed for mobile viewports (`375px–430px`) with clean edge breathing room and accessible voice guidance for readers and non-readers alike:
- **Clean Voice-First Header & Hidden Stage Backup**: Displays the **KwaraTrack** brand and the **Hear Guide** audio picker without demo-pill clutter. Tapping the **KwaraTrack** logo **3 times** opens a hidden stage-backup modal for quick live testing alongside the subtle footer link to `/agency`.
- **4-Language Hear Guide & Strict TTS Routing**:
  - **English (`Hear Guide -> English`, English confirmations, and English `Listen` buttons)** strictly uses **Google Gemini TTS** (`gemini-3.8-flash-tts`, fallback `gemini-3.8-flash-lite-tts`, voice `Aoede`) with server-side startup pre-warming and in-memory + client caching so English playback starts instantly.
  - **Yorùbá**, **Hausa**, and **Pidgin** check preloaded `public/audio/guide-{yo,ha,pcm}.mp3` (or `.wav`) clips first for `Hear Guide`, while live localized replies use **9jaLingo** (`adeola_yo`, `aisha_ha`, `ada_pcm`) with an 8-second timeout and automatic fallback to **Google Gemini TTS**.
- **Local Area Format & Interactive Pin Map**: Displays current location cleanly as **`[LGA] ([Nearest Area])`** (e.g., `Ilorin West (Asa Dam)` or `Ilorin South (Tanke)`). Tapping **Change** opens an interactive OpenStreetMap/Leaflet pin picker centered on Kwara State with a custom SVG pin, optional **Landmark or Area** input, **"Use My Current GPS"** reset, and a 16-LGA quick grid.
- **Multi-Photo Timestamp Camera (Up to 3 Live Photos)**:
  - Captures live camera frames only (`getUserMedia` + `<canvas>`, zero gallery uploads on Citizen reporting) and burns a permanent 3-line evidence stamp into every JPEG:
    - `KwaraTrack Live Evidence · ✓ Camera Verified`
    - `📍 [LGA] ([Nearest Area]), Kwara State · ([Lat], [Lng])`
    - `🕒 [DD MMM YYYY • HH:MM:SS WAT]`
  - Attaching 1–3 photos shows a thumbnail strip (`✕` remove + `+ Add Photo`) and a prominent emerald instruction banner directly above the Mic: *"✓ [N] Live Photo(s) Attached — Now tap Speak (or Type) to describe the issue and upload"*.
  - Multimodal AI inspects all attached photos and returns `photo_verification` (`Matched` | `Photo Mismatch` | `No Photo`) plus a 1-sentence `photo_reason`. If flagged as **Photo Mismatch**, the receipt card highlights the explanation with a **`Retake / Replace Photo`** button, and **Community Verified** status is strictly blocked even if confirmations reach 5+.
- **Guided Receipt Card, Inline Edit/Delete & Live 5-Second Sync**:
  - Submitting via voice or text auto-plays the spoken reply and scrolls smoothly to a prominent **"Report Uploaded ✓"** receipt card with **Listen**, **Edit**, inline 2-tap **Delete**, **Add Photo Proof**, and **`Done · Start New Report`**.
  - Citizens can also edit or delete their own reports in **My Reports** (verified server-side by `deviceId`).
  - Silent **5-second polling** plus **tab-focus (`focus` / `visibilitychange`)** refresh automatically syncs Agency status changes, official replies, project updates, and deletions onto the citizen screen without manual reload.

### 2. Two-Way Public Projects & Year/Month Achievement Ledger (`Impact` Tab)
- **Ongoing Projects**: Every project card features a visual site media header (reliable local sector-specific SVG architectural previews for pre-seeded projects, or multi-photo / short video galleries uploaded by MDAs), a compact **3-step Project Timeline** (`Started` -> `Current Stage` -> `Target`) alongside the progress bar, and two citizen action buttons: 1-per-device **`Confirm Progress`** and **`Report Issue`**.
- **Year / Month Achievement Ledger**: Permanently archives verified deliveries by **Year** (`2024`, `2025`, `2026`), **Month** (`Jan–Dec`), and **LGA** scope, with citizen verification counts and spoken readouts. Marking any report `Resolved` or any project `Completed` inside `/agency` promotes it immediately into the Achievement Ledger.

### 3. Agency Portal (`/agency`)
A full-width responsive web dashboard tailored for Kwara State MDA officers on laptops and tablets:
- **Executive KPI Strip**: Live metrics for `Active Reports`, `Constructive`, `De-escalated by AI`, and `Delivered & Archived`.
- **Triage Queue (Master-Detail)**: Filter by all **10 Kwara MDAs** (including `Ministry of Energy (Power / IBEDC Liaison)`) and **16 LGAs**, inspect AI-de-escalated summaries, review up to 3 live stamped evidence photos with **`Mismatch`** warnings + AI `photo_reason`, update statuses (`Verified`, `In Progress`, `Resolved`), publish official replies live to citizens, or delete test/duplicate tickets with inline 2-tap confirmation.
- **Manage Projects**: Create and update Kwara State projects with up to 4 site photos or a short video clip, custom 3-step timeline milestones, progress sliders, and inline 2-tap project deletion.
- **Flagged Log**: Isolates non-actionable or abusive submissions outside public citizen feeds with inline 2-tap cleanup controls.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `lucide-react`, Leaflet (OpenStreetMap tiles + custom SVG `L.divIcon` pins)
- **Backend**: Node.js, Express (`server.ts`), TypeScript (`tsx`), shared in-memory state store (`server/store.ts`)
- **AI & Speech**: `@google/genai` (Gemini Flash multimodal triage, multi-photo verification, and Gemini Flash TTS) + `naijalingo` (9jaLingo Nigerian language TTS)

---

## Running Locally

### Prerequisites
- **Node.js 18+** (Node 20+ recommended)
- **npm**

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and fill in your server-side keys:

```bash
cp .env.example .env
```

```env
# Required on the server for multimodal AI triage, multi-photo verification & Gemini TTS (all English + fallback)
GEMINI_API_KEY="your-gemini-api-key"

# Optional: enables native 9jaLingo TTS for Nigerian Pidgin, Yoruba, and Hausa
# When omitted or unavailable, KwaraTrack automatically falls back to Google Gemini TTS
NAIJALINGO_API_KEY=""

# Optional: deployed application base URL
APP_URL="http://localhost:3000"
```

> **Optional Preloaded Local Guide Audio**: For instant localized `Hear Guide` playback in Nigerian languages, place MP3 or WAV clips at:
> - `public/audio/guide-yo.mp3` (or `.wav`)
> - `public/audio/guide-ha.mp3` (or `.wav`)
> - `public/audio/guide-pcm.mp3` (or `.wav`)
>
> `Hear Guide -> English` always uses pre-warmed, server- and client-cached **Google Gemini TTS** (`Aoede`). If any Yoruba/Hausa/Pidgin clip is missing, KwaraTrack automatically falls back to `/api/tts`.

### 3. Start the development server
```bash
npm run dev
```

Open:
- **Citizen Voice App**: `http://localhost:3000/`
- **Agency Portal (Demo Sandbox)**: `http://localhost:3000/agency`

### 4. Useful scripts
```bash
# Type-check with TypeScript
npm run lint

# Run unit test suite (node:test)
npx tsx --test src/shared/kwaraLogic.test.ts src/shared/achievementUtils.test.ts src/shared/ttsUtils.test.ts server/store.test.ts

# Production build & start
npm run build
NODE_ENV=production npm start
```

---

## Key API Routes

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/state` | Fetch shared reports, flagged logs, projects, achievements, and mood counts |
| `POST` | `/api/analyze` | Multimodal Gemini triage (text, 16kHz WAV audio, up to 3 stamped JPEG photos, GPS/landmark) |
| `POST` | `/api/verify-photo` | Inspect and attach or replace live stamped photo proof (returns `photo_verification` + `photo_reason`) |
| `POST` | `/api/tts` | Strict TTS routing: English -> cached Google Gemini TTS (`Aoede`); Yoruba/Hausa/Pidgin -> 9jaLingo primary + Gemini fallback |
| `POST` | `/api/reports/:id/confirm` | Toggle `Me Too` confirmation with per-device deduplication and self-report protection |
| `PATCH` | `/api/reports/:id` | Agency status/reply updates OR `deviceId`-authorized citizen inline summary edits |
| `DELETE` | `/api/reports/:id` | Delete a report (citizens verified by `deviceId`; Agency portal can remove any report) |
| `DELETE` | `/api/flagged/:id` | Remove an archived entry from the Agency Flagged Log |
| `POST` / `PATCH` / `DELETE` | `/api/projects`, `/api/projects/:id` | Create, update (with multi-photo/video media & 3-step timeline), or delete public Kwara projects |
| `POST` | `/api/projects/:id/confirm` | Toggle 1-per-device citizen `Confirm Progress` count on a public project |
| `POST` | `/api/reset` | Reset demo sandbox to pre-seeded Kwara issues, projects, and achievements |

---

## Agentic Workflow & Verification Log

KwaraTrack was built and hardened iteratively inside **Google AI Studio Build** using an end-to-end agentic engineering loop: design -> modular implementation -> deterministic `node:test` unit tests -> TypeScript lint & Vite build -> headless Chromium verification (desktop `1440x900` + mobile `390x844`) -> visual critique and targeted fixes.

### AI & Voice Architecture Decisions
- **Multimodal Civic Triage & Multi-Photo Verification (Gemini Flash)**: Processes raw 16kHz WAV audio, typed text, and up to 3 live stamped JPEG photos into a normalized JSON schema with `photo_verification` + `photo_reason`, markdown-fence stripping, and resilient model fallback.
- **Nigerian English & Pidgin Civic Semantics**: Enforced in both the Gemini system prompt and deterministic normalization rules so `"light"`, `"no light"`, `"NEPA"`, `"PHCN"`, `"IBEDC"`, `"transformer"`, and `"blackout"` always route to `Ministry of Energy (Power / IBEDC Liaison)`, while explicit `"streetlight"` / `"solar streetlight"` stays with `Ministry of Works & Transport`.
- **Strict Dual-Provider TTS Routing & Caching**:
  - **English** always routes to **Google Gemini TTS** (`gemini-3.8-flash-tts`, automatic `429` fallback to `gemini-3.8-flash-lite-tts`, voice `Aoede`), with server-side startup pre-warming + in-memory cache and client memory cache for zero-wait repeat playback.
  - **Yorùbá (`adeola_yo`)**, **Hausa (`aisha_ha`)**, and **Pidgin (`ada_pcm`)** route to the `naijalingo` Node.js SDK when `NAIJALINGO_API_KEY` is set (8-second timeout), falling back cleanly to **Google Gemini TTS**, and logging the active TTS provider on the server.

### Security & Verification Fixes Applied
- **Server-Side Secret Boundaries**: Zero citizen-facing API key prompts; `GEMINI_API_KEY` and `NAIJALINGO_API_KEY` remain strictly in server-side `process.env` (never exposed via `VITE_` or logged).
- **Ownership, Anti-Abuse & Evidence Integrity**:
  - Every newly created report records `createdByDeviceId`, starts at `confirmations: 1`, blocks creator self-confirmations (`HTTP 403`), and enforces `deviceId` ownership on citizen `PATCH` edits and citizen `DELETE` requests (`HTTP 403` otherwise).
  - `Photo Mismatch` strictly blocks **Community Verified** status across all views—even if community confirmations reach 5+—and surfaces the AI `photo_reason` with a direct retake/replace action.
  - Citizen evidence capture strictly uses live `getUserMedia` + `<canvas>` with a permanent 3-line WAT timestamp/GPS watermark (zero `<input type="file">` on Citizen reporting).
- **Strict Media & Input Validation**:
  - Validates JPEG/PNG/WebP data URLs (`sanitizeReportPhotoUrls`, max 3 photos) and Agency project video/image uploads (`sanitizeProjectMedia`, max 4 items), clamps GPS/text lengths, and uses zero external project image URLs (local SVG site previews).
  - Uses inline 2-tap confirmations for all delete actions (zero browser `alert`/`confirm` dialogs) and custom Leaflet `L.divIcon` SVG pins (zero broken marker assets).
  - Verifies `audio/*` `content-type` on preloaded `/audio/guide-*.{mp3,wav}` probes so SPA HTML fallback never breaks audio playback.
