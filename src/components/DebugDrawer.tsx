import {
  AlertTriangle,
  Bug,
  HelpCircle,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { redactPii } from '../engine/rulesEngine';
import { BackendHealthStatus, DebugSnapshot } from '../types';

interface DebugDrawerProps {
  open: boolean;
  onClose: () => void;
  snapshot: DebugSnapshot;
  backendHealth: BackendHealthStatus;
  simulatedOffline: boolean;
  onToggleOffline: () => void;
  onSimulateSilence: () => void;
  onSimulateLowConfidence: () => void;
  onSimulateUnknownService: () => void;
  onSimulateThreeFailures: () => void;
}

export function DebugDrawer({
  open,
  onClose,
  snapshot,
  backendHealth,
  simulatedOffline,
  onToggleOffline,
  onSimulateSilence,
  onSimulateLowConfidence,
  onSimulateUnknownService,
  onSimulateThreeFailures,
}: DebugDrawerProps) {
  if (!open) return null;

  // Always redact phone numbers / ID numbers before rendering debug telemetry
  const safeTranscript = redactPii(snapshot.editedTranscript || snapshot.rawTranscript || '—');

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="JANAVAANI Debug Drawer"
    >
      <div className="h-full w-full max-w-md overflow-y-auto bg-[var(--jv-surface)] text-[var(--jv-text)] border-l border-[var(--jv-border)] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--jv-border)] pb-4">
          <div className="flex items-center gap-2">
            <Bug className="w-6 h-6 text-[var(--jv-primary)]" />
            <h2 className="text-xl font-bold">Debug Inspector</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Debug Drawer"
            className="min-h-[56px] min-w-[56px] rounded-2xl border border-[var(--jv-border)] flex items-center justify-center hover:bg-[var(--jv-surface-muted)]"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Telemetry Readout (PII-redacted) */}
        <div className="mt-4 space-y-4">
          <div className="rounded-2xl bg-[var(--jv-surface-muted)] p-4 border border-[var(--jv-border)]">
            <p className="text-[14px] font-semibold text-[var(--jv-text-muted)]">
              Voice Session & Backend Mode
            </p>
            <p className="mt-1 font-mono text-[15px] font-bold text-[var(--jv-dark)]">
              Session: {snapshot.sessionActive ? 'ACTIVE' : 'INACTIVE'} · State: {snapshot.sessionState}
            </p>
            <p className="mt-1 text-[14px] text-[var(--jv-text-muted)]">
              Backend: {backendHealth.mode} · Gemini key: {backendHealth.geminiConfigured ? 'Configured' : 'Not configured'}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--jv-surface-muted)] p-4 border border-[var(--jv-border)]">
            <p className="text-[14px] font-semibold text-[var(--jv-text-muted)]">
              Transcript (PII Redacted)
            </p>
            <p className="mt-1 font-mono text-[16px] break-words">{safeTranscript}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[var(--jv-surface-muted)] p-4 border border-[var(--jv-border)]">
              <p className="text-[14px] font-semibold text-[var(--jv-text-muted)]">
                Detected Language
              </p>
              <p className="mt-1 font-mono font-bold">
                {snapshot.detectedLanguage.toUpperCase()}
              </p>
              <p className="text-[14px] text-[var(--jv-text-muted)]">
                {snapshot.dialectHint}
              </p>
            </div>

            <div className="rounded-2xl bg-[var(--jv-surface-muted)] p-4 border border-[var(--jv-border)]">
              <p className="text-[14px] font-semibold text-[var(--jv-text-muted)]">
                Confidence
              </p>
              <p className="mt-1 font-mono font-bold tabular-nums">
                {Math.round(snapshot.confidence * 100)}%
              </p>
              <p className="text-[14px] text-[var(--jv-text-muted)]">
                {snapshot.confidence < 0.7 && snapshot.confidence > 0
                  ? 'Below 70% guard'
                  : 'Confirmed threshold'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--jv-surface-muted)] p-4 border border-[var(--jv-border)]">
            <p className="text-[14px] font-semibold text-[var(--jv-text-muted)]">
              Triggered Deterministic Rule
            </p>
            <p className="mt-1 font-mono font-bold text-[var(--jv-primary)]">
              {snapshot.triggeredRuleId || 'NONE'}
            </p>
            <p className="mt-1 text-[15px] text-[var(--jv-text-muted)]">
              Status: {snapshot.ruleStatus || 'Waiting'} · NLU: {snapshot.nluSource} · Failed turns: {snapshot.failedAttempts}
            </p>
            {snapshot.lastApiError && (
              <p className="mt-2 text-[14px] text-[var(--jv-danger-text)]">
                API Notice: {snapshot.lastApiError}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-[var(--jv-surface-muted)] p-4 border border-[var(--jv-border)]">
            <p className="text-[14px] font-semibold text-[var(--jv-text-muted)]">
              Extracted Slots (Non-PII Context)
            </p>
            <pre className="mt-2 overflow-x-auto font-mono text-[14px] leading-relaxed">
              {JSON.stringify(snapshot.extractedSlots, null, 2)}
            </pre>
          </div>
        </div>

        {/* Edge-Case Test Triggers */}
        <div className="mt-6 border-t border-[var(--jv-border)] pt-5">
          <h3 className="font-bold text-[var(--jv-text)] mb-3">
            Error-Handling Test Triggers
          </h3>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                onSimulateSilence();
                onClose();
              }}
              className="min-h-[56px] w-full rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface)] px-4 text-left font-semibold hover:bg-[var(--jv-surface-muted)] flex items-center gap-3"
            >
              <VolumeX className="w-5 h-5 text-[#D97706] shrink-0" />
              <span>Simulate Silence / Noise</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSimulateLowConfidence();
                onClose();
              }}
              className="min-h-[56px] w-full rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface)] px-4 text-left font-semibold hover:bg-[var(--jv-surface-muted)] flex items-center gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0" />
              <span>Simulate Low Confidence (58%)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSimulateUnknownService();
                onClose();
              }}
              className="min-h-[56px] w-full rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface)] px-4 text-left font-semibold hover:bg-[var(--jv-surface-muted)] flex items-center gap-3"
            >
              <HelpCircle className="w-5 h-5 text-[var(--jv-primary)] shrink-0" />
              <span>Simulate Unknown Service</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSimulateThreeFailures();
                onClose();
              }}
              className="min-h-[56px] w-full rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface)] px-4 text-left font-semibold hover:bg-[var(--jv-surface-muted)] flex items-center gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0" />
              <span>Simulate 3 Failed Attempts (Buttons Only)</span>
            </button>

            <button
              type="button"
              onClick={onToggleOffline}
              className={`min-h-[56px] w-full rounded-2xl border px-4 text-left font-semibold flex items-center gap-3 ${
                simulatedOffline
                  ? 'bg-[var(--jv-warn-bg)] border-[var(--jv-warn-border)] text-[var(--jv-warn-text)]'
                  : 'bg-[var(--jv-surface)] border-[var(--jv-border)] hover:bg-[var(--jv-surface-muted)]'
              }`}
            >
              <WifiOff className="w-5 h-5 shrink-0" />
              <span>
                {simulatedOffline
                  ? 'Offline Mode Active (Tap to Restore)'
                  : 'Simulate Offline Mode (Cached Checklists)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
