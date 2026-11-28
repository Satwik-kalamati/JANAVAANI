import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  FileCheck2,
  HelpCircle,
  Info,
  MapPin,
  PhoneCall,
  Play,
  RotateCcw,
  Share2,
  Upload,
  Volume2,
  XCircle,
} from 'lucide-react';
import { DISTRICTS, SERVICES, getServiceById } from '../engine/rulesEngine';
import { analyzeDocumentReadiness } from '../engine/documentReadiness';
import { downloadUnicodePdf } from '../engine/pdfGenerator';
import { UiCopy } from '../data/uiStrings';
import {
  ClarifySlotField,
  DocumentCheckResult,
  ExtractedSlots,
  LanguageCode,
  PublicService,
  RuleEvaluationResult,
  VoiceFlowStep,
} from '../types';
import { ServiceIcon } from './ServiceIcon';

interface ServiceNavigatorCardProps {
  copy: UiCopy;
  activeLang: LanguageCode;
  step: VoiceFlowStep;
  isOffline: boolean;
  silenceNotice: string | null;
  assistantNotice: string | null;
  slots: ExtractedSlots;
  echoTelugu: string;
  disambiguationCandidates: PublicService[];
  clarifyQuestion: ClarifySlotField | null;
  discoveredServices: PublicService[];
  selectedService: PublicService | undefined;
  evaluation: RuleEvaluationResult | null;
  docChecklist: Record<string, 'have' | 'missing'>;
  docChecks: DocumentCheckResult[];
  demoStepIndex: number | null;
  sessionSummaryText: string | null;
  onStartDemo: () => void;
  onNextDemoStep: () => void;
  onStartNewSession: () => void;
  onPickServiceDirect: (serviceId: string) => void;
  onConfirmIntent: (confirmed: boolean) => void;
  onAnswerClarify: (field: ClarifySlotField, value: string | number) => void;
  onSelectDiscoveredService: (serviceId: string) => void;
  onGoToStep: (next: VoiceFlowStep) => void;
  onToggleDocStatus: (docId: string) => void;
  onAddDocCheck: (res: DocumentCheckResult) => void;
  onOpenFormAssistant: (serviceId: string) => void;
  onSpeakText: (text: string, lang?: LanguageCode) => void;
  onCompleteFromChecklist: () => void;
}

const COURSE_CHIPS = [
  { label: 'B.Tech / Engineering', value: 'B.Tech / Engineering' },
  { label: 'Degree (B.Sc / B.Com / B.A)', value: 'Degree (B.Sc / B.Com / B.A)' },
  { label: 'Polytechnic / Diploma', value: 'Polytechnic / Diploma' },
  { label: 'ITI', value: 'ITI' },
  { label: 'Intermediate', value: 'Intermediate (11th / 12th)' },
  { label: 'PG / MBA / MCA', value: 'Post-Graduation (PG / MBA / MCA)' },
];

const INCOME_CHIPS = [
  { label: '₹1,00,000', value: 100000 },
  { label: '₹1,40,000', value: 140000 },
  { label: '₹1,80,000', value: 180000 },
  { label: '₹2,40,000', value: 240000 },
  { label: '₹3,50,000', value: 350000 },
  { label: '₹5,50,000', value: 550000 },
];

const AGE_CHIPS = [
  { label: '45 years', value: 45 },
  { label: '55 years', value: 55 },
  { label: '60 years', value: 60 },
  { label: '65 years', value: 65 },
  { label: '70 years', value: 70 },
  { label: '75 years', value: 75 },
];

const TOP_DISTRICTS = [
  'Guntur',
  'Srikakulam',
  'NTR (Vijayawada)',
  'Visakhapatnam',
  'Anantapur',
  'Kurnool',
  'Tirupati',
  'East Godavari',
];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function ServiceNavigatorCard({
  copy,
  activeLang,
  step,
  isOffline,
  silenceNotice,
  assistantNotice,
  slots,
  echoTelugu,
  disambiguationCandidates,
  clarifyQuestion,
  discoveredServices,
  selectedService,
  evaluation,
  docChecklist,
  docChecks,
  demoStepIndex,
  sessionSummaryText,
  onStartDemo,
  onNextDemoStep,
  onStartNewSession,
  onPickServiceDirect,
  onConfirmIntent,
  onAnswerClarify,
  onSelectDiscoveredService,
  onGoToStep,
  onToggleDocStatus,
  onAddDocCheck,
  onOpenFormAssistant,
  onSpeakText,
  onCompleteFromChecklist,
}: ServiceNavigatorCardProps) {
  const [selectedDocForUpload, setSelectedDocForUpload] = useState<string>('aadhaar');
  const [checkingFile, setCheckingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [offlineSelectedId, setOfflineSelectedId] = useState<string>('income_certificate');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('File exceeds 10 MB safety limit. Please choose a smaller photo or PDF.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setCheckingFile(true);
    try {
      const result = await analyzeDocumentReadiness(file, selectedDocForUpload);
      onAddDocCheck(result);
      const summarySpeech =
        result.overallStatus === 'ready'
          ? activeLang === 'te'
            ? 'పత్రం ఫోటో స్పష్టంగా ఉంది. ఇది ప్రాథమిక తనిఖీ మాత్రమే — అసలు పత్రాలను సచివాలయానికి తీసుకెళ్లండి.'
            : activeLang === 'hi'
            ? 'दस्तावेज़ की फोटो साफ है। यह केवल प्रारंभिक जांच है — कृपया मूल दस्तावेज़ साथ ले जाएं।'
            : 'Document photo looks readable. Visual readiness check only — carry original documents to the centre.'
          : result.checks.find((c) => c.severity === 'issue')?.message[activeLang] ||
            copy.readinessDisclaimer;
      onSpeakText(summarySpeech, activeLang);
    } finally {
      setCheckingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const runSamplePhotoCheck = async (blurry: boolean) => {
    setUploadError(null);
    setCheckingFile(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = blurry ? 320 : 900;
      canvas.height = blurry ? 220 : 600;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = blurry ? '#222222' : '#F4FAF6';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = blurry ? '#353535' : '#00635C';
      ctx.font = blurry ? '12px sans-serif' : 'bold 34px sans-serif';
      ctx.fillText('CITIZEN DOCUMENT SAMPLE PREVIEW', 40, 90);
      ctx.fillStyle = blurry ? '#2E2E2E' : '#17251D';
      ctx.font = blurry ? '10px sans-serif' : '24px sans-serif';
      ctx.fillText('LOCAL BROWSER CLARITY TEST ONLY', 40, 150);
      ctx.fillText('ID: XXXX-XXXX-4821  |  DISTRICT: GUNTUR', 40, 210);

      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/jpeg', blurry ? 0.3 : 0.9)
      );
      const sampleFile = new File(
        [blob],
        blurry ? 'dark_blurry_sample.jpg' : 'clear_document_sample.jpg',
        { type: 'image/jpeg' }
      );
      const result = await analyzeDocumentReadiness(sampleFile, selectedDocForUpload);
      onAddDocCheck(result);
    } finally {
      setCheckingFile(false);
    }
  };

  const handleDownloadChecklistPdf = async () => {
    const svc = selectedService || getServiceById(offlineSelectedId) || SERVICES[0];
    const haveDocs = svc.documents
      .filter((d) => docChecklist[d.id] === 'have')
      .map((d) => `✓ ${d.name[activeLang]} (${d.note[activeLang]})`);
    const missingDocs = svc.documents
      .filter((d) => docChecklist[d.id] !== 'have')
      .map((d) => `☐ ${d.name[activeLang]} (${d.note[activeLang]})`);

    await downloadUnicodePdf({
      fileName: `JANAVAANI_${svc.id}_checklist_${activeLang}.pdf`,
      title: svc.name[activeLang],
      subtitle: `${svc.location[activeLang]} · ${svc.fee[activeLang]}`,
      language: activeLang,
      sections: [
        {
          heading:
            activeLang === 'te'
              ? 'నా వద్ద ఉన్న పత్రాలు (Have)'
              : activeLang === 'hi'
              ? 'उपलब्ध दस्तावेज़ (Have)'
              : 'Documents You Have',
          lines: haveDocs.length > 0 ? haveDocs : ['—'],
        },
        {
          heading:
            activeLang === 'te'
              ? 'ఇంకా అవసరమైన పత్రాలు (Missing)'
              : activeLang === 'hi'
              ? 'बाकी दस्तावेज़ (Missing)'
              : 'Documents Still Needed',
          lines: missingDocs.length > 0 ? missingDocs : ['All listed documents ready!'],
        },
        {
          heading:
            activeLang === 'te'
              ? 'తదుపరి దశలు (Next Steps)'
              : activeLang === 'hi'
              ? 'अगले चरण (Next Steps)'
              : 'Next Steps',
          lines: svc.steps.map((s, i) => `${i + 1}. ${s[activeLang]}`),
        },
        {
          heading: 'Official Portal Reference (Confirm Latest Rules)',
          lines: [
            svc.source.department,
            svc.source.document,
            svc.source.verificationNote[activeLang],
            svc.source.link,
          ],
        },
      ],
      footerNote: `${copy.guidanceDisclaimer} (${copy.civicNotice})`,
    });
  };

  const handleShareChecklist = async () => {
    const svc = selectedService || SERVICES[0];
    const lines = [
      `JANAVAANI Checklist — ${svc.name[activeLang]}`,
      `Fee: ${svc.fee[activeLang]} | Time: ${svc.timeline[activeLang]}`,
      `Where: ${svc.location[activeLang]}`,
      '',
      ...svc.documents.map(
        (d) =>
          `${docChecklist[d.id] === 'have' ? '[HAVE]' : '[MISSING]'} ${d.name[activeLang]}`
      ),
      '',
      `Reference Portal: ${svc.source.link}`,
      copy.guidanceDisclaimer,
    ].join('\n');

    if (navigator.share) {
      try {
        await navigator.share({ title: svc.name[activeLang], text: lines });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(lines);
      setShareToast(
        activeLang === 'te'
          ? 'చెక్‌లిస్ట్ కాపీ చేయబడింది — WhatsApp లేదా SMS లో షేర్ చేయండి.'
          : activeLang === 'hi'
          ? 'चेकलिस्ट कॉपी हो गई — WhatsApp या SMS पर शेयर करें।'
          : 'Checklist copied — paste into WhatsApp or SMS to share.'
      );
      window.setTimeout(() => setShareToast(null), 3500);
    } catch {
      setShareToast(lines);
    }
  };

  // OFFLINE CACHED CHECKLIST MODE
  if (isOffline) {
    const cachedSvc = getServiceById(offlineSelectedId) || SERVICES[0];
    return (
      <section className="jv-card rounded-3xl bg-[var(--jv-surface)] border border-[var(--jv-border)] p-5 shadow-sm space-y-5">
        <div className="rounded-2xl bg-[var(--jv-warn-bg)] border border-[var(--jv-warn-border)] p-4 text-[var(--jv-warn-text)] font-semibold">
          {copy.offlineBanner}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {SERVICES.map((svc) => (
            <button
              key={svc.id}
              type="button"
              onClick={() => setOfflineSelectedId(svc.id)}
              className={`min-h-[60px] rounded-2xl border p-3 text-left font-semibold flex items-center gap-2.5 transition-colors ${
                offlineSelectedId === svc.id
                  ? 'jv-primary-btn bg-[var(--jv-primary)] text-white border-[var(--jv-primary)]'
                  : 'bg-[var(--jv-surface-muted)] text-[var(--jv-text)] border-[var(--jv-border)]'
              }`}
            >
              <ServiceIcon icon={svc.icon} className="w-6 h-6 shrink-0" />
              <span className="leading-tight text-[16px]">{svc.shortName[activeLang]}</span>
            </button>
          ))}
        </div>

        <div className="border-t border-[var(--jv-border)] pt-4 space-y-3">
          <h2 className="text-[22px] font-bold text-[var(--jv-dark)]">
            {cachedSvc.name[activeLang]}
          </h2>
          <p className="text-[16px] text-[var(--jv-text-muted)]">
            {cachedSvc.fee[activeLang]} · {cachedSvc.timeline[activeLang]} · {cachedSvc.location[activeLang]}
          </p>
          <ul className="space-y-2.5">
            {cachedSvc.documents.map((doc) => {
              const have = docChecklist[doc.id] === 'have';
              return (
                <li key={doc.id}>
                  <button
                    type="button"
                    onClick={() => onToggleDocStatus(doc.id)}
                    className={`min-h-[56px] w-full rounded-2xl border px-4 py-3 text-left flex items-center justify-between gap-3 ${
                      have
                        ? 'bg-[var(--jv-success-bg)] border-[var(--jv-success-border)] text-[var(--jv-success-text)]'
                        : 'bg-[var(--jv-surface-muted)] border-[var(--jv-border)] text-[var(--jv-text)]'
                    }`}
                  >
                    <span className="font-semibold">{doc.name[activeLang]}</span>
                    <span className="font-bold whitespace-nowrap shrink-0">
                      {have ? `✓ ${copy.checklist.have}` : `☐ ${copy.checklist.missing}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={handleDownloadChecklistPdf}
            className="jv-primary-btn min-h-[56px] w-full rounded-2xl bg-[var(--jv-primary)] text-white font-semibold flex items-center justify-center gap-2"
          >
            <Download className="w-5 h-5" />
            <span>{copy.checklist.downloadPdf}</span>
          </button>
        </div>
      </section>
    );
  }

  const stepOrder: Array<{ id: VoiceFlowStep; label: string }> = [
    { id: 'confirm_intent', label: copy.steps.understand },
    { id: 'clarify', label: copy.steps.clarify },
    { id: 'discover', label: copy.steps.discover },
    { id: 'verify', label: copy.steps.verify },
    { id: 'assist', label: copy.steps.assist },
    { id: 'readiness', label: copy.steps.readiness },
    { id: 'prepare', label: copy.steps.prepare },
  ];

  const activeIndex = stepOrder.findIndex((s) => s.id === step);

  return (
    <section
      aria-label="JANAVAANI Answer Card"
      className="jv-card rounded-3xl bg-[var(--jv-surface)] border border-[var(--jv-border)] p-5 shadow-sm space-y-5"
    >
      {/* Demo Guide Banner if Telugu Demo is active */}
      {demoStepIndex !== null && (
        <div className="rounded-2xl bg-[var(--jv-surface-accent)] border border-[var(--jv-primary)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-bold text-[var(--jv-dark)]">
              {copy.demoBtn} ({demoStepIndex + 1}/8)
            </p>
            <p className="text-[15px] text-[var(--jv-text-muted)]">
              {activeLang === 'te'
                ? 'తదుపరి దశను చూడటానికి బటన్ నొక్కండి.'
                : 'Tap Next Demo Step to walk through the complete flow.'}
            </p>
          </div>
          {demoStepIndex < 7 && (
            <button
              type="button"
              onClick={onNextDemoStep}
              className="jv-primary-btn min-h-[56px] rounded-2xl bg-[var(--jv-secondary)] px-5 font-bold text-white hover:bg-[var(--jv-secondary-hover)] flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <span>{activeLang === 'te' ? 'తదుపరి దశ' : 'Next Demo Step'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          )}
        </div>
      )}

      {/* Intermediate Answer / Slot Correction Notice */}
      {assistantNotice && (
        <div className="rounded-2xl bg-[var(--jv-surface-accent)] border border-[var(--jv-primary)] p-4 text-[var(--jv-dark)] flex items-start gap-3">
          <Info className="w-6 h-6 shrink-0 mt-0.5 text-[var(--jv-primary)]" />
          <p className="font-semibold leading-snug">{assistantNotice}</p>
        </div>
      )}

      {/* Silence / Noise / Inactivity Alert Banner */}
      {silenceNotice && (
        <div className="rounded-2xl bg-[var(--jv-warn-bg)] border border-[var(--jv-warn-border)] p-4 text-[var(--jv-warn-text)] flex items-start gap-3">
          <AlertCircle className="w-6 h-6 shrink-0 mt-0.5" />
          <p className="font-semibold leading-snug">{silenceNotice}</p>
        </div>
      )}

      {/* Clean Progress Bar when past greeting */}
      {activeIndex >= 0 && (
        <nav aria-label="Flow Progress" className="overflow-x-auto pb-1">
          <ol className="flex items-center gap-2 min-w-max">
            {stepOrder.map((st, idx) => {
              const isCurrent = idx === activeIndex;
              const isDone = idx < activeIndex;
              return (
                <li key={st.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!selectedService && idx > 0}
                    onClick={() => {
                      if (selectedService || idx <= activeIndex) {
                        onGoToStep(st.id);
                      }
                    }}
                    className={`min-h-[44px] px-3 rounded-xl text-[15px] font-semibold whitespace-nowrap transition-colors ${
                      isCurrent
                        ? 'jv-primary-btn bg-[var(--jv-primary)] text-white'
                        : isDone
                        ? 'bg-[var(--jv-surface-accent)] text-[var(--jv-dark)]'
                        : 'text-[var(--jv-text-muted)] disabled:opacity-50'
                    }`}
                  >
                    {idx + 1}. {st.label}
                  </button>
                  {idx < stepOrder.length - 1 && (
                    <span className="text-[var(--jv-text-muted)]" aria-hidden="true">
                      /
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      {/* FINAL SESSION SUMMARY SCREEN */}
      {step === 'followup_complete' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-[var(--jv-success-bg)] border-2 border-[var(--jv-success-border)] p-5 space-y-2">
            <div className="flex items-center gap-2.5 text-[var(--jv-success-text)]">
              <CheckCircle2 className="w-7 h-7 shrink-0" />
              <h2 className="text-[22px] font-bold">{copy.sessionSummaryTitle}</h2>
            </div>
            <p className="text-[var(--jv-text)] font-medium leading-snug">
              {sessionSummaryText || copy.closingSpoken}
            </p>
          </div>

          {selectedService && (
            <div className="rounded-2xl bg-[var(--jv-surface-muted)] border border-[var(--jv-border)] p-4 space-y-2">
              <p className="font-bold text-[var(--jv-dark)]">{selectedService.name[activeLang]}</p>
              <p className="text-[16px] text-[var(--jv-text-muted)]">
                {slots.district || 'Andhra Pradesh'}
                {slots.annualIncome !== null
                  ? ` · ₹${slots.annualIncome.toLocaleString('en-IN')}/yr`
                  : ''}
                {slots.age !== null ? ` · Age ${slots.age}` : ''}
                {evaluation ? ` · ${copy.eligibility[evaluation.status]}` : ''}
              </p>
              <button
                type="button"
                onClick={handleDownloadChecklistPdf}
                className="jv-primary-btn mt-2 min-h-[56px] w-full rounded-2xl bg-[var(--jv-primary)] text-white font-bold flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5" />
                <span>{copy.checklist.downloadPdf}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onStartNewSession}
            className="jv-primary-btn min-h-[60px] w-full rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-bold flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-5 h-5" />
            <span>{copy.startNewSession}</span>
          </button>
        </div>
      )}

      {/* STEP 1: GREETING & COMMON SERVICES */}
      {step === 'greeting' && (
        <div className="space-y-5">
          <div>
            <h2 className="text-[24px] font-bold text-[var(--jv-dark)] leading-snug text-balance">
              {copy.greetingHeading}
            </h2>
            <p className="mt-1 text-[var(--jv-text-muted)]">{copy.greetingSub}</p>
          </div>

          {/* Pre-scripted Telugu Demo CTA */}
          <button
            type="button"
            onClick={onStartDemo}
            className="jv-primary-btn min-h-[60px] w-full rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] px-5 py-3.5 text-white font-bold flex items-center justify-center gap-3 shadow-sm transition-colors"
          >
            <Play className="w-6 h-6 fill-current shrink-0" />
            <span>{copy.demoBtn}</span>
          </button>

          {/* 6 Seeded Common Services Grid (Big accessible 56px+ icon tiles) */}
          <div>
            <p className="text-[16px] font-semibold text-[var(--jv-text-muted)] mb-3">
              {activeLang === 'te'
                ? 'లేదా కింది సేవను నేరుగా నొక్కండి:'
                : activeLang === 'hi'
                ? 'या नीचे दी गई सेवा सीधे चुनें:'
                : 'Or tap a common Andhra Pradesh service:'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {SERVICES.map((svc) => (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => onPickServiceDirect(svc.id)}
                  className="min-h-[82px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] hover:border-[var(--jv-primary)] hover:bg-[var(--jv-surface-accent)] p-3.5 text-left transition-colors flex flex-col justify-between gap-2"
                >
                  <div className="text-[var(--jv-primary)]">
                    <ServiceIcon icon={svc.icon} className="w-7 h-7" />
                  </div>
                  <span className="font-bold text-[17px] leading-tight text-[var(--jv-text)]">
                    {svc.shortName[activeLang]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CONFIDENCE < 70%: DISAMBIGUATE (NEVER GUESS) */}
      {step === 'disambiguate' && (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <HelpCircle className="w-7 h-7 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-[22px] font-bold text-[var(--jv-text)]">
                {copy.lowConfidenceTitle}
              </h2>
              <p className="text-[var(--jv-text-muted)] mt-1">{copy.lowConfidenceSub}</p>
            </div>
          </div>

          <div className="space-y-3">
            {disambiguationCandidates.slice(0, 2).map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => onPickServiceDirect(cand.id)}
                className="min-h-[76px] w-full rounded-2xl border-2 border-[var(--jv-primary)] bg-[var(--jv-surface-accent)] hover:bg-[var(--jv-primary)] hover:text-white p-4 text-left transition-colors flex items-center gap-4 group"
              >
                <div className="shrink-0 text-[var(--jv-primary)] group-hover:text-white">
                  <ServiceIcon icon={cand.icon} className="w-8 h-8" />
                </div>
                <div>
                  <p className="font-bold text-[19px]">{cand.name[activeLang]}</p>
                  <p className="text-[15px] opacity-85">{cand.fee[activeLang]}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* UNKNOWN SERVICE: NEVER INVENT */}
      {step === 'unknown_service' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[var(--jv-warn-bg)] border border-[var(--jv-warn-border)] p-5 space-y-3">
            <h2 className="text-[22px] font-bold text-[var(--jv-warn-text)]">
              {copy.unknownServiceTitle}
            </h2>
            <p className="text-[var(--jv-text)]">{copy.unknownServiceBody}</p>
            <div className="pt-2 flex flex-wrap gap-3">
              <a
                href="tel:1902"
                className="jv-primary-btn min-h-[56px] rounded-2xl bg-[var(--jv-primary)] px-5 text-white font-bold flex items-center gap-2"
              >
                <PhoneCall className="w-5 h-5" />
                <span>Call 1902 (AP Helpline)</span>
              </a>
              <button
                type="button"
                onClick={() => onGoToStep('greeting')}
                className="min-h-[56px] rounded-2xl border-2 border-[var(--jv-primary)] px-5 font-bold text-[var(--jv-primary)]"
              >
                {activeLang === 'te' ? '6 సేవలు చూడండి' : 'View 6 Reference Services'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: UNDERSTAND & TELUGU ECHO CONFIRMATION */}
      {step === 'confirm_intent' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-[var(--jv-surface-accent)] border border-[var(--jv-primary)] p-4 space-y-2">
            <p className="text-[15px] font-semibold text-[var(--jv-primary)]">
              {activeLang === 'te' ? 'తెలుగు నిర్ధారణ (Confirm Request)' : 'Telugu Echo Confirmation'}
            </p>
            <p className="text-[21px] font-bold text-[var(--jv-text)] leading-snug">
              {echoTelugu}
            </p>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-y border-[var(--jv-border)] py-4">
            <div>
              <dt className="text-[14px] text-[var(--jv-text-muted)]">
                {activeLang === 'te' ? 'సేవ (Service)' : 'Service'}
              </dt>
              <dd className="font-bold text-[var(--jv-text)]">
                {selectedService ? selectedService.shortName[activeLang] : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[14px] text-[var(--jv-text-muted)]">
                {activeLang === 'te' ? 'ప్రయోజనం (Purpose)' : 'Purpose'}
              </dt>
              <dd className="font-bold text-[var(--jv-text)]">{slots.purpose || 'General'}</dd>
            </div>
            <div>
              <dt className="text-[14px] text-[var(--jv-text-muted)]">
                {activeLang === 'te' ? 'లబ్ధిదారు (Beneficiary)' : 'Beneficiary'}
              </dt>
              <dd className="font-bold text-[var(--jv-text)]">{slots.beneficiary || 'Self'}</dd>
            </div>
          </dl>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onConfirmIntent(true)}
              className="jv-primary-btn min-h-[68px] rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-bold p-3 flex flex-col items-center justify-center transition-colors"
            >
              <span className="flex items-center gap-2 text-[20px]">
                <Check className="w-6 h-6" />
                {copy.yesLabel}
              </span>
              <span className="text-[13px] opacity-90">{copy.yesVoiceHint}</span>
            </button>

            <button
              type="button"
              onClick={() => onConfirmIntent(false)}
              className="min-h-[68px] rounded-2xl border-2 border-[var(--jv-danger-border)] bg-[var(--jv-danger-bg)] text-[var(--jv-danger-text)] font-bold p-3 flex flex-col items-center justify-center transition-colors"
            >
              <span className="flex items-center gap-2 text-[20px]">
                <XCircle className="w-6 h-6" />
                {copy.noLabel}
              </span>
              <span className="text-[13px] opacity-90">{copy.noVoiceHint}</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: CLARIFY (ONE RELEVANT QUESTION AT A TIME: AGE / COURSE / DISTRICT / INCOME) */}
      {step === 'clarify' && clarifyQuestion && (
        <div className="space-y-4">
          <h2 className="text-[22px] font-bold text-[var(--jv-dark)]">
            {clarifyQuestion === 'age' &&
              (activeLang === 'te'
                ? 'దరఖాస్తుదారు వయసు ఎంత సంవత్సరాలు?'
                : activeLang === 'hi'
                ? 'आवेदक की आयु कितने वर्ष है?'
                : "What is the applicant's age in years?")}
            {clarifyQuestion === 'course' &&
              (activeLang === 'te'
                ? 'విద్యార్థి ఏ కోర్సు చదువుతున్నారు?'
                : activeLang === 'hi'
                ? 'छात्र कौन सा कोर्स पढ़ रहे हैं?'
                : 'Which course is the student studying?')}
            {clarifyQuestion === 'district' &&
              (activeLang === 'te'
                ? 'మీ ఆంధ్రప్రదేశ్ జిల్లా ఏది?'
                : activeLang === 'hi'
                ? 'आपका आंध्र प्रदेश जिला कौन सा है?'
                : 'Which Andhra Pradesh district do you live in?')}
            {clarifyQuestion === 'annualIncome' &&
              (activeLang === 'te'
                ? 'మీ కుటుంబ వార్షిక ఆదాయం సుమారు ఎంత?'
                : activeLang === 'hi'
                ? 'आपके परिवार की वार्षिक आय लगभग कितनी है?'
                : 'What is your approximate annual family income?')}
          </h2>

          <p className="text-[16px] text-[var(--jv-text-muted)]">
            {activeLang === 'te'
              ? 'మైక్‌లో మాట్లాడండి (లేదా ముందుగా ఫీజు/సమయం గురించి అడగవచ్చు) లేదా కింది బటన్ నొక్కండి:'
              : activeLang === 'hi'
              ? 'माइक में बोलें (या पहले शुल्क/समय पूछ सकते हैं) या नीचे विकल्प चुनें:'
              : 'Speak naturally (you can even ask about fees or timelines first), or tap below:'}
          </p>

          {clarifyQuestion === 'age' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {AGE_CHIPS.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => onAnswerClarify('age', chip.value)}
                  className="min-h-[58px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] hover:bg-[var(--jv-primary)] hover:text-white px-4 font-bold tabular-nums transition-colors"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}

          {clarifyQuestion === 'course' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {COURSE_CHIPS.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => onAnswerClarify('course', chip.value)}
                  className="min-h-[56px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] hover:bg-[var(--jv-primary)] hover:text-white px-4 font-semibold text-left transition-colors"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}

          {clarifyQuestion === 'district' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                {TOP_DISTRICTS.map((distEn) => {
                  const found = DISTRICTS.find((d) => d.en === distEn);
                  const display = found ? found[activeLang] : distEn;
                  return (
                    <button
                      key={distEn}
                      type="button"
                      onClick={() => onAnswerClarify('district', distEn)}
                      className="min-h-[56px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] hover:bg-[var(--jv-primary)] hover:text-white px-3.5 font-semibold text-left transition-colors"
                    >
                      {display}
                    </button>
                  );
                })}
              </div>
              <label className="block">
                <span className="text-[15px] text-[var(--jv-text-muted)]">
                  {activeLang === 'te' ? 'ఇతర AP జిల్లా ఎంచుకోండి:' : 'Or choose any AP district:'}
                </span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) onAnswerClarify('district', e.target.value);
                  }}
                  className="mt-1.5 min-h-[56px] w-full rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface)] px-4 font-semibold"
                >
                  <option value="" disabled>
                    -- Select AP District --
                  </option>
                  {DISTRICTS.map((d) => (
                    <option key={d.en} value={d.en}>
                      {d[activeLang]} ({d.en})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {clarifyQuestion === 'annualIncome' && (
            <div className="grid grid-cols-2 gap-3">
              {INCOME_CHIPS.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => onAnswerClarify('annualIncome', chip.value)}
                  className="min-h-[58px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] hover:bg-[var(--jv-primary)] hover:text-white px-4 font-bold tabular-nums transition-colors"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STEP 4: DISCOVER (1-3 RELEVANT SERVICE CARDS) */}
      {step === 'discover' && (
        <div className="space-y-4">
          <h2 className="text-[22px] font-bold text-[var(--jv-dark)]">
            {activeLang === 'te'
              ? 'మీకు సరిపోయే ప్రభుత్వ సేవలు'
              : activeLang === 'hi'
              ? 'आपके लिए उपयुक्त सरकारी सेवाएं'
              : 'Matching Andhra Pradesh Services'}
          </h2>

          <div className="space-y-3">
            {discoveredServices.slice(0, 3).map((svc) => (
              <div
                key={svc.id}
                className="rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-xl bg-[var(--jv-primary)] text-white shrink-0">
                      <ServiceIcon icon={svc.icon} className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-[19px] leading-snug text-[var(--jv-text)]">
                        {svc.name[activeLang]}
                      </h3>
                      <p className="text-[15px] text-[var(--jv-text-muted)] mt-0.5">
                        {svc.fee[activeLang]} · {svc.timeline[activeLang]}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSpeakText(svc.spokenSummary[activeLang], activeLang)}
                    aria-label={`Listen to summary of ${svc.name.en}`}
                    className="min-h-[56px] min-w-[56px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface)] flex items-center justify-center text-[var(--jv-primary)] shrink-0"
                  >
                    <Volume2 className="w-6 h-6" />
                  </button>
                </div>

                <p className="text-[17px] text-[var(--jv-text)]">{svc.summary[activeLang]}</p>

                <button
                  type="button"
                  onClick={() => onSelectDiscoveredService(svc.id)}
                  className="jv-primary-btn min-h-[56px] w-full rounded-2xl bg-[var(--jv-primary)] hover:bg-[var(--jv-primary-hover)] text-white font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>
                    {activeLang === 'te'
                      ? 'అర్హత తనిఖీ చేయండి'
                      : activeLang === 'hi'
                      ? 'पात्रता जांचें'
                      : 'Check Eligibility'}
                  </span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 5: VERIFY (4-STATE DETERMINISTIC RULES + HONEST SOURCE METADATA + DISCLAIMER) */}
      {step === 'verify' && selectedService && evaluation && (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[var(--jv-primary)] text-white shrink-0">
              <ServiceIcon icon={selectedService.icon} className="w-6 h-6" />
            </div>
            <h2 className="text-[22px] font-bold text-[var(--jv-text)] leading-tight">
              {selectedService.name[activeLang]}
            </h2>
          </div>

          {/* 4-State Deterministic Eligibility Outcome Banner */}
          <div
            className={`rounded-2xl border-2 p-4 space-y-2 ${
              evaluation.status === 'likely_eligible'
                ? 'bg-[var(--jv-success-bg)] border-[var(--jv-success-border)] text-[var(--jv-success-text)]'
                : evaluation.status === 'need_more_info' || evaluation.status === 'unable_to_verify'
                ? 'bg-[var(--jv-warn-bg)] border-[var(--jv-warn-border)] text-[var(--jv-warn-text)]'
                : 'bg-[var(--jv-danger-bg)] border-[var(--jv-danger-border)] text-[var(--jv-danger-text)]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {evaluation.status === 'likely_eligible' && <CheckCircle2 className="w-7 h-7 shrink-0" />}
              {(evaluation.status === 'need_more_info' || evaluation.status === 'unable_to_verify') && (
                <HelpCircle className="w-7 h-7 shrink-0" />
              )}
              {evaluation.status === 'not_eligible' && <XCircle className="w-7 h-7 shrink-0" />}
              <span className="text-[21px] font-bold">
                {copy.eligibility[evaluation.status]}
              </span>
            </div>
            <p className="text-[var(--jv-text)] font-medium leading-snug">
              {evaluation.explanation[activeLang]}
            </p>
            <p className="text-[14px] font-mono text-[var(--jv-text-muted)]">
              Local Deterministic Rule: {evaluation.triggeredRuleId}
            </p>
          </div>

          {/* Official Source Reference (honest verification status — never fabricated dates) */}
          <div className="rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] p-4 space-y-1.5 text-[16px]">
            <p className="font-bold text-[var(--jv-dark)] flex items-center gap-2">
              <Info className="w-5 h-5 shrink-0 text-[var(--jv-primary)]" />
              <span>{selectedService.source.department}</span>
            </p>
            <p className="text-[var(--jv-text)]">{selectedService.source.document}</p>
            <p className="text-[15px] text-[var(--jv-warn-text)] font-semibold">
              {selectedService.source.verificationNote[activeLang]}
            </p>
            <a
              href={selectedService.source.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--jv-primary)] underline min-h-[44px]"
            >
              <span>{selectedService.source.link}</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          {/* Mandatory Guidance Disclaimer */}
          <p className="rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-accent)] p-3.5 text-[16px] font-semibold text-[var(--jv-dark)]">
            {copy.guidanceDisclaimer}
            {activeLang !== 'en' && (
              <span className="block text-[14px] text-[var(--jv-text-muted)] mt-0.5">
                This is guidance only, not official approval. Final decision rests with the competent authority.
              </span>
            )}
          </p>

          <button
            type="button"
            onClick={() => onGoToStep('assist')}
            className="jv-primary-btn min-h-[60px] w-full rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <span>
              {activeLang === 'te'
                ? 'దరఖాస్తు విధానం & రుసుము చూడండి'
                : activeLang === 'hi'
                ? 'आवेदन प्रक्रिया और शुल्क देखें'
                : 'See Application Steps & Fee'}
            </span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* STEP 6: ASSIST (STEPS, LOCATION, FEES, TIMELINE + VOICE FORM LINK) */}
      {step === 'assist' && selectedService && (
        <div className="space-y-5">
          <h2 className="text-[22px] font-bold text-[var(--jv-dark)]">
            {selectedService.name[activeLang]}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-y border-[var(--jv-border)] py-4">
            <div>
              <p className="text-[14px] text-[var(--jv-text-muted)]">
                {activeLang === 'te' ? 'సూచన రుసుము' : activeLang === 'hi' ? 'अनुमानित शुल्क' : 'Reference Fee'}
              </p>
              <p className="font-bold text-[var(--jv-text)]">{selectedService.fee[activeLang]}</p>
            </div>
            <div>
              <p className="text-[14px] text-[var(--jv-text-muted)]">
                {activeLang === 'te' ? 'సమయం' : activeLang === 'hi' ? 'समय सीमा' : 'Expected Timeline'}
              </p>
              <p className="font-bold text-[var(--jv-text)]">{selectedService.timeline[activeLang]}</p>
            </div>
            <div>
              <p className="text-[14px] text-[var(--jv-text-muted)] flex items-center gap-1">
                <MapPin className="w-4 h-4" />
                <span>{activeLang === 'te' ? 'ఎక్కడ దరఖాస్తు చేయాలి' : activeLang === 'hi' ? 'कहाँ आवेदन करें' : 'Location'}</span>
              </p>
              <p className="font-bold text-[var(--jv-text)]">{selectedService.location[activeLang]}</p>
            </div>
          </div>

          <ol className="space-y-3">
            {selectedService.steps.map((st, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 rounded-2xl bg-[var(--jv-surface-muted)] p-3.5"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--jv-primary)] text-white font-bold text-[16px]">
                  {idx + 1}
                </span>
                <span className="text-[var(--jv-text)] leading-snug">{st[activeLang]}</span>
              </li>
            ))}
          </ol>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onOpenFormAssistant(selectedService.id)}
              className="min-h-[60px] rounded-2xl border-2 border-[var(--jv-primary)] bg-[var(--jv-surface)] text-[var(--jv-primary)] font-bold px-4 flex items-center justify-center gap-2 hover:bg-[var(--jv-surface-accent)]"
            >
              <ClipboardList className="w-5 h-5 shrink-0" />
              <span>
                {activeLang === 'te'
                  ? 'వాయిస్‌తో ఫారం నింపండి'
                  : activeLang === 'hi'
                  ? 'आवाज़ से फॉर्म भरें'
                  : 'Fill Form by Voice'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onGoToStep('readiness')}
              className="jv-primary-btn min-h-[60px] rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-bold px-4 flex items-center justify-center gap-2"
            >
              <FileCheck2 className="w-5 h-5 shrink-0" />
              <span>
                {activeLang === 'te'
                  ? 'పత్రాల ఫోటో తనిఖీ'
                  : activeLang === 'hi'
                  ? 'दस्तावेज़ फोटो जांचें'
                  : 'Check Document Readiness'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 7: CHECK READINESS (LOCAL BROWSER PHOTO / FILE QUALITY CHECKS ONLY) */}
      {step === 'readiness' && selectedService && (
        <div className="space-y-5">
          <div>
            <h2 className="text-[22px] font-bold text-[var(--jv-dark)]">
              {activeLang === 'te'
                ? 'పత్రాల స్పష్టత తనిఖీ (Readiness Check)'
                : activeLang === 'hi'
                ? 'दस्तावेज़ स्पष्टता जांच'
                : 'Document Photo Readiness Check'}
            </h2>
            <p className="text-[16px] text-[var(--jv-text-muted)] mt-1">
              {copy.readinessDisclaimer}
            </p>
            <p className="text-[14px] text-[var(--jv-primary)] font-semibold mt-1">
              {activeLang === 'te'
                ? 'గోప్యత: మీ ఫోటోలు మీ ఫోన్‌లోనే తనిఖీ చేయబడతాయి — ఏ సర్వర్ లేదా AI కి పంపబడవు.'
                : activeLang === 'hi'
                ? 'गोपनीयता: आपकी फोटो केवल आपके डिवाइस पर जांची जाती है — कहीं अपलोड नहीं होती।'
                : 'Privacy: Photos are checked locally in your browser and are never uploaded or sent to Gemini.'}
            </p>
          </div>

          {uploadError && (
            <p className="rounded-xl bg-[var(--jv-danger-bg)] border border-[var(--jv-danger-border)] p-3 text-[15px] font-semibold text-[var(--jv-danger-text)]">
              {uploadError}
            </p>
          )}

          <label className="block">
            <span className="font-semibold text-[16px]">
              {activeLang === 'te' ? 'ఏ పత్రాన్ని తనిఖీ చేయాలి?' : 'Select document to check:'}
            </span>
            <select
              value={selectedDocForUpload}
              onChange={(e) => setSelectedDocForUpload(e.target.value)}
              className="mt-1.5 min-h-[56px] w-full rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] px-4 font-semibold"
            >
              {selectedService.documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name[activeLang]}
                </option>
              ))}
            </select>
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf"
            capture="environment"
            onChange={handleFileUpload}
            className="hidden"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={checkingFile}
              onClick={() => fileInputRef.current?.click()}
              className="jv-primary-btn min-h-[60px] rounded-2xl bg-[var(--jv-primary)] hover:bg-[var(--jv-primary-hover)] text-white font-bold px-4 flex items-center justify-center gap-2"
            >
              <Camera className="w-5 h-5" />
              <Upload className="w-5 h-5" />
              <span>
                {checkingFile
                  ? 'Checking...'
                  : activeLang === 'te'
                  ? 'ఫోటో తీయండి / అప్‌లోడ్'
                  : activeLang === 'hi'
                  ? 'फोटो लें / अपलोड करें'
                  : 'Take Photo / Upload'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={checkingFile}
                onClick={() => runSamplePhotoCheck(false)}
                className="min-h-[60px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] px-3 font-semibold text-[15px] hover:border-[var(--jv-primary)]"
              >
                Test Clear Photo
              </button>
              <button
                type="button"
                disabled={checkingFile}
                onClick={() => runSamplePhotoCheck(true)}
                className="min-h-[60px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] px-3 font-semibold text-[15px] hover:border-[#D97706]"
              >
                Test Blurry Photo
              </button>
            </div>
          </div>

          {docChecks.length > 0 && (
            <div className="space-y-3">
              {docChecks.map((chk) => (
                <div
                  key={chk.id}
                  className="rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold truncate">{chk.fileName}</p>
                    <span
                      className={`font-bold text-[15px] whitespace-nowrap ${
                        chk.overallStatus === 'ready'
                          ? 'text-[var(--jv-success-text)]'
                          : 'text-[var(--jv-danger-text)]'
                      }`}
                    >
                      {chk.overallStatus === 'ready' ? '✓ Visually Readable' : '⚠ Needs Retake'}
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-[16px]">
                    {chk.checks.map((issue, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="shrink-0 font-bold" aria-hidden="true">
                          {issue.severity === 'ok' ? '✓' : issue.severity === 'warning' ? '!' : '✕'}
                        </span>
                        <span>{issue.message[activeLang]}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => onGoToStep('prepare')}
            className="jv-primary-btn min-h-[60px] w-full rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-bold flex items-center justify-center gap-2"
          >
            <span>
              {activeLang === 'te'
                ? 'తుది చెక్‌లిస్ట్ & PDF తయారు చేయండి'
                : activeLang === 'hi'
                ? 'अंतिम चेकलिस्ट और PDF बनाएं'
                : 'Prepare Final Checklist & PDF'}
            </span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* STEP 8: PREPARE (HAVE / MISSING CHECKLIST + VOICE CORRECTION + FOLLOW-UP CLOSING) */}
      {step === 'prepare' && selectedService && (
        <div className="space-y-5">
          <div>
            <h2 className="text-[22px] font-bold text-[var(--jv-dark)]">
              {selectedService.name[activeLang]} — {copy.steps.prepare}
            </h2>
            <p className="text-[15px] text-[var(--jv-text-muted)] mt-1">
              {copy.checklist.voiceCorrectionHint}
            </p>
          </div>

          <ul className="space-y-2.5">
            {selectedService.documents.map((doc) => {
              const isHave = docChecklist[doc.id] === 'have';
              return (
                <li key={doc.id}>
                  <button
                    type="button"
                    onClick={() => onToggleDocStatus(doc.id)}
                    className={`min-h-[66px] w-full rounded-2xl border-2 px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                      isHave
                        ? 'bg-[var(--jv-success-bg)] border-[var(--jv-success-border)] text-[var(--jv-success-text)]'
                        : 'bg-[var(--jv-surface-muted)] border-[var(--jv-border)] text-[var(--jv-text)]'
                    }`}
                  >
                    <div>
                      <p className="font-bold leading-snug">{doc.name[activeLang]}</p>
                      <p className="text-[14px] opacity-85">{doc.note[activeLang]}</p>
                    </div>
                    <span className="font-bold text-[16px] whitespace-nowrap shrink-0">
                      {isHave ? `✓ ${copy.checklist.have}` : `☐ ${copy.checklist.missing}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="rounded-2xl bg-[var(--jv-surface-accent)] border border-[var(--jv-border)] p-4 space-y-1.5">
            <p className="font-bold text-[var(--jv-dark)]">
              {activeLang === 'te' ? 'తదుపరి అడుగు:' : activeLang === 'hi' ? 'अगला कदम:' : 'Next Step:'}
            </p>
            <p className="text-[17px] text-[var(--jv-text)]">
              {selectedService.location[activeLang]} · {selectedService.fee[activeLang]} · {selectedService.timeline[activeLang]}
            </p>
            <p className="text-[14px] text-[var(--jv-text-muted)]">{copy.guidanceDisclaimer}</p>
          </div>

          {shareToast && (
            <div className="rounded-2xl bg-[var(--jv-success-bg)] p-3.5 text-[var(--jv-success-text)] font-semibold">
              {shareToast}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDownloadChecklistPdf}
              className="jv-primary-btn min-h-[60px] rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-bold px-4 flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" />
              <span>{copy.checklist.downloadPdf}</span>
            </button>

            <button
              type="button"
              onClick={handleShareChecklist}
              className="jv-primary-btn min-h-[60px] rounded-2xl bg-[var(--jv-primary)] hover:bg-[var(--jv-primary-hover)] text-white font-bold px-4 flex items-center justify-center gap-2"
            >
              <Share2 className="w-5 h-5" />
              <span>{copy.checklist.shareChecklist}</span>
            </button>
          </div>

          {/* Closing confirmation prompt */}
          <div className="rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[16px] font-semibold text-[var(--jv-text)]">
              {copy.anyMoreQuestionsPrompt}
            </p>
            <button
              type="button"
              onClick={onCompleteFromChecklist}
              className="min-h-[56px] rounded-2xl border-2 border-[var(--jv-primary)] px-4 font-bold text-[var(--jv-primary)] hover:bg-[var(--jv-surface-accent)] whitespace-nowrap shrink-0"
            >
              {activeLang === 'te' ? 'ఇక చాలు (ముగించు)' : activeLang === 'hi' ? 'बस, समाप्त करें' : "That's All — Finish"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
