import React, { useState } from 'react';
import {
  Check,
  Edit3,
  Hand,
  Mic,
  MicOff,
  Pause,
  Play,
  PhoneOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { UiCopy } from '../data/uiStrings';
import { LanguageCode, QaTurn, VoiceSessionState } from '../types';

interface VoiceConsoleProps {
  copy: UiCopy;
  activeLang: LanguageCode;
  sessionActive: boolean;
  sessionState: VoiceSessionState;
  isListening: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  speechSupported: boolean;
  permissionDenied: boolean;
  buttonOnlyMode: boolean;
  interimTranscript: string;
  transcript: string;
  detectedLangLabel: string;
  confidence: number;
  audioLevels: number[];
  recentTurns: QaTurn[];
  onStartOrToggleSession: () => void;
  onPauseSession: () => void;
  onResumeSession: () => void;
  onInterruptAndSpeak: () => void;
  onEndSession: () => void;
  onSpeakAgain: () => void;
  onReadAloud: () => void;
  onStopSpeaking: () => void;
  onTranscriptSubmit: (text: string) => void;
  onReenableVoice: () => void;
}

export function VoiceConsole({
  copy,
  sessionActive,
  sessionState,
  isListening,
  isSpeaking,
  isPaused,
  speechSupported,
  permissionDenied,
  buttonOnlyMode,
  interimTranscript,
  transcript,
  detectedLangLabel,
  confidence,
  audioLevels,
  recentTurns,
  onStartOrToggleSession,
  onPauseSession,
  onResumeSession,
  onInterruptAndSpeak,
  onEndSession,
  onSpeakAgain,
  onReadAloud,
  onStopSpeaking,
  onTranscriptSubmit,
  onReenableVoice,
}: VoiceConsoleProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [typedInput, setTypedInput] = useState('');

  const startEdit = () => {
    setEditValue(transcript);
    setIsEditing(true);
  };

  const confirmEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editValue.trim()) {
      onTranscriptSubmit(editValue.trim());
    }
    setIsEditing(false);
  };

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (typedInput.trim()) {
      onTranscriptSubmit(typedInput.trim());
      setTypedInput('');
    }
  };

  const statusText = copy.sessionStates[sessionState];

  return (
    <section
      aria-label="Continuous Voice Control Panel"
      className="jv-card rounded-3xl bg-[var(--jv-surface)] border border-[var(--jv-border)] p-5 shadow-sm"
    >
      {/* Session Lifecycle Header Line (clean unboxed text metadata) */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--jv-border)] text-[15px]">
        <span className="font-bold text-[var(--jv-dark)]">
          {sessionActive ? copy.sessionStates[sessionState] : statusText}
        </span>
        <span className="text-[var(--jv-text-muted)]">
          {sessionActive ? 'Continuous Session Active' : 'Hands-Free Ready'}
        </span>
      </div>

      {/* Microphone Permission Denial Alert */}
      {permissionDenied && (
        <div
          role="alert"
          className="mt-4 rounded-2xl bg-[var(--jv-danger-bg)] border border-[var(--jv-danger-border)] p-4 text-[var(--jv-danger-text)] font-semibold leading-snug"
        >
          {copy.micPermissionDenied}
        </div>
      )}

      {/* Button-only guidance banner after 3 failed voice attempts */}
      {buttonOnlyMode && (
        <div className="mt-4 rounded-2xl bg-[var(--jv-warn-bg)] border border-[var(--jv-warn-border)] p-4 text-[var(--jv-warn-text)]">
          <p className="font-semibold leading-snug">{copy.threeFailuresBanner}</p>
          <button
            type="button"
            onClick={onReenableVoice}
            className="jv-primary-btn mt-3 min-h-[56px] w-full rounded-2xl bg-[var(--jv-primary)] px-5 py-3 font-semibold text-white hover:bg-[var(--jv-primary-hover)] transition-colors flex items-center justify-center gap-2"
          >
            <Mic className="w-5 h-5" />
            <span>{copy.enableVoiceAgain}</span>
          </button>
        </div>
      )}

      {/* Primary Mic Orb Stage */}
      {!buttonOnlyMode && (
        <div className="flex flex-col items-center text-center pt-3">
          <div className="relative flex items-center justify-center my-2">
            {isListening && (
              <span
                aria-hidden="true"
                className="jv-mic-ring absolute inset-0 rounded-full bg-[var(--jv-secondary)]"
              />
            )}
            <button
              type="button"
              onClick={
                isSpeaking
                  ? onInterruptAndSpeak
                  : isPaused
                  ? onResumeSession
                  : onStartOrToggleSession
              }
              aria-label={
                isSpeaking
                  ? copy.interruptAndSpeak
                  : isPaused
                  ? copy.resumeSession
                  : sessionActive
                  ? copy.pauseSession
                  : copy.startSession
              }
              className={`jv-primary-btn relative z-10 w-24 h-24 flex items-center justify-center rounded-full shadow-lg transition-transform active:scale-95 ${
                isListening
                  ? 'bg-[var(--jv-secondary)] text-white'
                  : isSpeaking
                  ? 'bg-[var(--jv-dark)] text-white'
                  : isPaused
                  ? 'bg-[#D97706] text-white'
                  : 'bg-[var(--jv-primary)] hover:bg-[var(--jv-primary-hover)] text-white'
              }`}
            >
              {isSpeaking ? (
                <Hand className="w-10 h-10" />
              ) : isPaused ? (
                <Play className="w-10 h-10 fill-current" />
              ) : speechSupported ? (
                <Mic className="w-10 h-10" />
              ) : (
                <MicOff className="w-10 h-10" />
              )}
            </button>
          </div>

          <p className="mt-2 font-bold text-[var(--jv-text)]">
            {isListening
              ? copy.listeningNow
              : isSpeaking
              ? copy.interruptAndSpeak
              : isPaused
              ? copy.resumeSession
              : sessionState === 'processing'
              ? copy.sessionStates.processing
              : copy.startSession}
          </p>

          {/* Live Listening Waveform */}
          <div
            className="mt-3 flex h-10 items-center justify-center gap-1.5"
            aria-hidden="true"
          >
            {audioLevels.map((lvl, idx) => (
              <span
                key={idx}
                className={`w-2 rounded-full transition-transform duration-150 ${
                  isListening
                    ? 'bg-[var(--jv-secondary)] jv-wave-bar'
                    : isSpeaking
                    ? 'bg-[var(--jv-primary)] jv-wave-bar'
                    : 'bg-[var(--jv-border)]'
                }`}
                style={{
                  height:
                    isListening || isSpeaking
                      ? `${Math.round(14 + lvl * 26)}px`
                      : '8px',
                  animationDelay: `${idx * 0.11}s`,
                }}
              />
            ))}
          </div>

          {/* Continuous Session Controls: Interrupt / Pause-Resume / End Session */}
          {sessionActive && (
            <div className="mt-4 w-full grid grid-cols-2 gap-2.5">
              {isSpeaking ? (
                <button
                  type="button"
                  onClick={onInterruptAndSpeak}
                  className="jv-primary-btn min-h-[56px] rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-semibold px-3 flex items-center justify-center gap-2"
                >
                  <Hand className="w-5 h-5 shrink-0" />
                  <span className="truncate">{copy.interruptAndSpeak}</span>
                </button>
              ) : isPaused ? (
                <button
                  type="button"
                  onClick={onResumeSession}
                  className="jv-primary-btn min-h-[56px] rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-semibold px-3 flex items-center justify-center gap-2"
                >
                  <Play className="w-5 h-5 shrink-0 fill-current" />
                  <span className="truncate">{copy.resumeSession}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPauseSession}
                  className="min-h-[56px] rounded-2xl border-2 border-[var(--jv-primary)] bg-[var(--jv-surface-muted)] text-[var(--jv-primary)] font-semibold px-3 flex items-center justify-center gap-2 hover:bg-[var(--jv-surface-accent)]"
                >
                  <Pause className="w-5 h-5 shrink-0" />
                  <span className="truncate">{copy.pauseSession}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onEndSession}
                className="min-h-[56px] rounded-2xl border-2 border-[var(--jv-danger-border)] bg-[var(--jv-danger-bg)] text-[var(--jv-danger-text)] font-bold px-3 flex items-center justify-center gap-2"
              >
                <PhoneOff className="w-5 h-5 shrink-0" />
                <span className="truncate">{copy.endSession}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Transcript Bubble (editable for misrecognition) */}
      {(interimTranscript || transcript) && (
        <div className="mt-4 rounded-2xl bg-[var(--jv-surface-accent)] border border-[var(--jv-border)] p-4">
          <div className="flex items-center justify-between gap-2 text-[15px] text-[var(--jv-text-muted)] mb-1.5">
            <span>
              {detectedLangLabel}
              {confidence > 0 ? ` · ${Math.round(confidence * 100)}%` : ''}
            </span>
            {!isEditing && transcript && (
              <button
                type="button"
                onClick={startEdit}
                className="min-h-[44px] px-3 rounded-xl font-semibold text-[var(--jv-primary)] hover:bg-white/70 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-4 h-4" />
                <span>{copy.editTranscript}</span>
              </button>
            )}
          </div>

          {isEditing ? (
            <form onSubmit={confirmEdit} className="space-y-3">
              <textarea
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                rows={2}
                className="w-full rounded-xl border-2 border-[var(--jv-primary)] bg-[var(--jv-surface)] p-3 text-[var(--jv-text)]"
                autoFocus
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="jv-primary-btn min-h-[56px] flex-1 rounded-xl bg-[var(--jv-primary)] px-4 font-semibold text-white flex items-center justify-center gap-2"
                >
                  <Check className="w-5 h-5" />
                  <span>{copy.saveTranscript}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="min-h-[56px] rounded-xl border border-[var(--jv-border)] bg-[var(--jv-surface)] px-4 font-semibold text-[var(--jv-text)]"
                >
                  ✕
                </button>
              </div>
            </form>
          ) : (
            <p className="font-semibold text-[var(--jv-text)] leading-snug">
              “{interimTranscript || transcript}”
            </p>
          )}
        </div>
      )}

      {/* Speak Again & Read Aloud Action Pair (>= 56px touch targets) */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onSpeakAgain}
          className="min-h-[56px] rounded-2xl border-2 border-[var(--jv-primary)] bg-[var(--jv-surface)] px-3 py-3 font-semibold text-[var(--jv-primary)] hover:bg-[var(--jv-surface-muted)] transition-colors flex items-center justify-center gap-2"
        >
          <RotateCcw className="w-5 h-5 shrink-0" />
          <span className="truncate">{copy.speakAgain}</span>
        </button>

        <button
          type="button"
          onClick={isSpeaking ? onStopSpeaking : onReadAloud}
          className="jv-primary-btn min-h-[56px] rounded-2xl bg-[var(--jv-primary)] px-3 py-3 font-semibold text-white hover:bg-[var(--jv-primary-hover)] transition-colors flex items-center justify-center gap-2"
        >
          {isSpeaking ? (
            <>
              <VolumeX className="w-5 h-5 shrink-0" />
              <span className="truncate">{copy.stopAudio}</span>
            </>
          ) : (
            <>
              <Volume2 className="w-5 h-5 shrink-0" />
              <span className="truncate">{copy.readAloud}</span>
            </>
          )}
        </button>
      </div>

      {/* Text input fallback for noisy MeeSeva centres or unsupported browsers */}
      <form onSubmit={handleTypedSubmit} className="mt-4 flex gap-2">
        <input
          type="text"
          value={typedInput}
          onChange={(e) => setTypedInput(e.target.value)}
          placeholder={copy.typeFallbackPlaceholder}
          aria-label={copy.typeFallbackPlaceholder}
          className="min-h-[56px] flex-1 min-w-0 rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] px-4 text-[var(--jv-text)] placeholder:text-[var(--jv-text-muted)]"
        />
        <button
          type="submit"
          aria-label={copy.sendTextBtn}
          className="jv-primary-btn min-h-[56px] min-w-[56px] rounded-2xl bg-[var(--jv-primary)] px-4 text-white font-semibold hover:bg-[var(--jv-primary-hover)] flex items-center justify-center shrink-0"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>

      {/* Compact Recent Conversation Log (shows multi-turn continuity clearly) */}
      {recentTurns.length > 0 && (
        <div className="mt-4 border-t border-[var(--jv-border)] pt-3 space-y-2">
          <p className="text-[14px] font-semibold text-[var(--jv-text-muted)]">
            Conversation Turns ({recentTurns.length})
          </p>
          <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
            {recentTurns.slice(-4).map((turn) => (
              <div
                key={turn.id}
                className={`rounded-xl px-3 py-2 text-[15px] leading-snug ${
                  turn.speaker === 'citizen'
                    ? 'bg-[var(--jv-surface-accent)] text-[var(--jv-dark)]'
                    : 'bg-[var(--jv-surface-muted)] text-[var(--jv-text)]'
                }`}
              >
                <span className="font-bold mr-1.5">
                  {turn.speaker === 'citizen' ? 'You:' : 'JANAVAANI:'}
                </span>
                <span>{turn.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
