# JANAVAANI — Engineering Modules & Contribution Notes

This document maps the core custom engineering modules implemented in **JANAVAANI** so reviewers and team members can trace responsibility, verify original code requirements, and review testing coverage honestly.

> **Transparency Note for Hackathon Submission:**  
> Portions of this codebase were developed and refined with AI-assisted software engineering tools. Before final hackathon submission, the human team should:
> 1. Confirm the event's specific policy regarding AI-assisted development and the minimum original human-authored code requirement (e.g., 300+ lines of original team code).
> 2. Review, audit, and maintain clear team Git commit history reflecting each teammate's direct authorship and modifications.

---

## Core Custom Engineering Modules

| Module | File Path | Engineering Responsibility |
|---|---|---|
| **Continuous Voice Session Controller** | `src/hooks/useVoiceSession.ts` | Single-activation multi-turn voice state machine (`idle`, `listening`, `processing`, `speaking`, `paused`, `ended`, `error`), STT/TTS echo prevention, auto-resume cooldown, duplicate transcript suppression, silence/inactivity timers, permission error handling, and full lifecycle cleanup. |
| **Conversational Context & Intent Manager** | `src/engine/conversationEngine.ts` | Context-aware explicit termination detection (distinguishing eligibility `"no"` from stop phrases), mid-flow side-question detection and answering (fees, timelines, office locations, documents, helplines) with pending-question resumption, and natural slot corrections. |
| **Deterministic Eligibility & Rule Engine** | `src/engine/rulesEngine.ts` | 4-state deterministic eligibility evaluation (`likely_eligible`, `not_eligible`, `need_more_info`, `unable_to_verify`), AP district & non-AP validation, `minAge` enforcement for Old Age Pension, contradictory input guards, dialect/phonetic slot parsing (`parseAge`, `parseIncomeInRupees`, `parseDistrict`, `parseOccupation`), and PII redaction (`redactPii`). |
| **Local Document Readiness Engine** | `src/engine/documentReadiness.ts` | Client-side file type, size, image resolution, brightness/glare, and edge-sharpness (blur) pixel analysis using HTML5 Canvas without uploading citizen photos to external APIs. |
| **Multilingual Unicode PDF Generator** | `src/engine/pdfGenerator.ts` | Canvas-backed Telugu, Hindi, and English checklist & grievance PDF export styled in the White & Green civic design system. |
| **Standalone Express API & Local Fallback** | `server.ts` | Zero-config startup without `.env` or `GEMINI_API_KEY`, `GET /api/health` readiness endpoint, configurable `GEMINI_MODEL`, request validation, timeouts, security headers, and PII-safe error handling. |
| **Automated Test Suite** | `tests/janavaani.test.ts` | Automated tests covering deterministic rules, missing/under-age pension checks, invalid inputs, 10+ consecutive multi-turn voice conversation flow, intermediate questions, slot corrections, context-aware termination, multilingual parsing, source verification labels, and backend health/no-key mode. |

---

## Team Ownership Template (Fill Before Final Submission)

| Team Member | Role | Owned Modules / Tasks |
|---|---|---|
| *(Add Name 1)* | Voice & Conversational Architecture | `useVoiceSession.ts`, `conversationEngine.ts`, multi-turn voice testing |
| *(Add Name 2)* | Rules Engine, Data Verification & Testing | `rulesEngine.ts`, `services.json`, `janavaani.test.ts`, AP portal verification |
| *(Add Name 3)* | UI/UX, Accessibility & DevOps | White & Green design system, WCAG contrast, `Dockerfile`, `docker-compose.yml` |
