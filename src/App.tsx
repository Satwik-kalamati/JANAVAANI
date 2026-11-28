import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  ClipboardList,
  Compass,
  Contrast,
  Info,
  MessageSquareWarning,
  ShieldCheck,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { UI_STRINGS } from './data/uiStrings';
import {
  EMPTY_SLOTS,
  SERVICES,
  detectLanguageAndDialect,
  evaluateEligibilityDeterministic,
  extractSlotsDeterministic,
  getPendingClarificationQuestions,
  getServiceById,
  parseAge,
  parseAnnualIncome,
  parseCourse,
  parseDistrict,
  parseYesNo,
} from './engine/rulesEngine';
import {
  answerIntermediateQuestion,
  buildClosingSummaryText,
  detectIntermediateQuestion,
  detectSlotCorrection,
  getClarifyPromptText,
  isExplicitTerminationCommand,
} from './engine/conversationEngine';
import { analyzeDocumentReadiness } from './engine/documentReadiness';
import { useVoiceSession } from './hooks/useVoiceSession';
import { VoiceConsole } from './components/VoiceConsole';
import { ServiceNavigatorCard } from './components/ServiceNavigatorCard';
import { FormAssistantModule } from './components/FormAssistantModule';
import { GrievanceAssistantModule } from './components/GrievanceAssistantModule';
import { DebugDrawer } from './components/DebugDrawer';
import {
  ActiveTab,
  BackendHealthStatus,
  ClarifySlotField,
  DebugSnapshot,
  DocumentCheckResult,
  ExtractedSlots,
  GrievanceDraft,
  LanguageCode,
  LanguagePreference,
  PublicService,
  QaTurn,
  RuleEvaluationResult,
  VoiceFlowStep,
} from './types';

const INITIAL_DEBUG: DebugSnapshot = {
  rawTranscript: '',
  editedTranscript: '',
  detectedLanguage: 'te',
  dialectHint: 'Coastal Andhra Telugu',
  confidence: 0,
  nluSource: 'local-deterministic',
  extractedSlots: EMPTY_SLOTS,
  triggeredRuleId: 'NONE',
  ruleStatus: 'Idle',
  sessionState: 'idle',
  sessionActive: false,
  failedAttempts: 0,
  timestamp: new Date().toISOString(),
};

const DEFAULT_HEALTH: BackendHealthStatus = {
  status: 'ok',
  geminiConfigured: false,
  mode: 'local-assistance',
  model: 'gemini-2.5-flash',
};

export default function App() {
  // Preferences & UI state (strictly session-only — never written to localStorage)
  const [activeTab, setActiveTab] = useState<ActiveTab>('services');
  const [langPref, setLangPref] = useState<LanguagePreference>('te');
  const [detectedLang, setDetectedLang] = useState<LanguageCode>('te');
  const [highContrast, setHighContrast] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus>(DEFAULT_HEALTH);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Persistent Multi-Turn Conversation Context
  const [step, setStep] = useState<VoiceFlowStep>('greeting');
  const [transcript, setTranscript] = useState('');
  const [detectedLangLabel, setDetectedLangLabel] = useState('తెలుగు');
  const [confidence, setConfidence] = useState(0);
  const [slots, setSlots] = useState<ExtractedSlots>(EMPTY_SLOTS);
  const [echoTelugu, setEchoTelugu] = useState('');
  const [disambigCandidates, setDisambigCandidates] = useState<PublicService[]>([]);
  const [clarifyQueue, setClarifyQueue] = useState<ClarifySlotField[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('income_certificate');
  const [evaluation, setEvaluation] = useState<RuleEvaluationResult | null>(null);
  const [docChecklist, setDocChecklist] = useState<Record<string, 'have' | 'missing'>>({});
  const [docChecks, setDocChecks] = useState<DocumentCheckResult[]>([]);
  const [silenceNotice, setSilenceNotice] = useState<string | null>(null);
  const [assistantNotice, setAssistantNotice] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [buttonOnlyMode, setButtonOnlyMode] = useState(false);
  const [demoStepIndex, setDemoStepIndex] = useState<number | null>(null);
  const [qaHistory, setQaHistory] = useState<QaTurn[]>([]);
  const [awaitingFurtherQuestions, setAwaitingFurtherQuestions] = useState(false);
  const [sessionSummaryText, setSessionSummaryText] = useState<string | null>(null);

  // Form Assistant & Grievance Assistant Session State
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [grievanceDraft, setGrievanceDraft] = useState<GrievanceDraft | null>(null);

  // Debug Snapshot
  const [debugSnapshot, setDebugSnapshot] = useState<DebugSnapshot>(INITIAL_DEBUG);

  // AbortController ref for cancelling in-flight API requests upon End Session / Delete Data
  const activeFetchRef = useRef<AbortController | null>(null);
  const docChecksRef = useRef<DocumentCheckResult[]>([]);

  useEffect(() => {
    docChecksRef.current = docChecks;
  }, [docChecks]);

  // Cleanup any temporary object URLs on unmount
  useEffect(() => {
    return () => {
      docChecksRef.current.forEach((chk) => {
        if (chk.previewUrl) URL.revokeObjectURL(chk.previewUrl);
      });
    };
  }, []);

  const isOffline = browserOffline || simulatedOffline;
  const activeLang: LanguageCode = langPref === 'auto' ? detectedLang : langPref;
  const copy = UI_STRINGS[activeLang];
  const selectedService = useMemo(
    () => getServiceById(slots.serviceId || selectedServiceId),
    [slots.serviceId, selectedServiceId]
  );

  // Check backend health once on mount so we know whether Gemini is configured
  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Unhealthy'))))
      .then((data) => {
        if (!cancelled) {
          setBackendHealth({
            status: 'ok',
            geminiConfigured: Boolean(data.geminiConfigured),
            mode: data.geminiConfigured ? 'ai-assisted' : 'local-assistance',
            model: data.model || 'gemini-2.5-flash',
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBackendHealth({
            status: 'unreachable',
            geminiConfigured: false,
            mode: 'local-assistance',
            model: 'local-deterministic',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync High Contrast Mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', highContrast);
  }, [highContrast]);

  const appendTurn = useCallback((speaker: 'citizen' | 'assistant', text: string, lang: LanguageCode) => {
    if (!text.trim()) return;
    setQaHistory((prev) => [
      ...prev.slice(-24),
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        speaker,
        text,
        language: lang,
        timestamp: new Date().toISOString(),
      },
    ]);
  }, []);

  // Forward ref to break circular hook dependency cleanly
  const utteranceHandlerRef = useRef<(t: string, c: number) => Promise<void>>(async () => {});

  const voice = useVoiceSession(langPref, activeLang, {
    onUtterance: async ({ transcript: t, confidence: c }) => {
      await utteranceHandlerRef.current(t, c);
    },
    onSilencePrompt: () => {
      setSilenceNotice(copy.silenceMessage);
      voice.speak(copy.silenceMessage, activeLang, { resumeListening: true });
    },
    onInactivityPause: () => {
      setSilenceNotice(copy.inactivityPausedMsg);
    },
    onPermissionDenied: () => {
      setSilenceNotice(copy.micPermissionDenied);
    },
    onUnsupported: () => {
      setSilenceNotice(copy.noSpeechWarning);
    },
  });

  // Sync voice session state into Debug Snapshot
  useEffect(() => {
    setDebugSnapshot((prev) => ({
      ...prev,
      sessionState: voice.sessionState,
      sessionActive: voice.sessionActive,
    }));
  }, [voice.sessionActive, voice.sessionState]);

  // Listen to browser online/offline transitions
  useEffect(() => {
    const onOffline = () => {
      setBrowserOffline(true);
      voice.speak(UI_STRINGS[activeLang].offlineBanner, activeLang, { resumeListening: false });
    };
    const onOnline = () => setBrowserOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [activeLang, voice]);

  // Helper to speak and record assistant reply cleanly in conversation history
  const speakAndRecord = useCallback(
    (
      text: string,
      lang: LanguageCode,
      opts?: { resumeListening?: boolean; waitingClarification?: boolean }
    ) => {
      appendTurn('assistant', text, lang);
      voice.speak(text, lang, {
        resumeListening: opts?.resumeListening ?? voice.sessionActive,
        waitingClarification: opts?.waitingClarification,
      });
    },
    [appendTurn, voice]
  );

  // Terminate continuous session cleanly and display final summary
  const handleEndSessionCleanly = useCallback(
    (langOverride?: LanguageCode) => {
      const lang = langOverride || activeLang;
      if (activeFetchRef.current) {
        activeFetchRef.current.abort();
        activeFetchRef.current = null;
      }
      const summary = buildClosingSummaryText(slots.serviceId || selectedServiceId, slots, lang);
      setSessionSummaryText(summary);
      setAwaitingFurtherQuestions(false);
      setAssistantNotice(null);
      setSilenceNotice(null);
      setStep('followup_complete');
      appendTurn('assistant', UI_STRINGS[lang].closingSpoken, lang);
      voice.endSession(UI_STRINGS[lang].closingSpoken, lang);
    },
    [activeLang, appendTurn, selectedServiceId, slots, voice]
  );

  // Move into Discovery + Deterministic Verify
  const proceedToDiscoveryAndVerify = useCallback(
    (svcId: string, updatedSlots: ExtractedSlots, replyLang: LanguageCode) => {
      const svc = getServiceById(svcId) || SERVICES[0];
      setSelectedServiceId(svc.id);
      const evalRes = evaluateEligibilityDeterministic(svc.id, updatedSlots);
      setEvaluation(evalRes);
      setStep('verify');
      setAwaitingFurtherQuestions(false);

      setDebugSnapshot((d) => ({
        ...d,
        extractedSlots: updatedSlots,
        triggeredRuleId: evalRes.triggeredRuleId,
        ruleStatus: evalRes.status,
      }));

      const spoken = `${UI_STRINGS[replyLang].eligibility[evalRes.status]}. ${evalRes.explanation[replyLang]} ${
        replyLang === 'te'
          ? 'మీకు దరఖాస్తు విధానం మరియు పత్రాల జాబితా కావాలా?'
          : replyLang === 'hi'
          ? 'क्या मैं आवेदन प्रक्रिया और आवश्यक दस्तावेज़ बताऊँ?'
          : 'Would you like to hear the application steps and required documents?'
      }`;
      speakAndRecord(spoken, replyLang, { waitingClarification: true });
    },
    [speakAndRecord]
  );

  const recordFailedAttempt = useCallback(
    (reasonNotice: string) => {
      setFailedAttempts((prev) => {
        const next = prev + 1;
        if (next >= 3) {
          setButtonOnlyMode(true);
          voice.pauseSession();
          speakAndRecord(copy.threeFailuresBanner, activeLang, { resumeListening: false });
        } else {
          speakAndRecord(reasonNotice, activeLang);
        }
        setDebugSnapshot((d) => ({ ...d, failedAttempts: next }));
        return next;
      });
    },
    [activeLang, copy.threeFailuresBanner, speakAndRecord, voice]
  );

  // Step 2 Confirmation handler
  const handleConfirmIntent = useCallback(
    (confirmed: boolean) => {
      setAssistantNotice(null);
      if (!confirmed) {
        setStep('greeting');
        setSilenceNotice(null);
        speakAndRecord(copy.greetingSpoken, activeLang);
        return;
      }

      const svcId = slots.serviceId || selectedServiceId;
      const pending = getPendingClarificationQuestions(svcId, slots);
      if (pending.length > 0) {
        setClarifyQueue(pending);
        setStep('clarify');
        const qText = getClarifyPromptText(pending[0], activeLang);
        speakAndRecord(qText, activeLang, { waitingClarification: true });
      } else {
        proceedToDiscoveryAndVerify(svcId, slots, activeLang);
      }
    },
    [activeLang, copy.greetingSpoken, proceedToDiscoveryAndVerify, selectedServiceId, slots, speakAndRecord]
  );

  // Step 3 Clarify Answer handler
  const handleAnswerClarify = useCallback(
    (field: ClarifySlotField, value: string | number) => {
      setAssistantNotice(null);
      const updatedSlots: ExtractedSlots = {
        ...slots,
        [field]: value,
      };
      setSlots(updatedSlots);

      const remaining = clarifyQueue.filter((q) => q !== field);
      setClarifyQueue(remaining);

      setDebugSnapshot((d) => ({
        ...d,
        extractedSlots: updatedSlots,
      }));

      if (remaining.length > 0) {
        const ack =
          activeLang === 'te'
            ? 'సరే, నమోదు చేశాను. '
            : activeLang === 'hi'
            ? 'ठीक है, समझ गया। '
            : 'Understood. ';
        const nextPrompt = getClarifyPromptText(remaining[0], activeLang);
        speakAndRecord(`${ack}${nextPrompt}`, activeLang, { waitingClarification: true });
      } else {
        proceedToDiscoveryAndVerify(
          updatedSlots.serviceId || selectedServiceId,
          updatedSlots,
          activeLang
        );
      }
    },
    [activeLang, clarifyQueue, proceedToDiscoveryAndVerify, selectedServiceId, slots, speakAndRecord]
  );

  // Main Continuous Multi-Turn Utterance Processor
  const processUtterance = useCallback(
    async (rawText: string, recogConfidence = 0.88) => {
      const cleaned = rawText.trim();
      if (!cleaned) return;

      setSilenceNotice(null);
      setAssistantNotice(null);
      setTranscript(cleaned);
      setConfidence(recogConfidence);

      const { language: uttLang, dialectHint } = detectLanguageAndDialect(cleaned);
      setDetectedLang(uttLang);
      setDetectedLangLabel(
        uttLang === 'te' ? 'తెలుగు' : uttLang === 'hi' ? 'हिन्दी' : 'English'
      );
      const replyLang: LanguageCode = langPref === 'auto' ? uttLang : langPref;
      appendTurn('citizen', cleaned, uttLang);

      // 1. Context-aware explicit session termination check
      if (isExplicitTerminationCommand(cleaned, awaitingFurtherQuestions)) {
        handleEndSessionCleanly(replyLang);
        return;
      }

      // 2. Intermediate side-question check (e.g., "Before that, how much does it cost?")
      const pendingField = step === 'clarify' ? clarifyQueue[0] || null : null;
      const sideTopic = detectIntermediateQuestion(cleaned);
      if (sideTopic && (step === 'clarify' || step === 'verify' || step === 'assist' || step === 'prepare')) {
        const answer = answerIntermediateQuestion(
          sideTopic,
          selectedService,
          pendingField,
          replyLang
        );
        setAssistantNotice(answer);
        speakAndRecord(answer, replyLang, { waitingClarification: Boolean(pendingField) });
        return;
      }

      // 3. Natural mid-conversation correction of previously provided info
      if (step !== 'greeting' && step !== 'confirm_intent') {
        const correction = detectSlotCorrection(cleaned, slots, replyLang);
        if (correction.corrected && selectedService) {
          setSlots(correction.updatedSlots);
          const reEval = evaluateEligibilityDeterministic(
            selectedService.id,
            correction.updatedSlots
          );
          setEvaluation(reEval);
          setDebugSnapshot((d) => ({
            ...d,
            extractedSlots: correction.updatedSlots,
            triggeredRuleId: reEval.triggeredRuleId,
            ruleStatus: reEval.status,
          }));

          const nextMissing = getPendingClarificationQuestions(
            selectedService.id,
            correction.updatedSlots
          );
          if (nextMissing.length > 0 && step === 'clarify') {
            setClarifyQueue(nextMissing);
            const msg = `${correction.summaryMessage} ${getClarifyPromptText(nextMissing[0], replyLang)}`;
            setAssistantNotice(msg);
            speakAndRecord(msg, replyLang, { waitingClarification: true });
          } else {
            const msg = `${correction.summaryMessage} ${UI_STRINGS[replyLang].eligibility[reEval.status]}. ${reEval.explanation[replyLang]}`;
            setAssistantNotice(msg);
            speakAndRecord(msg, replyLang);
          }
          return;
        }
      }

      // 4. Checklist voice updates & follow-up progression
      if (step === 'prepare' && selectedService) {
        const lower = cleaned.toLowerCase();
        const isMissing = /missing|don't have|లేదు|नहीं/i.test(lower);
        const matchedDoc = selectedService.documents.find((doc) =>
          doc.synonyms.some((syn) => lower.includes(syn.toLowerCase()))
        );
        if (matchedDoc) {
          const nextState: 'have' | 'missing' = isMissing ? 'missing' : 'have';
          setDocChecklist((prev) => ({ ...prev, [matchedDoc.id]: nextState }));
          const ack =
            replyLang === 'te'
              ? `${matchedDoc.name.te} — ${nextState === 'have' ? 'నా వద్ద ఉంది' : 'ఇంకా లేదు'} అని మార్చాము. ${UI_STRINGS.te.anyMoreQuestionsPrompt}`
              : replyLang === 'hi'
              ? `${matchedDoc.name.hi} अपडेट किया गया। ${UI_STRINGS.hi.anyMoreQuestionsPrompt}`
              : `Updated ${matchedDoc.name.en} to ${nextState === 'have' ? 'Have it' : 'Missing'}. ${UI_STRINGS.en.anyMoreQuestionsPrompt}`;
          setAwaitingFurtherQuestions(true);
          speakAndRecord(ack, replyLang);
          return;
        }
      }

      // 5. Contextual Yes/No advancement in Verify / Assist stages
      if (step === 'verify' && selectedService && parseYesNo(cleaned) === 'yes') {
        setStep('assist');
        const msg = `${selectedService.fee[replyLang]}. ${selectedService.timeline[replyLang]}. ${selectedService.steps[0][replyLang]} ${
          replyLang === 'te'
            ? 'ఇప్పుడు అవసరమైన పత్రాల చెక్‌లిస్ట్ చూడాలా?'
            : replyLang === 'hi'
            ? 'क्या अब आवश्यक दस्तावेज़ों की चेकलिस्ट देखें?'
            : 'Shall we prepare your document checklist next?'
        }`;
        speakAndRecord(msg, replyLang, { waitingClarification: true });
        return;
      }

      if (step === 'assist' && selectedService && parseYesNo(cleaned) === 'yes') {
        setStep('prepare');
        setAwaitingFurtherQuestions(true);
        const docList = selectedService.documents.map((d) => d.name[replyLang]).join(', ');
        const msg =
          replyLang === 'te'
            ? `అవసరమైన పత్రాలు: ${docList}. ${UI_STRINGS.te.anyMoreQuestionsPrompt}`
            : replyLang === 'hi'
            ? `आवश्यक दस्तावेज़: ${docList}। ${UI_STRINGS.hi.anyMoreQuestionsPrompt}`
            : `Required documents: ${docList}. ${UI_STRINGS.en.anyMoreQuestionsPrompt}`;
        speakAndRecord(msg, replyLang);
        return;
      }

      // 6. Step 2 Confirm Intent Yes / No
      if (step === 'confirm_intent') {
        const yn = parseYesNo(cleaned);
        if (yn === 'yes') {
          setFailedAttempts(0);
          handleConfirmIntent(true);
          return;
        }
        if (yn === 'no') {
          setFailedAttempts(0);
          handleConfirmIntent(false);
          return;
        }
      }

      // 7. Step 3 Clarify single-question voice answer
      if (step === 'clarify' && clarifyQueue.length > 0) {
        const currentQ = clarifyQueue[0];
        if (currentQ === 'age') {
          const parsedAge = parseAge(cleaned, true);
          if (parsedAge !== null) {
            setFailedAttempts(0);
            handleAnswerClarify('age', parsedAge);
            return;
          }
        }
        if (currentQ === 'course') {
          const c = parseCourse(cleaned) || cleaned;
          setFailedAttempts(0);
          handleAnswerClarify('course', c);
          return;
        }
        if (currentQ === 'district') {
          const dist = parseDistrict(cleaned);
          if (dist) {
            setFailedAttempts(0);
            handleAnswerClarify('district', dist);
            return;
          }
        }
        if (currentQ === 'annualIncome') {
          const inc = parseAnnualIncome(cleaned);
          if (inc !== null) {
            setFailedAttempts(0);
            handleAnswerClarify('annualIncome', inc);
            return;
          }
        }
      }

      // 8. Deterministic slot extraction (always runs locally first)
      const det = extractSlotsDeterministic(cleaned, slots, pendingField);

      // Confidence < 70% guard — never guess
      if (recogConfidence < 0.7) {
        const candidates =
          det.rankedServices.length >= 2
            ? det.rankedServices.slice(0, 2).map((r) => r.service)
            : [SERVICES[0], SERVICES[1]];
        setDisambigCandidates(candidates);
        setStep('disambiguate');
        setDebugSnapshot((prev) => ({
          ...prev,
          rawTranscript: cleaned,
          editedTranscript: cleaned,
          detectedLanguage: uttLang,
          dialectHint,
          confidence: recogConfidence,
          nluSource: 'local-deterministic',
          extractedSlots: det.slots,
          triggeredRuleId: 'CONFIDENCE-GUARD-<70%',
          ruleStatus: 'Disambiguation Required',
          failedAttempts: failedAttempts + 1,
          timestamp: new Date().toISOString(),
        }));
        recordFailedAttempt(
          `${UI_STRINGS[replyLang].lowConfidenceTitle} ${candidates[0].name[replyLang]} or ${candidates[1].name[replyLang]}?`
        );
        return;
      }

      // 9. Optional server-side Gemini NLU (skipped completely when no API key is configured or offline)
      let mergedSlots = { ...det.slots };
      let finalEchoTelugu = det.echoTelugu;
      let finalDialect = dialectHint;
      let nluSource: DebugSnapshot['nluSource'] = isOffline
        ? 'offline-cache'
        : 'local-deterministic';
      let lastApiError: string | undefined;
      let isUnknown = det.rankedServices.length === 0;

      if (!isOffline && backendHealth.geminiConfigured) {
        if (activeFetchRef.current) activeFetchRef.current.abort();
        const controller = new AbortController();
        activeFetchRef.current = controller;

        try {
          const resp = await fetch('/api/nlu', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              transcript: cleaned,
              preferredLanguage: langPref,
              currentStep: step,
              currentSlots: slots,
            }),
          });
          if (resp.ok) {
            const payload = await resp.json();
            const g = payload.data;
            nluSource = 'gemini-api';
            if (g.serviceId && getServiceById(g.serviceId)) {
              mergedSlots.serviceId = g.serviceId;
              isUnknown = false;
            }
            if (Array.isArray(g.secondaryServiceIds)) {
              const validSec = g.secondaryServiceIds.filter((id: string) =>
                Boolean(getServiceById(id))
              );
              if (validSec.length > 0) {
                mergedSlots.secondaryServiceIds = Array.from(
                  new Set([...mergedSlots.secondaryServiceIds, ...validSec])
                );
              }
            }
            if (g.purpose) mergedSlots.purpose = g.purpose;
            if (g.beneficiary) mergedSlots.beneficiary = g.beneficiary;
            if (g.course) mergedSlots.course = g.course;
            if (g.district) mergedSlots.district = parseDistrict(g.district) || g.district;
            if (typeof g.annualIncome === 'number' && g.annualIncome >= 0) {
              mergedSlots.annualIncome = g.annualIncome;
            }
            if (typeof g.age === 'number' && g.age >= 0) {
              mergedSlots.age = g.age;
            }
            if (g.occupation) mergedSlots.occupation = g.occupation;
            if (g.echoTelugu) finalEchoTelugu = g.echoTelugu;
            if (g.dialectHint) finalDialect = g.dialectHint;
            if (g.isUnknownService && !mergedSlots.serviceId) isUnknown = true;
          } else {
            const errJson = await resp.json().catch(() => ({}));
            lastApiError = errJson.error || `HTTP ${resp.status}`;
            if (
              errJson.code === 'NO_API_KEY' ||
              errJson.code === 'MODEL_ERROR' ||
              errJson.code === 'INVALID_CREDENTIALS'
            ) {
              setBackendHealth((h) => ({ ...h, geminiConfigured: false, mode: 'local-assistance' }));
            }
          }
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AbortError') return;
          lastApiError = err instanceof Error ? err.message : 'Network error';
        } finally {
          if (activeFetchRef.current === controller) {
            activeFetchRef.current = null;
          }
        }
      }

      // Unknown Service Guard
      if (isUnknown || !mergedSlots.serviceId) {
        setStep('unknown_service');
        setDebugSnapshot((prev) => ({
          ...prev,
          rawTranscript: cleaned,
          editedTranscript: cleaned,
          detectedLanguage: uttLang,
          dialectHint: finalDialect,
          confidence: recogConfidence,
          nluSource,
          extractedSlots: mergedSlots,
          triggeredRuleId: 'UNKNOWN-SERVICE-GUARD',
          ruleStatus: 'Referred to MeeSeva / 1902',
          failedAttempts: failedAttempts + 1,
          lastApiError,
          timestamp: new Date().toISOString(),
        }));
        recordFailedAttempt(UI_STRINGS[replyLang].unknownServiceBody);
        return;
      }

      // Valid Service Extracted -> Step 2 Telugu Echo Confirmation
      setFailedAttempts(0);
      setSlots(mergedSlots);
      setSelectedServiceId(mergedSlots.serviceId);
      setEchoTelugu(finalEchoTelugu);
      setStep('confirm_intent');

      const previewEval = evaluateEligibilityDeterministic(mergedSlots.serviceId, mergedSlots);
      setEvaluation(previewEval);

      setDebugSnapshot((prev) => ({
        ...prev,
        rawTranscript: cleaned,
        editedTranscript: cleaned,
        detectedLanguage: uttLang,
        dialectHint: finalDialect,
        confidence: recogConfidence,
        nluSource,
        extractedSlots: mergedSlots,
        triggeredRuleId: previewEval.triggeredRuleId,
        ruleStatus: previewEval.status,
        failedAttempts: 0,
        lastApiError,
        timestamp: new Date().toISOString(),
      }));

      speakAndRecord(finalEchoTelugu, 'te', { waitingClarification: true });
    },
    [
      appendTurn,
      awaitingFurtherQuestions,
      backendHealth.geminiConfigured,
      clarifyQueue,
      failedAttempts,
      handleAnswerClarify,
      handleConfirmIntent,
      handleEndSessionCleanly,
      isOffline,
      langPref,
      recordFailedAttempt,
      selectedService,
      slots,
      speakAndRecord,
      step,
    ]
  );

  useEffect(() => {
    utteranceHandlerRef.current = processUtterance;
  }, [processUtterance]);

  // Direct tap on one of the 6 common service buttons
  const handlePickServiceDirect = useCallback(
    (serviceId: string) => {
      const svc = getServiceById(serviceId);
      if (!svc) return;
      setSilenceNotice(null);
      setAssistantNotice(null);
      setFailedAttempts(0);
      const nextSlots: ExtractedSlots = {
        ...slots,
        serviceId: svc.id,
        secondaryServiceIds: svc.relatedServiceIds.slice(0, 1),
      };
      setSlots(nextSlots);
      setSelectedServiceId(svc.id);
      const echo = `మీరు ${svc.name.te} గురించి ఎంచుకున్నారు. ఇది సరైనదేనా? అవును లేదా కాదు చెప్పండి.`;
      setEchoTelugu(echo);
      setStep('confirm_intent');
      const evalRes = evaluateEligibilityDeterministic(svc.id, nextSlots);
      setEvaluation(evalRes);
      setDebugSnapshot((d) => ({
        ...d,
        extractedSlots: nextSlots,
        triggeredRuleId: evalRes.triggeredRuleId,
        ruleStatus: evalRes.status,
      }));
      speakAndRecord(echo, 'te', { waitingClarification: true });
    },
    [slots, speakAndRecord]
  );

  // Build readable text for "Read aloud"
  const getCurrentSpokenAnswer = useCallback((): string => {
    if (isOffline) return copy.offlineBanner;
    if (step === 'greeting') return copy.greetingSpoken;
    if (step === 'confirm_intent') return echoTelugu;
    if (step === 'disambiguate') {
      const names = disambigCandidates.map((c) => c.name[activeLang]).join(' or ');
      return `${copy.lowConfidenceTitle} ${names}`;
    }
    if (step === 'unknown_service') return copy.unknownServiceBody;
    if (step === 'clarify' && clarifyQueue[0]) {
      return getClarifyPromptText(clarifyQueue[0], activeLang);
    }
    if (step === 'discover' && selectedService) {
      return selectedService.spokenSummary[activeLang];
    }
    if (step === 'verify' && evaluation) {
      return `${copy.eligibility[evaluation.status]}. ${evaluation.explanation[activeLang]} ${copy.guidanceDisclaimer}`;
    }
    if (step === 'assist' && selectedService) {
      return `${selectedService.name[activeLang]}. ${selectedService.fee[activeLang]}. ${selectedService.timeline[activeLang]}. ${selectedService.steps.map((s) => s[activeLang]).join(' ')}`;
    }
    if (step === 'readiness') return copy.readinessDisclaimer;
    if (step === 'prepare' && selectedService) {
      const haveNames = selectedService.documents
        .filter((d) => docChecklist[d.id] === 'have')
        .map((d) => d.name[activeLang]);
      const missingNames = selectedService.documents
        .filter((d) => docChecklist[d.id] !== 'have')
        .map((d) => d.name[activeLang]);
      return activeLang === 'te'
        ? `మీ వద్ద ఉన్న పత్రాలు: ${haveNames.join(', ') || 'ఏమీ లేవు'}. ఇంకా కావాల్సిన పత్రాలు: ${missingNames.join(', ') || 'అన్నీ సిద్ధంగా ఉన్నాయి'}.`
        : activeLang === 'hi'
        ? `उपलब्ध दस्तावेज़: ${haveNames.join(', ') || 'कोई नहीं'}। बाकी दस्तावेज़: ${missingNames.join(', ') || 'सभी तैयार हैं'}।`
        : `Documents you have: ${haveNames.join(', ') || 'none'}. Still missing: ${missingNames.join(', ') || 'none'}.`;
    }
    if (step === 'followup_complete') return sessionSummaryText || copy.closingSpoken;
    return copy.greetingSpoken;
  }, [
    activeLang,
    clarifyQueue,
    copy,
    disambigCandidates,
    docChecklist,
    echoTelugu,
    evaluation,
    isOffline,
    selectedService,
    sessionSummaryText,
    step,
  ]);

  // Pre-scripted Telugu Demo: "I need an income certificate for my daughter's scholarship"
  const runDemoStep = useCallback(
    async (index: number) => {
      setDemoStepIndex(index);
      setActiveTab('services');
      setLangPref('te');
      setDetectedLang('te');
      setDetectedLangLabel('తెలుగు');
      setSilenceNotice(null);
      setAssistantNotice(null);
      setButtonOnlyMode(false);
      setFailedAttempts(0);

      const demoUtterance = 'నా కూతురి స్కాలర్‌షిప్ కోసం ఆదాయ ధృవీకరణ పత్రం కావాలి';
      const demoEcho =
        'మీరు మీ కూతురి స్కాలర్‌షిప్ కోసం ఆదాయ ధృవీకరణ పత్రం గురించి అడిగారు. ఇది సరైనదేనా? అవును లేదా కాదు చెప్పండి.';

      if (index === 0) {
        setStep('greeting');
        setTranscript('');
        speakAndRecord('నమస్కారం! మీకు ఏ సేవ కావాలి?', 'te', { resumeListening: false });
        return;
      }

      if (index === 1) {
        const demoSlots: ExtractedSlots = {
          ...EMPTY_SLOTS,
          serviceId: 'income_certificate',
          secondaryServiceIds: ['vidya_deevena'],
          purpose: 'Scholarship (స్కాలర్‌షిప్)',
          beneficiary: 'Daughter (కూతురు)',
        };
        setTranscript(demoUtterance);
        setConfidence(0.94);
        setSlots(demoSlots);
        setSelectedServiceId('income_certificate');
        setEchoTelugu(demoEcho);
        setStep('confirm_intent');
        setDebugSnapshot((prev) => ({
          ...prev,
          rawTranscript: demoUtterance,
          editedTranscript: demoUtterance,
          detectedLanguage: 'te',
          dialectHint: 'Coastal Andhra Telugu',
          confidence: 0.94,
          nluSource: 'demo-script',
          extractedSlots: demoSlots,
          triggeredRuleId: 'AP-REV-INC-01-NEED-INFO',
          ruleStatus: 'Awaiting Confirmation',
          failedAttempts: 0,
          timestamp: new Date().toISOString(),
        }));
        speakAndRecord(demoEcho, 'te', { resumeListening: false });
        return;
      }

      if (index === 2) {
        const demoSlots: ExtractedSlots = {
          ...EMPTY_SLOTS,
          serviceId: 'income_certificate',
          secondaryServiceIds: ['vidya_deevena'],
          purpose: 'Scholarship (స్కాలర్‌షిప్)',
          beneficiary: 'Daughter (కూతురు)',
          course: 'B.Tech / Engineering',
          district: 'Guntur',
        };
        setTranscript('అవును — బిటెక్, గుంటూరు జిల్లా');
        setSlots(demoSlots);
        setClarifyQueue(['annualIncome']);
        setStep('clarify');
        speakAndRecord('ధన్యవాదాలు. మీ కుటుంబ వార్షిక ఆదాయం సుమారు ఎంత?', 'te', {
          resumeListening: false,
        });
        return;
      }

      const fullDemoSlots: ExtractedSlots = {
        ...EMPTY_SLOTS,
        serviceId: 'income_certificate',
        secondaryServiceIds: ['vidya_deevena'],
        purpose: 'Scholarship (స్కాలర్‌షిప్)',
        beneficiary: 'Daughter (కూతురు)',
        course: 'B.Tech / Engineering',
        district: 'Guntur',
        annualIncome: 180000,
      };
      const evalRes = evaluateEligibilityDeterministic('income_certificate', fullDemoSlots);

      if (index === 3) {
        setTranscript('లక్ష ఎనభై వేల రూపాయలు (₹1,80,000)');
        setSlots(fullDemoSlots);
        setSelectedServiceId('income_certificate');
        setEvaluation(evalRes);
        setStep('discover');
        setDebugSnapshot((d) => ({
          ...d,
          extractedSlots: fullDemoSlots,
          triggeredRuleId: evalRes.triggeredRuleId,
          ruleStatus: evalRes.status,
        }));
        speakAndRecord(
          'మీ కోసం ఆదాయ ధృవీకరణ పత్రం మరియు విద్యా దీవెన స్కాలర్‌షిప్ సేవలు గుర్తించాము.',
          'te',
          { resumeListening: false }
        );
        return;
      }

      if (index === 4) {
        setSlots(fullDemoSlots);
        setSelectedServiceId('income_certificate');
        setEvaluation(evalRes);
        setStep('verify');
        setDebugSnapshot((d) => ({
          ...d,
          extractedSlots: fullDemoSlots,
          triggeredRuleId: evalRes.triggeredRuleId,
          ruleStatus: evalRes.status,
        }));
        speakAndRecord(
          `${UI_STRINGS.te.eligibility[evalRes.status]}. ${evalRes.explanation.te} ${UI_STRINGS.te.guidanceDisclaimer}`,
          'te',
          { resumeListening: false }
        );
        return;
      }

      if (index === 5) {
        setStep('assist');
        const svc = getServiceById('income_certificate')!;
        speakAndRecord(
          `సూచన రుసుము నలభై ఐదు రూపాయలు. సమయం సుమారు ఏడు పని దినాలు. ${svc.steps[0].te}`,
          'te',
          { resumeListening: false }
        );
        return;
      }

      if (index === 6) {
        setStep('readiness');
        const canvas = document.createElement('canvas');
        canvas.width = 880;
        canvas.height = 560;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, 880, 560);
        ctx.fillStyle = '#00635C';
        ctx.font = 'bold 34px sans-serif';
        ctx.fillText('CITIZEN DOCUMENT SAMPLE PREVIEW', 40, 100);
        ctx.fillStyle = '#17251D';
        ctx.font = '24px sans-serif';
        ctx.fillText('Guntur District · Local Browser Clarity Check', 40, 170);
        const blob = await new Promise<Blob>((resolve) =>
          canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.92)
        );
        const demoFile = new File([blob], 'aadhaar_front_demo.jpg', { type: 'image/jpeg' });
        const checkResult = await analyzeDocumentReadiness(demoFile, 'aadhaar');
        setDocChecks([checkResult]);
        speakAndRecord(
          'ఆధార్ ఫోటో స్పష్టంగా ఉంది. ఇది ప్రాథమిక తనిఖీ మాత్రమే — అసలు పత్రం తప్పనిసరిగా తీసుకెళ్లండి.',
          'te',
          { resumeListening: false }
        );
        return;
      }

      if (index === 7) {
        setDocChecklist({
          aadhaar: 'have',
          rice_card: 'have',
          passport_photo: 'have',
          self_declaration: 'missing',
          bonafide_study: 'missing',
        });
        setAwaitingFurtherQuestions(true);
        setStep('prepare');
        speakAndRecord(
          'మీ చెక్‌లిస్ట్ సిద్ధంగా ఉంది. ఆధార్, రైస్ కార్డు, ఫోటోలు మీ వద్ద ఉన్నాయి. సచివాలయంలో ఆదాయ ఫారం మరియు కాలేజీ బోనఫైడ్ జతచేయండి. PDF డౌన్‌లోడ్ చేసుకోవచ్చు.',
          'te',
          { resumeListening: false }
        );
      }
    },
    [speakAndRecord]
  );

  // Start a clean new voice session
  const handleStartNewSession = useCallback(() => {
    setDemoStepIndex(null);
    setSlots(EMPTY_SLOTS);
    setTranscript('');
    setEchoTelugu('');
    setClarifyQueue([]);
    setEvaluation(null);
    setAssistantNotice(null);
    setSilenceNotice(null);
    setAwaitingFurtherQuestions(false);
    setSessionSummaryText(null);
    setQaHistory([]);
    setStep('greeting');
    voice.startSession(copy.greetingSpoken, activeLang);
  }, [activeLang, copy.greetingSpoken, voice]);

  // Privacy: Wipe ALL session state, cancel fetches, release object URLs & mic resources
  const handleDeleteMyData = () => {
    if (activeFetchRef.current) {
      activeFetchRef.current.abort();
      activeFetchRef.current = null;
    }
    docChecksRef.current.forEach((chk) => {
      if (chk.previewUrl) URL.revokeObjectURL(chk.previewUrl);
    });
    voice.resetToIdle();
    setTranscript('');
    setConfidence(0);
    setSlots(EMPTY_SLOTS);
    setEchoTelugu('');
    setDisambigCandidates([]);
    setClarifyQueue([]);
    setEvaluation(null);
    setDocChecklist({});
    setDocChecks([]);
    setFormValues({});
    setGrievanceDraft(null);
    setSilenceNotice(null);
    setAssistantNotice(null);
    setFailedAttempts(0);
    setButtonOnlyMode(false);
    setDemoStepIndex(null);
    setQaHistory([]);
    setAwaitingFurtherQuestions(false);
    setSessionSummaryText(null);
    setStep('greeting');
    setDebugSnapshot(INITIAL_DEBUG);
    setStatusToast(copy.deletedToast);
    voice.speak(copy.deletedToast, activeLang, { resumeListening: false });
    window.setTimeout(() => setStatusToast(null), 4000);
  };

  // Discovered services list (1-3 cards)
  const discoveredServices: PublicService[] = useMemo(() => {
    const ids = new Set<string>();
    if (slots.serviceId) ids.add(slots.serviceId);
    slots.secondaryServiceIds.forEach((id) => ids.add(id));
    if (ids.size === 0) ids.add('income_certificate');
    const primary = getServiceById(slots.serviceId);
    if (primary) {
      primary.relatedServiceIds.forEach((id) => {
        if (ids.size < 3) ids.add(id);
      });
    }
    return Array.from(ids)
      .map((id) => getServiceById(id))
      .filter((s): s is PublicService => Boolean(s))
      .slice(0, 3);
  }, [slots]);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--jv-bg)] text-[var(--jv-text)] pb-24 lg:pb-8">
      {/* Compact Civic Top Bar (Strictly 3 zones, White & Green design system) */}
      <header className="sticky top-0 z-30 h-[58px] bg-[var(--jv-primary)] text-white border-b-2 border-[var(--jv-dark)] px-4">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('services');
              setStep('greeting');
            }}
            className="text-[20px] font-bold tracking-tight text-white whitespace-nowrap shrink-0 min-h-[44px] flex items-center"
          >
            {copy.brandTitle}
          </button>

          {/* Desktop 3-Module Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-[17px] font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('services')}
              className={`min-h-[44px] px-2 whitespace-nowrap border-b-2 transition-colors ${
                activeTab === 'services'
                  ? 'border-[#86EFAC] text-white'
                  : 'border-transparent text-white/80 hover:text-white'
              }`}
            >
              {copy.tabs.services}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('forms')}
              className={`min-h-[44px] px-2 whitespace-nowrap border-b-2 transition-colors ${
                activeTab === 'forms'
                  ? 'border-[#86EFAC] text-white'
                  : 'border-transparent text-white/80 hover:text-white'
              }`}
            >
              {copy.tabs.forms}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('grievance')}
              className={`min-h-[44px] px-2 whitespace-nowrap border-b-2 transition-colors ${
                activeTab === 'grievance'
                  ? 'border-[#86EFAC] text-white'
                  : 'border-transparent text-white/80 hover:text-white'
              }`}
            >
              {copy.tabs.grievance}
            </button>
          </nav>

          {/* Single Primary Header Action: Delete My Data */}
          <button
            type="button"
            onClick={handleDeleteMyData}
            className="min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 px-3 text-[15px] font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>{copy.deleteDataBtn}</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-3.5 sm:px-6 pt-4 space-y-4">
        {/* Tagline + Independent Civic Notice + Utility Controls */}
        <section aria-label="Language and Accessibility Controls" className="space-y-3">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
            <div>
              <h1 className="text-[20px] sm:text-[22px] font-bold text-[var(--jv-dark)] leading-snug text-balance">
                {copy.tagline}
              </h1>
              <p className="text-[15px] text-[var(--jv-text-muted)]">{copy.civicNotice}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setHighContrast((v) => !v)}
                aria-pressed={highContrast}
                className={`min-h-[56px] rounded-2xl border px-3.5 font-semibold text-[15px] flex items-center gap-2 whitespace-nowrap ${
                  highContrast
                    ? 'jv-primary-btn bg-[var(--jv-secondary)] text-black border-[var(--jv-secondary)]'
                    : 'bg-[var(--jv-surface)] text-[var(--jv-text)] border-[var(--jv-border)] hover:bg-[var(--jv-surface-muted)]'
                }`}
              >
                <Contrast className="w-5 h-5 shrink-0" />
                <span>{copy.highContrastBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => setDebugOpen(true)}
                className="min-h-[56px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface)] hover:bg-[var(--jv-surface-muted)] px-3.5 font-semibold text-[15px] text-[var(--jv-text)] flex items-center gap-2 whitespace-nowrap"
              >
                <Bug className="w-5 h-5 text-[var(--jv-primary)] shrink-0" />
                <span>{copy.debugBtn}</span>
              </button>
            </div>
          </div>

          {/* Language Selector Segmented Control */}
          <div
            role="radiogroup"
            aria-label="Language Selector"
            className="grid grid-cols-4 gap-1.5 rounded-2xl bg-[var(--jv-surface-muted)] p-1.5 border border-[var(--jv-border)]"
          >
            {(
              [
                { id: 'te', label: 'తెలుగు' },
                { id: 'hi', label: 'हिन्दी' },
                { id: 'en', label: 'English' },
                { id: 'auto', label: 'Auto' },
              ] as const
            ).map((opt) => {
              const active = langPref === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setLangPref(opt.id)}
                  className={`min-h-[56px] rounded-xl font-bold text-[16px] sm:text-[18px] transition-colors whitespace-nowrap ${
                    active
                      ? 'jv-primary-btn bg-[var(--jv-primary)] text-white shadow-xs'
                      : 'text-[var(--jv-text)] hover:bg-[var(--jv-surface)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Non-blocking Local Assistance Mode / External AI Privacy Notice */}
        {!backendHealth.geminiConfigured ? (
          <div
            role="status"
            className="rounded-2xl bg-[var(--jv-surface-muted)] border border-[var(--jv-border)] px-4 py-3 text-[15px] text-[var(--jv-dark)] flex items-center gap-3 font-medium"
          >
            <Info className="w-5 h-5 text-[var(--jv-primary)] shrink-0" />
            <span>{copy.localModeBanner}</span>
          </div>
        ) : (
          <div
            role="status"
            className="rounded-2xl bg-[var(--jv-surface-muted)] border border-[var(--jv-border)] px-4 py-3 text-[15px] text-[var(--jv-text-muted)] flex items-center gap-3"
          >
            <ShieldCheck className="w-5 h-5 text-[var(--jv-secondary)] shrink-0" />
            <span>{copy.externalAiPrivacyNote}</span>
          </div>
        )}

        {/* Missing Speech Support / Offline / Privacy Wipe Confirmation */}
        {!voice.speechSupported && (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--jv-warn-bg)] border-2 border-[var(--jv-warn-border)] p-4 text-[var(--jv-warn-text)] flex items-start gap-3 font-semibold"
          >
            <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
            <p>{copy.noSpeechWarning}</p>
          </div>
        )}

        {isOffline && (
          <div
            role="status"
            className="rounded-2xl bg-[var(--jv-warn-bg)] border-2 border-[var(--jv-warn-border)] p-4 text-[var(--jv-warn-text)] flex items-center gap-3 font-semibold"
          >
            <WifiOff className="w-6 h-6 shrink-0" />
            <p>{copy.offlineBanner}</p>
          </div>
        )}

        {statusToast && (
          <div
            role="status"
            className="rounded-2xl bg-[var(--jv-success-bg)] border border-[var(--jv-success-border)] p-4 text-[var(--jv-success-text)] font-bold"
          >
            {statusToast}
          </div>
        )}

        {/* MODULE 1: PUBLIC SERVICE NAVIGATOR */}
        {activeTab === 'services' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-[74px]">
              <VoiceConsole
                copy={copy}
                activeLang={activeLang}
                sessionActive={voice.sessionActive}
                sessionState={voice.sessionState}
                isListening={voice.isListening}
                isSpeaking={voice.isSpeaking}
                isPaused={voice.isPaused}
                speechSupported={voice.speechSupported}
                permissionDenied={voice.permissionDenied}
                buttonOnlyMode={buttonOnlyMode}
                interimTranscript={voice.interimTranscript}
                transcript={transcript}
                detectedLangLabel={detectedLangLabel}
                confidence={confidence}
                audioLevels={voice.audioLevels}
                recentTurns={qaHistory}
                onStartOrToggleSession={() => {
                  setSilenceNotice(null);
                  if (!voice.sessionActive) {
                    voice.startSession(
                      step === 'greeting' ? copy.greetingSpoken : undefined,
                      activeLang
                    );
                  } else {
                    voice.pauseSession();
                  }
                }}
                onPauseSession={voice.pauseSession}
                onResumeSession={voice.resumeSession}
                onInterruptAndSpeak={voice.interruptAndListen}
                onEndSession={() => handleEndSessionCleanly()}
                onSpeakAgain={() => {
                  setSilenceNotice(null);
                  setButtonOnlyMode(false);
                  if (voice.sessionActive) {
                    voice.interruptAndListen();
                  } else {
                    voice.startSession();
                  }
                }}
                onReadAloud={() =>
                  voice.speak(getCurrentSpokenAnswer(), activeLang, {
                    resumeListening: voice.sessionActive,
                  })
                }
                onStopSpeaking={voice.stopSpeaking}
                onTranscriptSubmit={(edited) => processUtterance(edited, 0.95)}
                onReenableVoice={() => {
                  setButtonOnlyMode(false);
                  setFailedAttempts(0);
                  voice.startSession();
                }}
              />
            </div>

            <div className="lg:col-span-7">
              <ServiceNavigatorCard
                copy={copy}
                activeLang={activeLang}
                step={step}
                isOffline={isOffline}
                silenceNotice={silenceNotice}
                assistantNotice={assistantNotice}
                slots={slots}
                echoTelugu={echoTelugu}
                disambiguationCandidates={disambigCandidates}
                clarifyQuestion={clarifyQueue[0] || null}
                discoveredServices={discoveredServices}
                selectedService={selectedService}
                evaluation={evaluation}
                docChecklist={docChecklist}
                docChecks={docChecks}
                demoStepIndex={demoStepIndex}
                sessionSummaryText={sessionSummaryText}
                onStartDemo={() => runDemoStep(1)}
                onNextDemoStep={() => {
                  if (demoStepIndex !== null && demoStepIndex < 7) {
                    runDemoStep(demoStepIndex + 1);
                  }
                }}
                onStartNewSession={handleStartNewSession}
                onPickServiceDirect={handlePickServiceDirect}
                onConfirmIntent={handleConfirmIntent}
                onAnswerClarify={handleAnswerClarify}
                onSelectDiscoveredService={(svcId) => {
                  const nextSlots = { ...slots, serviceId: svcId };
                  setSlots(nextSlots);
                  setSelectedServiceId(svcId);
                  const evalRes = evaluateEligibilityDeterministic(svcId, nextSlots);
                  setEvaluation(evalRes);
                  setStep('verify');
                  setDebugSnapshot((d) => ({
                    ...d,
                    extractedSlots: nextSlots,
                    triggeredRuleId: evalRes.triggeredRuleId,
                    ruleStatus: evalRes.status,
                  }));
                  speakAndRecord(
                    `${copy.eligibility[evalRes.status]}. ${evalRes.explanation[activeLang]} ${copy.guidanceDisclaimer}`,
                    activeLang
                  );
                }}
                onGoToStep={(next) => {
                  setStep(next);
                  if (next === 'prepare') {
                    setAwaitingFurtherQuestions(true);
                  }
                  if (next === 'verify' && selectedService) {
                    const evalRes = evaluateEligibilityDeterministic(selectedService.id, slots);
                    setEvaluation(evalRes);
                  }
                }}
                onToggleDocStatus={(docId) => {
                  setDocChecklist((prev) => ({
                    ...prev,
                    [docId]: prev[docId] === 'have' ? 'missing' : 'have',
                  }));
                }}
                onAddDocCheck={(res) => {
                  setDocChecks((prev) => [res, ...prev]);
                  if (res.overallStatus === 'ready') {
                    setDocChecklist((prev) => ({ ...prev, [res.docId]: 'have' }));
                  }
                }}
                onOpenFormAssistant={(svcId) => {
                  setSelectedServiceId(svcId);
                  setActiveTab('forms');
                }}
                onSpeakText={(txt, lang) =>
                  voice.speak(txt, lang || activeLang, { resumeListening: voice.sessionActive })
                }
                onCompleteFromChecklist={() => handleEndSessionCleanly()}
              />
            </div>
          </div>
        )}

        {/* MODULE 2: FORM ASSISTANT */}
        {activeTab === 'forms' && (
          <div className="mx-auto max-w-3xl">
            <FormAssistantModule
              copy={copy}
              activeLang={activeLang}
              langPreference={langPref}
              selectedServiceId={selectedServiceId}
              onSelectServiceId={setSelectedServiceId}
              knownSlots={slots}
              formValues={formValues}
              onChangeFormValue={(fieldId, val) =>
                setFormValues((prev) => ({ ...prev, [fieldId]: val }))
              }
            />
          </div>
        )}

        {/* MODULE 3: GRIEVANCE ASSISTANT */}
        {activeTab === 'grievance' && (
          <div className="mx-auto max-w-3xl">
            <GrievanceAssistantModule
              copy={copy}
              activeLang={activeLang}
              langPreference={langPref}
              isOffline={isOffline}
              geminiConfigured={backendHealth.geminiConfigured}
              draft={grievanceDraft}
              onSetDraft={setGrievanceDraft}
            />
          </div>
        )}
      </main>

      {/* Fixed Bottom Tab Bar on Mobile (White & Green, >= 56px touch targets) */}
      <nav
        aria-label="Primary Modules"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--jv-surface)]/95 backdrop-blur-md border-t-2 border-[var(--jv-border)] pb-safe"
      >
        <div className="grid grid-cols-3 h-[68px]">
          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`flex flex-col items-center justify-center gap-0.5 font-bold transition-colors ${
              activeTab === 'services'
                ? 'text-[var(--jv-primary)] bg-[var(--jv-surface-accent)]'
                : 'text-[var(--jv-text-muted)]'
            }`}
          >
            <Compass className="w-6 h-6" />
            <span className="text-[14px] whitespace-nowrap">{copy.tabs.services}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('forms')}
            className={`flex flex-col items-center justify-center gap-0.5 font-bold transition-colors ${
              activeTab === 'forms'
                ? 'text-[var(--jv-primary)] bg-[var(--jv-surface-accent)]'
                : 'text-[var(--jv-text-muted)]'
            }`}
          >
            <ClipboardList className="w-6 h-6" />
            <span className="text-[14px] whitespace-nowrap">{copy.tabs.forms}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('grievance')}
            className={`flex flex-col items-center justify-center gap-0.5 font-bold transition-colors ${
              activeTab === 'grievance'
                ? 'text-[var(--jv-primary)] bg-[var(--jv-surface-accent)]'
                : 'text-[var(--jv-text-muted)]'
            }`}
          >
            <MessageSquareWarning className="w-6 h-6" />
            <span className="text-[14px] whitespace-nowrap">{copy.tabs.grievance}</span>
          </button>
        </div>
      </nav>

      {/* Debug Drawer */}
      <DebugDrawer
        open={debugOpen}
        onClose={() => setDebugOpen(false)}
        snapshot={debugSnapshot}
        backendHealth={backendHealth}
        simulatedOffline={simulatedOffline}
        onToggleOffline={() => {
          setSimulatedOffline((prev) => {
            const next = !prev;
            if (next) {
              voice.speak(copy.offlineBanner, activeLang, { resumeListening: false });
            }
            return next;
          });
        }}
        onSimulateSilence={() => {
          setActiveTab('services');
          setStep('greeting');
          setSilenceNotice(copy.silenceMessage);
          recordFailedAttempt(copy.silenceMessage);
        }}
        onSimulateLowConfidence={() => {
          setActiveTab('services');
          processUtterance('aadayam / kulam certificate', 0.58);
        }}
        onSimulateUnknownService={() => {
          setActiveTab('services');
          processUtterance('I need a drone pilot license certificate', 0.91);
        }}
        onSimulateThreeFailures={() => {
          setActiveTab('services');
          setFailedAttempts(3);
          setButtonOnlyMode(true);
          setStep('greeting');
          voice.pauseSession();
          setDebugSnapshot((d) => ({ ...d, failedAttempts: 3 }));
          voice.speak(copy.threeFailuresBanner, activeLang, { resumeListening: false });
        }}
      />
    </div>
  );
}
