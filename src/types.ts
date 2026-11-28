export type LanguageCode = 'te' | 'hi' | 'en';
export type LanguagePreference = LanguageCode | 'auto';

export interface LocalizedText {
  te: string;
  hi: string;
  en: string;
}

export interface ServiceDocument {
  id: string;
  name: LocalizedText;
  required: boolean;
  note: LocalizedText;
  synonyms: string[];
}

export interface ServiceRule {
  ruleId: string;
  description: LocalizedText;
  maxAnnualIncome?: number;
  requiresCourse?: boolean;
  eligibleCourses?: string[];
  requiresApDistrict?: boolean;
  minAge?: number;
  maxAge?: number;
  specialNotes: LocalizedText;
}

export type SourceVerificationStatus =
  | 'official_portal_reference'
  | 'requires_official_confirmation';

export interface ServiceSource {
  department: string;
  document: string;
  link: string;
  verificationStatus: SourceVerificationStatus;
  lastVerified: string | null;
  verificationNote: LocalizedText;
}

export interface ServiceFormField {
  id: string;
  label: LocalizedText;
  spokenPrompt: LocalizedText;
  type: 'text' | 'number' | 'phone' | 'aadhaar4' | 'district' | 'select';
  required: boolean;
  readBackDigits?: boolean;
  options?: string[];
}

export interface PublicService {
  id: string;
  icon: 'file-text' | 'shield-check' | 'shopping-basket' | 'graduation-cap' | 'heart-pulse' | 'wallet';
  name: LocalizedText;
  shortName: LocalizedText;
  summary: LocalizedText;
  spokenSummary: LocalizedText;
  synonyms: string[];
  relatedServiceIds: string[];
  fee: LocalizedText;
  timeline: LocalizedText;
  location: LocalizedText;
  steps: LocalizedText[];
  rules: ServiceRule;
  documents: ServiceDocument[];
  source: ServiceSource;
  formFields: ServiceFormField[];
}

export type ClarifySlotField = 'course' | 'district' | 'annualIncome' | 'age';

export interface ExtractedSlots {
  serviceId: string | null;
  secondaryServiceIds: string[];
  purpose: string | null;
  beneficiary: string | null;
  course: string | null;
  district: string | null;
  annualIncome: number | null;
  age: number | null;
  occupation: string | null;
}

export type EligibilityStatus =
  | 'likely_eligible'
  | 'need_more_info'
  | 'not_eligible'
  | 'unable_to_verify';

export interface RuleEvaluationResult {
  serviceId: string;
  status: EligibilityStatus;
  triggeredRuleId: string;
  matchedConditions: string[];
  failedConditions: string[];
  missingSlots: ClarifySlotField[];
  invalidInputs: string[];
  explanation: LocalizedText;
  documents: ServiceDocument[];
}

export interface DocumentReadinessIssue {
  code: string;
  severity: 'ok' | 'warning' | 'issue';
  message: LocalizedText;
}

export interface DocumentCheckResult {
  id: string;
  docId: string;
  fileName: string;
  fileType: string;
  fileSizeKb: number;
  previewUrl?: string;
  overallStatus: 'ready' | 'needs_attention';
  checks: DocumentReadinessIssue[];
}

export type VoiceFlowStep =
  | 'greeting'
  | 'confirm_intent'
  | 'disambiguate'
  | 'unknown_service'
  | 'clarify'
  | 'discover'
  | 'verify'
  | 'assist'
  | 'readiness'
  | 'prepare'
  | 'followup_complete';

export type VoiceSessionState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'waiting_clarification'
  | 'paused'
  | 'completed'
  | 'error';

export type ActiveTab = 'services' | 'forms' | 'grievance';

export interface QaTurn {
  id: string;
  speaker: 'citizen' | 'assistant';
  text: string;
  language: LanguageCode;
  timestamp: string;
  tag?: string;
}

export interface ConversationContext {
  intent: string | null;
  slots: ExtractedSlots;
  preferredLanguage: LanguagePreference;
  activeLanguage: LanguageCode;
  currentStage: VoiceFlowStep;
  pendingFollowUp: ClarifySlotField | null;
  awaitingFurtherQuestions: boolean;
  availableDocuments: string[];
  missingDocuments: string[];
  qaHistory: QaTurn[];
  finalReadinessSummary: string | null;
}

export interface DebugSnapshot {
  rawTranscript: string;
  editedTranscript: string;
  detectedLanguage: LanguageCode;
  dialectHint: string;
  confidence: number;
  nluSource: 'gemini-api' | 'local-deterministic' | 'demo-script' | 'offline-cache';
  extractedSlots: ExtractedSlots;
  triggeredRuleId: string;
  ruleStatus: string;
  sessionState: VoiceSessionState;
  sessionActive: boolean;
  failedAttempts: number;
  lastApiError?: string;
  timestamp: string;
}

export interface BackendHealthStatus {
  status: 'ok' | 'unreachable';
  geminiConfigured: boolean;
  mode: 'ai-assisted' | 'local-assistance';
  model: string;
}

export interface GrievanceDepartment {
  id: string;
  name: LocalizedText;
  helpline: string;
  portal: string;
  slaDays: number;
  keywords: string[];
  officerTitle: LocalizedText;
  verificationStatus: SourceVerificationStatus;
}

export interface GrievanceDraft {
  departmentId: string;
  departmentName: LocalizedText;
  officerTitle: LocalizedText;
  helpline: string;
  portal: string;
  slaDays: number;
  subject: string;
  body: string;
  district: string;
  applicantName: string;
  language: LanguageCode;
  rawComplaint: string;
  source: 'gemini-api' | 'local-deterministic';
}
