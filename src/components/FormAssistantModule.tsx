import { useEffect, useState } from 'react';
import {
  Check,
  Download,
  Mic,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  SERVICES,
  formatDigitByDigitReadback,
  getServiceById,
  parseAnnualIncome,
  parseDistrict,
  parseYesNo,
} from '../engine/rulesEngine';
import { downloadUnicodePdf } from '../engine/pdfGenerator';
import { UiCopy } from '../data/uiStrings';
import { ExtractedSlots, LanguageCode, LanguagePreference } from '../types';
import { ServiceIcon } from './ServiceIcon';
import { useVoiceSession } from '../hooks/useVoiceSession';

interface FormAssistantModuleProps {
  copy: UiCopy;
  activeLang: LanguageCode;
  langPreference: LanguagePreference;
  selectedServiceId: string;
  onSelectServiceId: (id: string) => void;
  knownSlots: ExtractedSlots;
  formValues: Record<string, string>;
  onChangeFormValue: (fieldId: string, val: string) => void;
}

export function FormAssistantModule({
  copy,
  activeLang,
  langPreference,
  selectedServiceId,
  onSelectServiceId,
  knownSlots,
  formValues,
  onChangeFormValue,
}: FormAssistantModuleProps) {
  const service = getServiceById(selectedServiceId) || SERVICES[0];
  const [activeFieldIdx, setActiveFieldIdx] = useState(0);
  const [pendingConfirm, setPendingConfirm] = useState<{
    fieldId: string;
    value: string;
    readback: string;
  } | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const currentField = service.formFields[activeFieldIdx] || service.formFields[0];

  const handleFieldAnswer = (raw: string) => {
    setValidationError(null);
    if (pendingConfirm) {
      const yn = parseYesNo(raw);
      if (yn === 'yes') {
        confirmPendingValue(true);
        return;
      }
      if (yn === 'no') {
        confirmPendingValue(false);
        return;
      }
    }

    let normalized = raw.trim();
    if (currentField.type === 'phone') {
      normalized = raw.replace(/\D/g, '').slice(0, 10);
      if (normalized.length !== 10) {
        setValidationError('Please enter or speak a valid 10-digit mobile number.');
        formVoice.speak(
          activeLang === 'te'
            ? 'దయచేసి పది అంకెల మొబైల్ నంబర్ చెప్పండి.'
            : 'Please say a valid 10-digit mobile number.',
          activeLang
        );
        return;
      }
    } else if (currentField.type === 'aadhaar4') {
      normalized = raw.replace(/\D/g, '').slice(-4);
      if (normalized.length !== 4) {
        setValidationError('Please provide only the last 4 digits.');
        return;
      }
    } else if (currentField.type === 'number') {
      const parsedInc = parseAnnualIncome(raw);
      normalized = parsedInc !== null ? String(parsedInc) : raw.replace(/\D/g, '');
    } else if (currentField.type === 'district') {
      normalized = parseDistrict(raw) || raw.trim();
    }

    if (!normalized) {
      formVoice.speak(copy.silenceMessage, activeLang);
      return;
    }

    const readback = currentField.readBackDigits
      ? formatDigitByDigitReadback(normalized, activeLang)
      : activeLang === 'te'
      ? `నేను "${normalized}" అని రాసుకున్నాను. ఇది సరైనదేనా? అవును లేదా కాదు చెప్పండి.`
      : activeLang === 'hi'
      ? `मैंने "${normalized}" लिखा है। क्या यह सही है? हाँ या नहीं बोलें।`
      : `I recorded "${normalized}". Is this correct? Say Yes or No.`;

    setPendingConfirm({
      fieldId: currentField.id,
      value: normalized,
      readback,
    });
    formVoice.speak(readback, activeLang, { resumeListening: true });
  };

  const formVoice = useVoiceSession(langPreference, activeLang, {
    onUtterance: ({ transcript }) => handleFieldAnswer(transcript),
    onSilencePrompt: () => formVoice.speak(copy.silenceMessage, activeLang),
    onInactivityPause: () => {},
    onPermissionDenied: () => {},
    onUnsupported: () => {},
  });

  useEffect(() => {
    setActiveFieldIdx(0);
    setPendingConfirm(null);
    if (knownSlots.district && !formValues.district) {
      onChangeFormValue('district', knownSlots.district);
    }
    if (knownSlots.annualIncome !== null && !formValues.annualIncome) {
      onChangeFormValue('annualIncome', String(knownSlots.annualIncome));
    }
    if (knownSlots.purpose && !formValues.purpose) {
      onChangeFormValue('purpose', knownSlots.purpose);
    }
    if (knownSlots.course && !formValues.course) {
      onChangeFormValue('course', knownSlots.course);
    }
    if (knownSlots.age !== null && !formValues.age) {
      onChangeFormValue('age', String(knownSlots.age));
    }
  }, [selectedServiceId, knownSlots, formValues, onChangeFormValue]);

  const confirmPendingValue = (ok: boolean) => {
    if (!pendingConfirm) return;
    if (ok) {
      onChangeFormValue(pendingConfirm.fieldId, pendingConfirm.value);
      setPendingConfirm(null);
      if (activeFieldIdx < service.formFields.length - 1) {
        const nextIdx = activeFieldIdx + 1;
        setActiveFieldIdx(nextIdx);
        formVoice.speak(service.formFields[nextIdx].spokenPrompt[activeLang], activeLang, {
          resumeListening: formVoice.sessionActive,
        });
      } else {
        formVoice.endSession(
          activeLang === 'te'
            ? 'ఫారం వివరాలు పూర్తయ్యాయి. మీరు PDF డౌన్‌లోడ్ చేసుకోవచ్చు.'
            : activeLang === 'hi'
            ? 'फॉर्म के विवरण पूरे हो गए हैं। आप PDF डाउनलोड कर सकते हैं।'
            : 'All form details are filled. You can now download your draft PDF.',
          activeLang
        );
      }
    } else {
      setPendingConfirm(null);
      formVoice.speak(currentField.spokenPrompt[activeLang], activeLang, {
        resumeListening: formVoice.sessionActive,
      });
    }
  };

  const handleToggleVoiceForm = () => {
    if (formVoice.sessionActive) {
      formVoice.endSession();
    } else {
      formVoice.startSession(currentField.spokenPrompt[activeLang], activeLang);
    }
  };

  const handleDownloadFormPdf = async () => {
    const lines = service.formFields.map(
      (f) => `${f.label[activeLang]}: ${formValues[f.id] || '____________________'}`
    );

    await downloadUnicodePdf({
      fileName: `JANAVAANI_FormDraft_${service.id}.pdf`,
      title: `${service.name[activeLang]} — Citizen Form Draft`,
      subtitle: `${service.location[activeLang]} · ${service.fee[activeLang]}`,
      language: activeLang,
      sections: [
        {
          heading:
            activeLang === 'te'
              ? 'వాయిస్ ద్వారా నింపిన వివరాలు'
              : activeLang === 'hi'
              ? 'आवाज़ से भरे गए विवरण'
              : 'Voice-Filled Citizen Details',
          lines,
        },
        {
          heading:
            activeLang === 'te'
              ? 'తీసుకెళ్లవలసిన పత్రాలు'
              : activeLang === 'hi'
              ? 'साथ ले जाने वाले दस्तावेज़'
              : 'Documents to Carry',
          lines: service.documents.map((d) => `• ${d.name[activeLang]}`),
        },
      ],
      footerNote: `${copy.guidanceDisclaimer} Carry this citizen draft to MeeSeva or Sachivalayam.`,
    });
  };

  return (
    <div className="space-y-5">
      {/* Service Picker Strip */}
      <div className="jv-card rounded-3xl bg-[var(--jv-surface)] border border-[var(--jv-border)] p-5 shadow-sm space-y-4">
        <div>
          <h2 className="text-[22px] font-bold text-[var(--jv-dark)]">
            {activeLang === 'te'
              ? 'వాయిస్ ఫారం సహాయకుడు'
              : activeLang === 'hi'
              ? 'वॉइस फॉर्म सहायक'
              : 'Continuous Voice Form Assistant'}
          </h2>
          <p className="text-[15px] text-[var(--jv-text-muted)] mt-1">
            {activeLang === 'te'
              ? 'భద్రత కోసం పూర్తి ఆధార్ నంబర్, OTP లేదా బ్యాంక్ PIN ఎప్పుడూ అడగము.'
              : activeLang === 'hi'
              ? 'सुरक्षा के लिए पूरा आधार नंबर, OTP या बैंक PIN कभी नहीं मांगा जाता।'
              : 'Privacy first: JANAVAANI never asks for full Aadhaar numbers, OTPs, passwords, or banking PINs.'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {SERVICES.map((svc) => (
            <button
              key={svc.id}
              type="button"
              onClick={() => onSelectServiceId(svc.id)}
              className={`min-h-[58px] rounded-2xl border px-3 py-2.5 text-left font-semibold flex items-center gap-2.5 transition-colors ${
                service.id === svc.id
                  ? 'jv-primary-btn bg-[var(--jv-primary)] text-white border-[var(--jv-primary)]'
                  : 'bg-[var(--jv-surface-muted)] text-[var(--jv-text)] border-[var(--jv-border)] hover:border-[var(--jv-primary)]'
              }`}
            >
              <ServiceIcon icon={svc.icon} className="w-5 h-5 shrink-0" />
              <span className="truncate text-[16px]">{svc.shortName[activeLang]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Active Voice Field Card */}
      <div className="jv-card rounded-3xl bg-[var(--jv-surface)] border border-[var(--jv-border)] p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[15px] font-semibold text-[var(--jv-text-muted)]">
            Field {activeFieldIdx + 1} / {service.formFields.length} · {copy.sessionStates[formVoice.sessionState]}
          </p>
          <button
            type="button"
            onClick={() => formVoice.speak(currentField.spokenPrompt[activeLang], activeLang, { resumeListening: false })}
            className="min-h-[48px] rounded-xl border border-[var(--jv-border)] px-3.5 font-semibold text-[var(--jv-primary)] flex items-center gap-2 hover:bg-[var(--jv-surface-muted)]"
          >
            <Volume2 className="w-5 h-5" />
            <span>{copy.readAloud}</span>
          </button>
        </div>

        <h3 className="text-[21px] font-bold text-[var(--jv-text)]">
          {currentField.spokenPrompt[activeLang]}
        </h3>

        {validationError && (
          <p className="rounded-xl bg-[var(--jv-danger-bg)] border border-[var(--jv-danger-border)] p-3 text-[15px] font-semibold text-[var(--jv-danger-text)]">
            {validationError}
          </p>
        )}

        <button
          type="button"
          onClick={handleToggleVoiceForm}
          className={`jv-primary-btn min-h-[68px] w-full rounded-2xl font-bold text-white flex items-center justify-center gap-3 transition-colors ${
            formVoice.sessionActive
              ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
              : 'bg-[var(--jv-primary)] hover:bg-[var(--jv-primary-hover)]'
          }`}
        >
          {formVoice.sessionActive ? <Square className="w-6 h-6 fill-current" /> : <Mic className="w-6 h-6" />}
          <span>
            {formVoice.sessionActive
              ? copy.endSession
              : activeLang === 'te'
              ? `వాయిస్‌తో "${currentField.label.te}" నింపండి`
              : activeLang === 'hi'
              ? `आवाज़ से "${currentField.label.hi}" भरें`
              : `Start Continuous Voice Form Fill`}
          </span>
        </button>

        {/* Digit-by-digit / Name Readback Confirmation */}
        {pendingConfirm && (
          <div className="rounded-2xl bg-[var(--jv-surface-accent)] border-2 border-[var(--jv-primary)] p-4 space-y-3">
            <p className="font-bold text-[var(--jv-text)]">{pendingConfirm.readback}</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => confirmPendingValue(true)}
                className="jv-primary-btn min-h-[56px] rounded-2xl bg-[var(--jv-secondary)] hover:bg-[var(--jv-secondary-hover)] text-white font-bold flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                <span>{copy.yesLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => confirmPendingValue(false)}
                className="min-h-[56px] rounded-2xl border-2 border-[var(--jv-danger-border)] bg-[var(--jv-danger-bg)] text-[var(--jv-danger-text)] font-bold flex items-center justify-center gap-2"
              >
                <XCircle className="w-5 h-5" />
                <span>{copy.noLabel}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Complete Editable Field List */}
      <div className="jv-card rounded-3xl bg-[var(--jv-surface)] border border-[var(--jv-border)] p-5 shadow-sm space-y-4">
        <div className="space-y-3.5">
          {service.formFields.map((field, idx) => (
            <div
              key={field.id}
              onClick={() => setActiveFieldIdx(idx)}
              className={`rounded-2xl border p-3.5 transition-colors ${
                idx === activeFieldIdx
                  ? 'border-[var(--jv-primary)] bg-[var(--jv-surface-accent)]/60'
                  : 'border-[var(--jv-border)] bg-[var(--jv-surface-muted)]'
              }`}
            >
              <label className="block">
                <span className="font-semibold text-[16px] text-[var(--jv-text)]">
                  {field.label[activeLang]}
                  {field.required ? ' *' : ''}
                </span>
                <input
                  type="text"
                  maxLength={field.type === 'aadhaar4' ? 4 : field.type === 'phone' ? 10 : 100}
                  inputMode={
                    field.type === 'phone' || field.type === 'number' || field.type === 'aadhaar4'
                      ? 'numeric'
                      : 'text'
                  }
                  value={formValues[field.id] || ''}
                  onChange={(e) => {
                    const val =
                      field.type === 'phone' || field.type === 'aadhaar4'
                        ? e.target.value.replace(/\D/g, '')
                        : e.target.value;
                    onChangeFormValue(field.id, val);
                  }}
                  className="mt-1.5 min-h-[56px] w-full rounded-xl border border-[var(--jv-border)] bg-[var(--jv-surface)] px-3.5 font-semibold text-[var(--jv-text)]"
                />
              </label>
            </div>
          ))}
        </div>

        <p className="text-[15px] text-[var(--jv-text-muted)]">{copy.guidanceDisclaimer}</p>

        <button
          type="button"
          onClick={handleDownloadFormPdf}
          className="jv-primary-btn min-h-[60px] w-full rounded-2xl bg-[var(--jv-primary)] hover:bg-[var(--jv-primary-hover)] text-white font-bold flex items-center justify-center gap-2"
        >
          <Download className="w-5 h-5" />
          <span>
            {activeLang === 'te'
              ? 'ఫారం డ్రాఫ్ట్ PDF డౌన్‌లోడ్'
              : activeLang === 'hi'
              ? 'फॉर्म ड्राफ्ट PDF डाउनलोड करें'
              : 'Download Citizen Form Draft PDF'}
          </span>
        </button>
      </div>
    </div>
  );
}
