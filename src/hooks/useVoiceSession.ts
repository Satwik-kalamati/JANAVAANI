import { useCallback, useEffect, useRef, useState } from 'react';
import { LanguageCode, LanguagePreference, VoiceSessionState } from '../types';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: {
        transcript: string;
        confidence: number;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

export interface VoiceUtterance {
  transcript: string;
  confidence: number;
}

export interface VoiceSessionCallbacks {
  onUtterance: (utt: VoiceUtterance) => Promise<void> | void;
  onSilencePrompt: () => void;
  onInactivityPause: () => void;
  onPermissionDenied: () => void;
  onUnsupported: () => void;
}

export function getBcp47(lang: LanguageCode | LanguagePreference): string {
  if (lang === 'hi') return 'hi-IN';
  if (lang === 'en') return 'en-IN';
  return 'te-IN';
}

const MAX_CONSECUTIVE_ERRORS = 3;
const ECHO_COOLDOWN_MS = 320;
const DUPLICATE_WINDOW_MS = 1600;
const SILENCE_PROMPT_MS = 6500;
const INACTIVITY_PAUSE_MS = 45000;

/**
 * Continuous Multi-Turn Voice Session Controller for JANAVAANI.
 *
 * Architectural guarantees:
 * - Decouples logical session lifecycle (`sessionActive`) from individual Web Speech API turns.
 * - Strictly pauses SpeechRecognition while assistant SpeechSynthesis is active (zero self-echo).
 * - Automatically resumes listening after speech synthesis completes if the session remains active.
 * - Uses refs for mutable lifecycle flags to eliminate stale React closures and duplicate instances.
 * - Applies bounded retries with backoff (never infinite error loops).
 * - Deduplicates rapid identical transcripts.
 * - Cleanly stops recognition, synthesis, audio meters, and timers upon session termination or unmount.
 */
export function useVoiceSession(
  langPreference: LanguagePreference,
  activeLang: LanguageCode,
  callbacks: VoiceSessionCallbacks
) {
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionState, setSessionState] = useState<VoiceSessionState>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>([0.24, 0.38, 0.52, 0.68, 0.52, 0.38, 0.24]);

  // Ref-backed state for race-free async Web Speech API callbacks
  const sessionActiveRef = useRef(false);
  const sessionStateRef = useRef<VoiceSessionState>('idle');
  const langPrefRef = useRef<LanguagePreference>(langPreference);
  const activeLangRef = useRef<LanguageCode>(activeLang);
  const callbacksRef = useRef<VoiceSessionCallbacks>(callbacks);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recognitionRunningRef = useRef(false);
  const suppressOnEndRestartRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isProcessingRef = useRef(false);

  const silenceTimerRef = useRef<number | null>(null);
  const inactivityTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const speakResumeTimerRef = useRef<number | null>(null);
  const ttsFallbackTimerRef = useRef<number | null>(null);
  const gotSpeechInTurnRef = useRef(false);
  const consecutiveErrorsRef = useRef(0);
  const silencePromptedCountRef = useRef(0);

  const lastFinalRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    langPrefRef.current = langPreference;
  }, [langPreference]);

  useEffect(() => {
    activeLangRef.current = activeLang;
  }, [activeLang]);

  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const updateState = useCallback((next: VoiceSessionState) => {
    sessionStateRef.current = next;
    if (mountedRef.current) {
      setSessionState(next);
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (inactivityTimerRef.current !== null) {
      window.clearTimeout(inactivityTimerRef.current);
      inactivityTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (speakResumeTimerRef.current !== null) {
      window.clearTimeout(speakResumeTimerRef.current);
      speakResumeTimerRef.current = null;
    }
    if (ttsFallbackTimerRef.current !== null) {
      window.clearTimeout(ttsFallbackTimerRef.current);
      ttsFallbackTimerRef.current = null;
    }
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mountedRef.current) {
      setAudioLevels([0.24, 0.38, 0.52, 0.68, 0.52, 0.38, 0.24]);
    }
  }, []);

  const startAudioMeter = useCallback(async () => {
    if (mediaStreamRef.current) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!sessionActiveRef.current || !mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!sessionActiveRef.current || !mountedRef.current) return;
        analyser.getByteFrequencyData(data);
        const bars = [1, 2, 3, 4, 5, 6, 7].map((i) => {
          const val = (data[i] || 28) / 255;
          return Math.max(0.22, Math.min(1, val * 1.45));
        });
        setAudioLevels(bars);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Visual meter degrades smoothly to CSS animated bars
    }
  }, []);

  /**
   * Cleanly stops active recognition instance without ending the logical session.
   */
  const haltRecognitionInstance = useCallback(() => {
    suppressOnEndRestartRef.current = true;
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    recognitionRunningRef.current = false;
    if (mountedRef.current) {
      setInterimTranscript('');
    }
  }, []);

  /**
   * Starts a single Web Speech API listening cycle inside an active session.
   * Never creates duplicate recognition instances and never runs while TTS is speaking.
   */
  const beginListeningCycle = useCallback(() => {
    if (!mountedRef.current || !sessionActiveRef.current) return;
    if (isSpeakingRef.current || isProcessingRef.current) return;
    if (sessionStateRef.current === 'paused' || sessionStateRef.current === 'completed') return;
    if (recognitionRunningRef.current) return;

    if (!speechSupported) {
      updateState('error');
      setLastError('Speech recognition is not supported in this browser.');
      callbacksRef.current.onUnsupported();
      return;
    }

    const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechCtor) {
      updateState('error');
      callbacksRef.current.onUnsupported();
      return;
    }

    haltRecognitionInstance();
    suppressOnEndRestartRef.current = false;

    const recognition = new SpeechCtor();
    recognition.lang =
      langPrefRef.current === 'auto'
        ? getBcp47(activeLangRef.current)
        : getBcp47(langPrefRef.current);
    // Do NOT rely on browser continuous=true alone; explicit turn lifecycle prevents ghost duplicates
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    gotSpeechInTurnRef.current = false;

    const resetInactivityTimer = () => {
      if (inactivityTimerRef.current !== null) {
        window.clearTimeout(inactivityTimerRef.current);
      }
      inactivityTimerRef.current = window.setTimeout(() => {
        if (!sessionActiveRef.current) return;
        if (sessionStateRef.current === 'listening' || sessionStateRef.current === 'waiting_clarification') {
          haltRecognitionInstance();
          stopAudioMeter();
          updateState('paused');
          callbacksRef.current.onInactivityPause();
        }
      }, INACTIVITY_PAUSE_MS);
    };

    recognition.onstart = () => {
      if (!sessionActiveRef.current || !mountedRef.current) {
        try {
          recognition.abort();
        } catch {
          // ignore
        }
        return;
      }
      recognitionRunningRef.current = true;
      updateState('listening');
      startAudioMeter();
      resetInactivityTimer();

      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
      }
      silenceTimerRef.current = window.setTimeout(() => {
        if (!gotSpeechInTurnRef.current && sessionActiveRef.current && !isSpeakingRef.current) {
          silencePromptedCountRef.current += 1;
          if (silencePromptedCountRef.current === 1) {
            callbacksRef.current.onSilencePrompt();
          }
        }
      }, SILENCE_PROMPT_MS);
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      if (!sessionActiveRef.current || isSpeakingRef.current) return;

      let interim = '';
      let finalText = '';
      let finalConf = 0.88;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript || '';
        if (res.isFinal) {
          finalText += text;
          const rawConf = res[0]?.confidence;
          finalConf = typeof rawConf === 'number' && rawConf > 0 ? rawConf : 0.86;
        } else {
          interim += text;
        }
      }

      if (interim || finalText) {
        gotSpeechInTurnRef.current = true;
        silencePromptedCountRef.current = 0;
        consecutiveErrorsRef.current = 0;
        if (silenceTimerRef.current !== null) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
        resetInactivityTimer();
        if (mountedRef.current) {
          setInterimTranscript(interim || finalText);
        }
      }

      const trimmed = finalText.trim();
      if (trimmed) {
        // Deduplication guard against rapid duplicate final events
        const now = Date.now();
        if (
          lastFinalRef.current.text.toLowerCase() === trimmed.toLowerCase() &&
          now - lastFinalRef.current.at < DUPLICATE_WINDOW_MS
        ) {
          return;
        }
        lastFinalRef.current = { text: trimmed, at: now };

        // Pause recognition while processing & waiting for assistant response
        haltRecognitionInstance();
        isProcessingRef.current = true;
        updateState('processing');

        Promise.resolve(
          callbacksRef.current.onUtterance({
            transcript: trimmed,
            confidence: Number(finalConf.toFixed(2)),
          })
        )
          .catch(() => {
            // errors handled by caller
          })
          .finally(() => {
            isProcessingRef.current = false;
            // If caller didn't trigger speak() and session is still active, resume listening
            if (
              sessionActiveRef.current &&
              !isSpeakingRef.current &&
              sessionStateRef.current !== 'paused' &&
              sessionStateRef.current !== 'completed' &&
              sessionStateRef.current !== 'error'
            ) {
              restartTimerRef.current = window.setTimeout(() => {
                beginListeningCycle();
              }, ECHO_COOLDOWN_MS);
            }
          });
      }
    };

    recognition.onerror = (ev) => {
      recognitionRunningRef.current = false;
      const err = ev.error;

      if (err === 'aborted') {
        return;
      }

      if (err === 'not-allowed' || err === 'service-not-allowed') {
        sessionActiveRef.current = false;
        setSessionActive(false);
        setPermissionDenied(true);
        setLastError('Microphone permission denied.');
        clearAllTimers();
        haltRecognitionInstance();
        stopAudioMeter();
        updateState('error');
        callbacksRef.current.onPermissionDenied();
        return;
      }

      if (err === 'no-speech') {
        // Normal silence turn end — let onend schedule gentle restart if session is active
        return;
      }

      consecutiveErrorsRef.current += 1;
      setLastError(`Speech recognition error: ${err}`);

      if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
        haltRecognitionInstance();
        stopAudioMeter();
        updateState('paused');
      }
    };

    recognition.onend = () => {
      recognitionRunningRef.current = false;
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }

      if (
        suppressOnEndRestartRef.current ||
        !sessionActiveRef.current ||
        isSpeakingRef.current ||
        isProcessingRef.current ||
        sessionStateRef.current === 'paused' ||
        sessionStateRef.current === 'completed' ||
        sessionStateRef.current === 'error'
      ) {
        return;
      }

      if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
        updateState('paused');
        return;
      }

      // Bounded restart delay keeps session continuously alive without spin loops
      const backoffMs = 280 + consecutiveErrorsRef.current * 450;
      restartTimerRef.current = window.setTimeout(() => {
        beginListeningCycle();
      }, backoffMs);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRunningRef.current = false;
      consecutiveErrorsRef.current += 1;
      if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
        updateState('paused');
      }
    }
  }, [clearAllTimers, haltRecognitionInstance, speechSupported, startAudioMeter, stopAudioMeter, updateState]);

  /**
   * Speaks assistant response with strict anti-conflict management:
   * 1. Halts recognition immediately so assistant never hears itself.
   * 2. Cancels any prior overlapping utterance.
   * 3. Automatically resumes recognition after TTS completes if `sessionActive` and `resumeListening` are true.
   */
  const speak = useCallback(
    (
      text: string,
      lang: LanguageCode = activeLangRef.current,
      options?: {
        resumeListening?: boolean;
        onDone?: () => void;
        waitingClarification?: boolean;
      }
    ) => {
      const shouldResume = options?.resumeListening ?? true;
      haltRecognitionInstance();

      if (speakResumeTimerRef.current !== null) {
        window.clearTimeout(speakResumeTimerRef.current);
        speakResumeTimerRef.current = null;
      }

      if (!ttsSupported || !text.trim()) {
        isSpeakingRef.current = false;
        options?.onDone?.();
        if (shouldResume && sessionActiveRef.current && sessionStateRef.current !== 'paused' && sessionStateRef.current !== 'completed') {
          speakResumeTimerRef.current = window.setTimeout(() => {
            beginListeningCycle();
          }, ECHO_COOLDOWN_MS);
        }
        return;
      }

      window.speechSynthesis.cancel();
      isSpeakingRef.current = true;
      updateState('speaking');

      const utterance = new SpeechSynthesisUtterance(text);
      const bcp47 = getBcp47(lang);
      utterance.lang = bcp47;
      utterance.rate = 0.94;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === bcp47.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ||
        voices.find((v) => v.lang.toLowerCase().includes('in'));
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      let finished = false;
      const handleFinished = () => {
        if (finished) return;
        finished = true;
        if (ttsFallbackTimerRef.current !== null) {
          window.clearTimeout(ttsFallbackTimerRef.current);
          ttsFallbackTimerRef.current = null;
        }
        isSpeakingRef.current = false;
        options?.onDone?.();

        if (
          shouldResume &&
          sessionActiveRef.current &&
          sessionStateRef.current !== 'paused' &&
          sessionStateRef.current !== 'completed' &&
          sessionStateRef.current !== 'error'
        ) {
          if (options?.waitingClarification) {
            updateState('waiting_clarification');
          }
          speakResumeTimerRef.current = window.setTimeout(() => {
            beginListeningCycle();
          }, ECHO_COOLDOWN_MS);
        } else if (!sessionActiveRef.current && sessionStateRef.current !== 'completed') {
          updateState('idle');
        }
      };

      utterance.onend = handleFinished;
      utterance.onerror = handleFinished;

      // Safety fallback if browser SpeechSynthesis drops the onend event
      if (ttsFallbackTimerRef.current !== null) {
        window.clearTimeout(ttsFallbackTimerRef.current);
      }
      const maxSpeechMs = Math.min(45000, Math.max(8000, text.length * 140));
      ttsFallbackTimerRef.current = window.setTimeout(handleFinished, maxSpeechMs);

      window.speechSynthesis.speak(utterance);
    },
    [beginListeningCycle, haltRecognitionInstance, ttsSupported, updateState]
  );

  const stopSpeaking = useCallback(() => {
    if (ttsFallbackTimerRef.current !== null) {
      window.clearTimeout(ttsFallbackTimerRef.current);
      ttsFallbackTimerRef.current = null;
    }
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    isSpeakingRef.current = false;
  }, [ttsSupported]);

  /**
   * Starts a continuous multi-turn voice session.
   * Only invoked on explicit citizen action (never auto-activates without permission).
   */
  const startSession = useCallback(
    (greetingText?: string, lang?: LanguageCode) => {
      setPermissionDenied(false);
      setLastError(null);
      consecutiveErrorsRef.current = 0;
      silencePromptedCountRef.current = 0;
      sessionActiveRef.current = true;
      setSessionActive(true);
      updateState('idle');

      if (greetingText) {
        speak(greetingText, lang || activeLangRef.current, { resumeListening: true });
      } else {
        beginListeningCycle();
      }
    },
    [beginListeningCycle, speak, updateState]
  );

  /**
   * Temporarily pauses listening without losing session context.
   */
  const pauseSession = useCallback(() => {
    clearAllTimers();
    haltRecognitionInstance();
    stopSpeaking();
    stopAudioMeter();
    if (sessionActiveRef.current) {
      updateState('paused');
    }
  }, [clearAllTimers, haltRecognitionInstance, stopAudioMeter, stopSpeaking, updateState]);

  /**
   * Resumes a paused active session.
   */
  const resumeSession = useCallback(() => {
    if (!sessionActiveRef.current) {
      startSession();
      return;
    }
    consecutiveErrorsRef.current = 0;
    silencePromptedCountRef.current = 0;
    setLastError(null);
    updateState('idle');
    beginListeningCycle();
  }, [beginListeningCycle, startSession, updateState]);

  /**
   * Accessible interrupt control: stops assistant speech and immediately begins listening.
   */
  const interruptAndListen = useCallback(() => {
    if (!sessionActiveRef.current) {
      startSession();
      return;
    }
    stopSpeaking();
    if (speakResumeTimerRef.current !== null) {
      window.clearTimeout(speakResumeTimerRef.current);
      speakResumeTimerRef.current = null;
    }
    consecutiveErrorsRef.current = 0;
    updateState('idle');
    beginListeningCycle();
  }, [beginListeningCycle, startSession, stopSpeaking, updateState]);

  /**
   * Properly terminates the continuous voice session and releases all mic/timer resources.
   * Prevents any automatic recognition restart.
   */
  const endSession = useCallback(
    (closingText?: string, lang?: LanguageCode) => {
      sessionActiveRef.current = false;
      setSessionActive(false);
      clearAllTimers();
      haltRecognitionInstance();
      stopAudioMeter();
      updateState('completed');

      if (closingText) {
        speak(closingText, lang || activeLangRef.current, {
          resumeListening: false,
          onDone: () => updateState('completed'),
        });
      } else {
        stopSpeaking();
      }
    },
    [clearAllTimers, haltRecognitionInstance, speak, stopAudioMeter, stopSpeaking, updateState]
  );

  /**
   * Resets to clean idle state (e.g. Delete My Data or Start New Session).
   */
  const resetToIdle = useCallback(() => {
    sessionActiveRef.current = false;
    setSessionActive(false);
    clearAllTimers();
    haltRecognitionInstance();
    stopSpeaking();
    stopAudioMeter();
    setPermissionDenied(false);
    setLastError(null);
    consecutiveErrorsRef.current = 0;
    silencePromptedCountRef.current = 0;
    updateState('idle');
  }, [clearAllTimers, haltRecognitionInstance, stopAudioMeter, stopSpeaking, updateState]);

  // Cleanup everything on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionActiveRef.current = false;
      clearAllTimers();
      haltRecognitionInstance();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      stopAudioMeter();
    };
  }, [clearAllTimers, haltRecognitionInstance, stopAudioMeter]);

  return {
    speechSupported,
    ttsSupported,
    sessionActive,
    sessionState,
    isListening: sessionState === 'listening',
    isSpeaking: sessionState === 'speaking',
    isProcessing: sessionState === 'processing',
    isPaused: sessionState === 'paused',
    isCompleted: sessionState === 'completed',
    interimTranscript,
    permissionDenied,
    lastError,
    audioLevels,
    startSession,
    pauseSession,
    resumeSession,
    interruptAndListen,
    endSession,
    resetToIdle,
    speak,
    stopSpeaking,
  };
}
