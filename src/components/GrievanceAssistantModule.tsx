import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  Mic,
  PhoneCall,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GRIEVANCE_DEPARTMENTS,
  detectLanguageAndDialect,
  draftGrievanceDeterministic,
} from '../engine/rulesEngine';
import { downloadUnicodePdf } from '../engine/pdfGenerator';
import { UiCopy } from '../data/uiStrings';
import { GrievanceDraft, LanguageCode, LanguagePreference } from '../types';
import { useVoiceSession } from '../hooks/useVoiceSession';

interface GrievanceAssistantModuleProps {
  copy: UiCopy;
  activeLang: LanguageCode;
  langPreference: LanguagePreference;
  isOffline: boolean;
  geminiConfigured: boolean;
  draft: GrievanceDraft | null;
  onSetDraft: (draft: GrievanceDraft | null) => void;
}

const SAMPLE_COMPLAINTS = [
  {
    label: 'తెలుగు: 2 నెలలుగా పెన్షన్ రాలేదు (అనంతపురం)',
    text: 'అనంతపురం జిల్లాలో మా అమ్మకు రెండు నెలలుగా వృద్ధాప్య పెన్షన్ రాలేదు. సచివాలయంలో అడిగితే సమాధానం లేదు.',
  },
  {
    label: 'English: Income Certificate delayed 15 days in Guntur',
    text: 'I applied for an Income Certificate at Guntur MeeSeva 15 days ago for my daughter scholarship and it is still pending at VRO.',
  },
  {
    label: 'हिन्दी: राशन कार्ड में नाम नहीं जुड़ा (विशाखापत्तनम)',
    text: 'विशाखापत्तनम में हमारे राशन कार्ड में परिवार का नाम जोड़ने का आवेदन एक महीने से लंबित है।',
  },
];

export function GrievanceAssistantModule({
  copy,
  activeLang,
  langPreference,
  isOffline,
  geminiConfigured,
  draft,
  onSetDraft,
}: GrievanceAssistantModuleProps) {
  const [complaintText, setComplaintText] = useState('');
  const [applicantName, setApplicantName] = useState('');
  const [loading, setLoading] = useState(false);
  const [correctionMode, setCorrectionMode] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const correctionModeRef = useRef(false);

  const generateDraft = async (spokenText: string, isCorrection = false) => {
    if (!spokenText.trim()) return;
    setLoading(true);
    setErrorNote(null);

    const detected =
      langPreference === 'auto'
        ? detectLanguageAndDialect(spokenText).language
        : langPreference;

    const fallback = draftGrievanceDeterministic(
      isCorrection && draft ? `${draft.rawComplaint} (${spokenText})` : spokenText,
      detected,
      draft?.district,
      applicantName
    );

    // Skip network call when offline or Gemini key is not configured on backend
    if (isOffline || !geminiConfigured) {
      onSetDraft(fallback);
      setLoading(false);
      grievanceVoice.speak(`${fallback.subject}. ${fallback.body}`, detected, {
        resumeListening: false,
      });
      return;
    }

    try {
      const resp = await fetch('/api/grievance-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          complaint: spokenText,
          language: detected,
          district: draft?.district || '',
          applicantName,
          existingDraft: isCorrection ? draft : undefined,
          correctionInstruction: isCorrection ? spokenText : undefined,
        }),
      });

      if (!resp.ok) {
        const errPayload = await resp.json().catch(() => ({}));
        throw new Error(errPayload.error || `HTTP ${resp.status}`);
      }

      const json = await resp.json();
      const data = json.data;
      const dept =
        GRIEVANCE_DEPARTMENTS.find((d) => d.id === data.departmentId) ||
        GRIEVANCE_DEPARTMENTS[0];

      const nextDraft: GrievanceDraft = {
        departmentId: dept.id,
        departmentName: dept.name,
        officerTitle: dept.officerTitle,
        helpline: dept.helpline,
        portal: dept.portal,
        slaDays: dept.slaDays,
        district: data.district || fallback.district,
        applicantName: applicantName || fallback.applicantName,
        language: detected,
        rawComplaint: isCorrection && draft ? draft.rawComplaint : spokenText,
        subject: data.subject || fallback.subject,
        body: data.body || fallback.body,
        source: 'gemini-api',
      };

      onSetDraft(nextDraft);
      setCorrectionMode(false);
      correctionModeRef.current = false;
      grievanceVoice.speak(`${nextDraft.subject}. ${nextDraft.body}`, detected, {
        resumeListening: false,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Server unreachable';
      setErrorNote(`External AI drafting unavailable (${msg}) — prepared local formal template.`);
      onSetDraft(fallback);
      setCorrectionMode(false);
      correctionModeRef.current = false;
      grievanceVoice.speak(`${fallback.subject}. ${fallback.body}`, detected, {
        resumeListening: false,
      });
    } finally {
      setLoading(false);
    }
  };

  const grievanceVoice = useVoiceSession(langPreference, activeLang, {
    onUtterance: ({ transcript }) => {
      grievanceVoice.endSession();
      if (correctionModeRef.current) {
        generateDraft(transcript, true);
      } else {
        setComplaintText(transcript);
        generateDraft(transcript, false);
      }
    },
    onSilencePrompt: () => grievanceVoice.speak(copy.silenceMessage, activeLang),
    onInactivityPause: () => {},
    onPermissionDenied: () => {},
    onUnsupported: () => {},
  });

  const handleMicPress = (forCorrection = false) => {
    if (grievanceVoice.sessionActive) {
      grievanceVoice.endSession();
      return;
    }
    setCorrectionMode(forCorrection);
    correctionModeRef.current = forCorrection;
    grievanceVoice.startSession();
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (complaintText.trim()) {
      generateDraft(complaintText.trim(), false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!draft) return;
    await downloadUnicodePdf({
      fileName: `JANAVAANI_Grievance_${draft.departmentId}.pdf`,
      title: draft.subject,
      subtitle: `${draft.departmentName[draft.language]} · Helpline ${draft.helpline} · Reference SLA ${draft.slaDays} days`,
      language: draft.language,
      sections: [
        {
          heading:
            draft.language === 'te'
              ? 'అధికారిక ఫిర్యాదు పత్రం'
              : draft.language === 'hi'
              ? 'औपचारिक शिकायत पत्र'
              : 'Formal Citizen Grievance Draft',
          lines: draft.body.split('\n'),
        },
        {
          heading: 'Submission Channels (Confirm on Official Portal)',
          lines: [
            `Department: ${draft.departmentName.en}`,
            `Helpline: ${draft.helpline} (Reference)`,
            `Portal: ${draft.portal}`,
          ],
        },
      ],
      footerNote: `${copy.guidanceDisclaimer} Submit at Grama/Ward Sachivalayam or call ${draft.helpline}.`,
    });
  };

  const handleCopy = async () => {
    if (!draft) return;
    await navigator.clipboard.writeText(`${draft.subject}\n\n${draft.body}`);
    setCopiedMsg(true);
    window.setTimeout(() => setCopiedMsg(false), 2500);
  };

  return (
    <div className="space-y-5">
      {/* Spoken Complaint Input Card */}
      <section className="jv-card rounded-3xl bg-[var(--jv-surface)] border border-[var(--jv-border)] p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-[22px] font-bold text-[var(--jv-dark)]">
            {activeLang === 'te'
              ? 'ప్రజా ఫిర్యాదు సహాయకుడు (PGRS / 1902)'
              : activeLang === 'hi'
              ? 'जन शिकायत सहायक (PGRS / 1902)'
              : 'Citizen Grievance Assistant (AP PGRS / 1902)'}
          </h2>
          <p className="text-[16px] text-[var(--jv-text-muted)] mt-1">
            {activeLang === 'te'
              ? 'మీ సమస్యను మాట్లాడి చెప్పండి. సరైన శాఖను గుర్తించి అధికారిక ఫిర్యాదు పత్రం తయారు చేస్తాను.'
              : activeLang === 'hi'
              ? 'अपनी समस्या बोलकर बताएं। हम सही विभाग पहचानकर औपचारिक शिकायत पत्र तैयार करेंगे।'
              : 'Speak your problem in Telugu, Hindi, or English. JANAVAANI identifies the likely AP department and drafts a formal complaint.'}
          </p>
        </div>

        <label className="block">
          <span className="text-[15px] font-semibold text-[var(--jv-text-muted)]">
            {activeLang === 'te' ? 'మీ పేరు (ఐచ్ఛికం)' : activeLang === 'hi' ? 'आपका नाम (वैकल्पिक)' : 'Your Name (Optional)'}
          </span>
          <input
            type="text"
            value={applicantName}
            onChange={(e) => setApplicantName(e.target.value)}
            placeholder={activeLang === 'te' ? 'ఉదా: లక్ష్మీ దేవి' : 'e.g. Lakshmi Devi'}
            className="mt-1 min-h-[56px] w-full rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] px-4"
          />
        </label>

        <button
          type="button"
          onClick={() => handleMicPress(false)}
          disabled={loading}
          className={`jv-primary-btn min-h-[68px] w-full rounded-2xl font-bold text-white flex items-center justify-center gap-3 shadow-sm ${
            grievanceVoice.isListening && !correctionMode
              ? 'bg-[#B91C1C]'
              : 'bg-[var(--jv-primary)] hover:bg-[var(--jv-primary-hover)]'
          }`}
        >
          {grievanceVoice.isListening && !correctionMode ? (
            <Square className="w-6 h-6 fill-current" />
          ) : (
            <Mic className="w-7 h-7" />
          )}
          <span>
            {loading
              ? 'Drafting formal complaint...'
              : grievanceVoice.isListening && !correctionMode
              ? copy.listeningNow
              : activeLang === 'te'
              ? 'ఫిర్యాదు మాట్లాడటానికి నొక్కండి'
              : activeLang === 'hi'
              ? 'शिकायत बोलने के लिए दबाएं'
              : 'Tap to Speak Your Complaint'}
          </span>
        </button>

        {/* Quick Sample Complaints */}
        <div className="space-y-2">
          <p className="text-[15px] font-semibold text-[var(--jv-text-muted)]">
            {activeLang === 'te' ? 'ఉదాహరణ ఫిర్యాదులు:' : 'Try a sample complaint:'}
          </p>
          <div className="grid grid-cols-1 gap-2">
            {SAMPLE_COMPLAINTS.map((sample, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setComplaintText(sample.text);
                  generateDraft(sample.text, false);
                }}
                className="min-h-[56px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] hover:border-[var(--jv-primary)] px-4 py-2.5 text-left text-[16px] font-semibold"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {/* Typed complaint fallback */}
        <form onSubmit={handleSubmitForm} className="flex gap-2">
          <input
            type="text"
            value={complaintText}
            onChange={(e) => setComplaintText(e.target.value)}
            placeholder={copy.typeFallbackPlaceholder}
            className="min-h-[56px] flex-1 min-w-0 rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] px-4"
          />
          <button
            type="submit"
            disabled={loading}
            aria-label="Draft Complaint"
            className="jv-primary-btn min-h-[56px] min-w-[56px] rounded-2xl bg-[var(--jv-primary)] text-white flex items-center justify-center shrink-0"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </section>

      {/* Drafted Formal Complaint Card */}
      {draft && (
        <section className="jv-card rounded-3xl bg-[var(--jv-surface)] border border-[var(--jv-border)] p-5 shadow-sm space-y-4">
          {errorNote && (
            <p className="rounded-xl bg-[var(--jv-warn-bg)] border border-[var(--jv-warn-border)] p-3 text-[15px] text-[var(--jv-warn-text)]">
              {errorNote}
            </p>
          )}

          {/* Identified AP Department */}
          <div className="rounded-2xl bg-[var(--jv-surface-accent)] border border-[var(--jv-primary)] p-4 space-y-1.5">
            <p className="text-[14px] font-semibold text-[var(--jv-primary)]">
              {activeLang === 'te' ? 'గుర్తించిన ప్రభుత్వ శాఖ (సూచన)' : 'Identified Department (Reference)'}
            </p>
            <h3 className="text-[20px] font-bold text-[var(--jv-text)]">
              {draft.departmentName[activeLang]}
            </h3>
            <p className="text-[16px] text-[var(--jv-text-muted)]">
              Helpline: {draft.helpline} · Reference SLA: {draft.slaDays} days · District: {draft.district}
            </p>
          </div>

          {/* Editable Subject & Formal Letter */}
          <div className="space-y-3">
            <label className="block">
              <span className="text-[15px] font-semibold text-[var(--jv-text-muted)] flex items-center gap-1.5">
                <Edit3 className="w-4 h-4" />
                <span>Subject</span>
              </span>
              <input
                type="text"
                value={draft.subject}
                onChange={(e) => onSetDraft({ ...draft, subject: e.target.value })}
                className="mt-1 min-h-[56px] w-full rounded-xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] px-3.5 font-bold"
              />
            </label>

            <label className="block">
              <span className="text-[15px] font-semibold text-[var(--jv-text-muted)]">
                {activeLang === 'te' ? 'ఫిర్యాదు పత్రం (సవరించవచ్చు)' : 'Formal Complaint Draft (Editable)'}
              </span>
              <textarea
                rows={7}
                value={draft.body}
                onChange={(e) => onSetDraft({ ...draft, body: e.target.value })}
                className="mt-1 w-full rounded-xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] p-3.5 leading-relaxed"
              />
            </label>
          </div>

          {/* Read Back & Voice Correction */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                grievanceVoice.isSpeaking
                  ? grievanceVoice.stopSpeaking()
                  : grievanceVoice.speak(`${draft.subject}. ${draft.body}`, draft.language, {
                      resumeListening: false,
                    })
              }
              className="jv-primary-btn min-h-[56px] rounded-2xl bg-[var(--jv-primary)] hover:bg-[var(--jv-primary-hover)] text-white font-bold flex items-center justify-center gap-2"
            >
              {grievanceVoice.isSpeaking ? (
                <VolumeX className="w-5 h-5" />
              ) : (
                <Volume2 className="w-5 h-5" />
              )}
              <span>{grievanceVoice.isSpeaking ? copy.stopAudio : copy.readAloud}</span>
            </button>

            <button
              type="button"
              onClick={() => handleMicPress(true)}
              className="min-h-[56px] rounded-2xl border-2 border-[var(--jv-primary)] bg-[var(--jv-surface-accent)] text-[var(--jv-dark)] font-bold flex items-center justify-center gap-2"
            >
              <Mic className="w-5 h-5 text-[var(--jv-primary)]" />
              <span>
                {activeLang === 'te'
                  ? 'వాయిస్‌తో సవరించండి'
                  : activeLang === 'hi'
                  ? 'आवाज़ से सुधारें'
                  : 'Correct by Voice'}
              </span>
            </button>
          </div>

          {/* Download, Copy & Call Helpline */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="jv-primary-btn min-h-[56px] rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-bold flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[56px] rounded-2xl border border-[var(--jv-border)] bg-[var(--jv-surface-muted)] font-bold flex items-center justify-center gap-2"
            >
              <Copy className="w-5 h-5" />
              <span>{copiedMsg ? 'Copied ✓' : 'Copy'}</span>
            </button>

            <a
              href={`tel:${draft.helpline}`}
              className="jv-primary-btn min-h-[56px] rounded-2xl bg-[var(--jv-dark)] text-white font-bold flex items-center justify-center gap-2"
            >
              <PhoneCall className="w-5 h-5" />
              <span>Call {draft.helpline}</span>
            </a>
          </div>
        </section>
      )}
    </div>
  );
}
