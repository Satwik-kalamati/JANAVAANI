# JANAVAANI — Andhra Pradesh Voice Public-Service Assistant

> **"Your voice is your form. Your language is your access."**  
> **Theme:** India Runs on Voice | **Track:** Government Service Access

JANAVAANI is a mobile-first, voice-first civic technology assistant designed to help citizens across Andhra Pradesh discover public services and welfare schemes, check eligibility with transparent deterministic rules, prepare document checklists, fill application details by voice, verify document photo readability locally, and draft department-routed grievances—in **Telugu** (Coastal Andhra, Rayalaseema, and Telangana accents), **Hindi**, and **English** (including mixed-language speech).

> **Independent Civic Notice:** JANAVAANI is an independent civic-technology assistance prototype. It is **not** an official government portal. Eligibility outcomes are guidance only; final approval always rests with the relevant Andhra Pradesh government department or MeeSeva / Village & Ward Sachivalayam authority.

---

## 1. Problem Statement

Rural and semi-urban citizens, elderly residents, first-time smartphone users, and citizens with limited literacy often struggle to navigate complex government portals, lengthy forms, changing income/age thresholds, and unclear document requirements. Repeated trips to MeeSeva centres or Grama/Ward Sachivalayams frequently happen because of a single missing or blurry document or an unrecognized eligibility criterion.

## 2. Solution Overview

JANAVAANI replaces multi-page forms with a **continuous, hands-free voice conversation**:
- Activate the voice assistant **once** and speak naturally across multiple turns—from service discovery and clarification questions to eligibility verification, mid-flow corrections, document checks, and final checklist preparation.
- Deterministic JSON rules always decide eligibility and document requirements—never an opaque LLM guess.
- Runs **completely standalone** with zero required API keys or `.env` configuration in **Local Assistance Mode**, while optionally upgrading conversational NLU and grievance drafting when a server-side `GEMINI_API_KEY` is provided.

---

## 3. Key Features

- **Continuous Multi-Turn Voice Session**: Single activation keeps the assistant logically active across turns. Automatically pauses speech recognition while speaking (preventing echo loops), resumes listening after TTS completes, and supports **Pause**, **Resume**, **Interrupt & Speak**, and **End Session** controls.
- **Context-Aware Natural Session Termination**: Understands explicit stop phrases in Telugu (*"ఇక చాలు"*, *"సెషన్ ముగించు"*), Hindi (*"बस, और कुछ नहीं"*, *"सत्र समाप्त करो"*), and English (*"That's all"*, *"End session"*). Never mistakes a `"No"` / `"కాదు"` answer during eligibility or confirmation for session termination.
- **Conversational Intelligence & Side-Question Handling**: Remembers collected slots (`age`, `district`, `annualIncome`, `course`, `occupation`, `purpose`, `beneficiary`) across turns, answers mid-flow side questions (fees, timelines, office locations, required documents, helplines) and resumes the pending question, and supports natural mid-conversation slot corrections.
- **Public Service Navigator (6 AP Services)**: Income Certificate, Caste / Community Certificate, AP Rice Card, Jagananna Vidya Deevena (Post-Matric Scholarship), Dr. YSR Aarogyasri Health Card, and NTR Bharosa Old Age Pension.
- **4-State Deterministic Eligibility Engine**: Evaluates `likely_eligible`, `not_eligible`, `need_more_info` (including missing age checks for Old Age Pension), and `unable_to_verify` (for contradictory or out-of-bounds inputs).
- **Honest Source Verification**: Links directly to official Andhra Pradesh government portals (`ap.meeseva.gov.in`, `gsws-nbm.ap.gov.in`, `epdsap.ap.gov.in`, `jnanabhumi.ap.gov.in`, `ysraarogyasri.ap.gov.in`, `sspensions.ap.gov.in`) without fabricated verification dates, clearly noting that current fees/rules require official confirmation.
- **Local Document Readiness Checker**: Client-side canvas analysis checks file type, size, resolution, brightness/glare, and sharpness/blur without uploading citizen photos to external AI APIs or claiming document authenticity.
- **Voice Form Assistant & Grievance Assistant**: Guided voice-to-form entry with explicit privacy guardrails (last-4 Aadhaar digits only; no OTPs/PINs) and department-routed grievance drafting with read-back.
- **Multilingual Unicode PDF Export & High-Contrast Mode**: Generates downloadable Telugu/Hindi/English checklists and grievance drafts; includes High-Contrast accessibility mode and large touch targets.

---

## 4. Supported Languages & Dialects

- **Telugu (`te-IN`)**: Coastal Andhra, Rayalaseema, and Telangana conversational vocabulary & romanized phonetic matching (e.g., *aadayam*, *kulam*, *vidya deevena*, *pinchan*, *avunu*, *kaadu*).
- **Hindi (`hi-IN`)**: Standard conversational Hindi and Hinglish phrases.
- **English (`en-IN`)**: Indian English, plus automatic mixed-language detection (`Auto` mode).

---

## 5. Tech Stack & Architecture

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion |
| Voice Engine | Browser Web Speech API (`SpeechRecognition` + `SpeechSynthesis`) managed by `useVoiceSession.ts` |
| Deterministic Rules & Conversation | Local JSON catalogs (`src/data/`), `rulesEngine.ts`, `conversationEngine.ts`, `documentReadiness.ts` |
| PDF Generation | HTML5 Canvas Unicode rendering + `jsPDF` |
| Backend Server | Node / Bun + Express 4 (`server.ts`) serving `/api/health`, optional `/api/nlu` & `/api/grievance-draft`, and production static assets |
| Optional AI | `@google/genai` (server-side only, configurable `GEMINI_MODEL`, default `gemini-2.5-flash`) |

### Continuous Voice Session Lifecycle

```text
[idle] ──(Start Voice Session)──> [speaking greeting]
   ▲                                       │
   │                                (TTS finished + 320ms cooldown)
   │                                       ▼
[ended] <──(End / Stop Command)── [listening] <──────────────────┐
   │                                       │                     │
   └─(Start New Session)            (speech recognized)          │
                                           ▼                     │
                                    [processing]                 │
                                           │                     │
                                    [speaking reply] ────────────┘
                                           │
                          (Pause / 45s inactivity) ──> [paused]
```

### Privacy & Security Practices

- **No Secrets in Client Code**: Optional `GEMINI_API_KEY` is read strictly server-side in `server.ts`.
- **Sensitive Data Minimization**: Forms accept only the **last 4 digits of Aadhaar** and explicitly instruct citizens never to share full Aadhaar numbers, OTPs, passwords, or banking PINs.
- **Local-Only Document Checks**: Uploaded document images stay inside browser memory (`URL.createObjectURL`, revoked on reset/unmount) and are never sent to external AI services.
- **PII Redaction**: Debug and error logs automatically redact 12-digit Aadhaar sequences and 10-digit phone numbers.
- **Delete My Data**: One-tap button clears all session state, checklists, drafts, and object URLs.

---

## 6. Quick Start with Docker (Standalone Deployment)

Judges and reviewers can run JANAVAANI from a fresh clone with **zero configuration**—no `.env` file and no `GEMINI_API_KEY` are required:

```bash
git clone <PUBLIC_REPOSITORY_URL>
cd JANAVAANI
docker compose up --build
```

Then open **`http://localhost:3000`** in Chrome or Edge.

### Verify Health Endpoint

```bash
curl http://localhost:3000/api/health
```

Without an API key, `/api/health` returns:

```json
{
  "status": "ok",
  "service": "janavaani",
  "mode": "local-assistance",
  "geminiConfigured": false,
  "model": null
}
```

### Running Docker with Optional Gemini AI

To enable optional server-side Gemini NLU and grievance drafting:

```bash
GEMINI_API_KEY=your_key_here docker compose up --build
```

---

## 7. Local Development (Without Docker)

### Prerequisites
- [Bun](https://bun.sh/) `1.2+` (aligned with `bun.lock`) or Node.js `22+`

### Install & Run

```bash
bun install --frozen-lockfile
bun run dev
```

Or build and run in production mode locally:

```bash
bun run build
NODE_ENV=production PORT=3000 bun server.ts
```

Open **`http://localhost:3000`**.

---

## 8. Environment Variables

All environment variables are **optional** (see `.env.example`):

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP server listening port (binds to `0.0.0.0`). |
| `NODE_ENV` | `development` | Set to `production` to serve prebuilt `dist/` assets. |
| `GEMINI_API_KEY` | *(empty)* | Optional Google Gemini API key. If empty or omitted, JANAVAANI runs in full **Local Assistance Mode**. |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Optional public Gemini model override used when `GEMINI_API_KEY` is configured. |
| `APP_URL` | `http://localhost:3000` | Optional public base URL metadata. |

---

## 9. Browser Voice Compatibility & Fallback

- **Best Experience**: Google Chrome or Microsoft Edge (desktop & Android) with microphone permission enabled for full Web Speech API continuous voice sessions (`te-IN`, `hi-IN`, `en-IN`).
- **Unsupported Browsers / Denied Microphone**: JANAVAANI never crashes or freezes—it displays a clear banner and allows full interaction through text input, quick-service cards, and answer chips.

---

## 10. Running Automated Tests

```bash
bun test
```

Type-check and production build verification:

```bash
bun run lint
bun run build
```

---

## 11. Known Limitations

- **Web Speech API Regional Accents**: Browser-native speech recognition quality depends on the user's browser engine and installed OS TTS voices for Telugu (`te-IN`) and Hindi (`hi-IN`).
- **Source Verification Freshness**: Official portal URLs and baseline AP service rules are curated locally and marked as requiring official confirmation; JANAVAANI does not scrape live government portals.
- **Document Checks Are Visual Only**: Blur, glare, and resolution checks help citizens avoid rejected uploads, but do not authenticate official government seals or signatures.
- **No Persistent Server Database**: Citizen data is kept ephemeral in the browser session for privacy; closing or clearing the session removes local drafts unless exported as PDF.

---

## 12. Team & Contributions

See [`CONTRIBUTIONS.md`](./CONTRIBUTIONS.md) for the module-by-module engineering breakdown and original-code contribution plan.
