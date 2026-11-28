import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PLACEHOLDER_KEYS = new Set([
  '',
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'your_api_key_here',
  'REPLACE_ME',
]);

export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';

export function getConfiguredApiKey(): string | null {
  const raw = (process.env.GEMINI_API_KEY || '').trim();
  if (!raw || PLACEHOLDER_KEYS.has(raw)) {
    return null;
  }
  return raw;
}

export function getConfiguredModel(): string {
  const envModel = process.env.GEMINI_MODEL?.trim();
  // Optional override; defaults to publicly supported gemini-2.5-flash when unset or blank
  return envModel || GEMINI_MODEL;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeInput(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLength);
}

function redactForLog(msg: string): string {
  return msg
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED-ID]')
    .replace(/\b[6-9]\d{9}\b/g, '[REDACTED-PHONE]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED-KEY]');
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('REQUEST_TIMEOUT')), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function classifyApiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : 'Unknown upstream AI error';
  const safeMsg = redactForLog(raw);
  if (raw === 'REQUEST_TIMEOUT') {
    return { status: 504, code: 'TIMEOUT', message: 'AI language service timed out.' };
  }
  if (/API_KEY_INVALID|401|403|PERMISSION_DENIED/i.test(raw)) {
    return { status: 401, code: 'INVALID_CREDENTIALS', message: 'Gemini API key is invalid or unauthorized.' };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return { status: 429, code: 'QUOTA_EXCEEDED', message: 'Gemini API quota exceeded.' };
  }
  if (/NOT_FOUND|404|model|UNSUPPORTED/i.test(raw)) {
    return { status: 404, code: 'MODEL_ERROR', message: 'Configured Gemini model is unavailable; using local fallback.' };
  }
  return { status: 502, code: 'UPSTREAM_ERROR', message: safeMsg };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Basic security headers suitable for standalone & iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Independent health endpoint — always succeeds even with zero API keys or env files
  app.get('/api/health', (_req, res) => {
    const geminiConfigured = Boolean(getConfiguredApiKey());
    res.status(200).json({
      status: 'ok',
      service: 'janavaani',
      geminiConfigured,
      mode: geminiConfigured ? 'ai-assisted' : 'local-assistance',
      model: geminiConfigured ? getConfiguredModel() : null,
      defaultModel: getConfiguredModel(),
      timestamp: new Date().toISOString(),
    });
  });

  // POST /api/nlu — Intent & slot extraction ONLY (never legal eligibility verdicts)
  app.post('/api/nlu', async (req, res) => {
    const transcript = sanitizeInput(req.body?.transcript, 500);
    const preferredLanguage = sanitizeInput(req.body?.preferredLanguage, 12) || 'auto';
    const currentStep = sanitizeInput(req.body?.currentStep, 32) || 'greeting';
    const currentSlots =
      req.body?.currentSlots && typeof req.body.currentSlots === 'object'
        ? req.body.currentSlots
        : {};

    if (!transcript) {
      res.status(400).json({ error: 'Transcript text is required.', code: 'BAD_REQUEST' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI API key not configured. JANAVAANI is running in local assistance mode.',
        code: 'NO_API_KEY',
      });
      return;
    }

    try {
      const prompt = `
You are the NLU slot extractor for JANAVAANI, an independent Andhra Pradesh voice-first civic assistance prototype.
ONLY extract intent and structured slots. NEVER decide legal eligibility, invent fees/rules, or claim official government approval.

Valid serviceIds (exact ID or empty string if unknown/none):
- income_certificate
- caste_certificate
- ration_card
- vidya_deevena
- aarogyasri
- pension

User transcript: "${transcript}"
User language selector: "${preferredLanguage}"
Current workflow stage: "${currentStep}"
Already known context slots: ${JSON.stringify(currentSlots).slice(0, 600)}

Instructions:
1. Understand Telugu (Coastal Andhra, Rayalaseema, Telangana dialects), Hindi, English, and mixed speech (Tenglish/Hinglish).
2. Detect dominant language: "te", "hi", or "en".
3. Extract serviceId, secondaryServiceIds, purpose, beneficiary, course, district (AP district name if mentioned), annualIncome (integer INR or -1 if not mentioned), age (integer years or -1 if not mentioned), occupation (if mentioned).
4. Detect yesNoIntent: "yes", "no", or "none".
5. Provide a polite echo confirmation in simple spoken Telugu ("echoTelugu") asking "ఇది సరైనదేనా? అవును లేదా కాదు చెప్పండి."
6. Do NOT make any eligibility decision.
`;

      const response = await withTimeout(
        ai.models.generateContent({
          model: getConfiguredModel(),
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                serviceId: { type: Type.STRING },
                secondaryServiceIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                purpose: { type: Type.STRING },
                beneficiary: { type: Type.STRING },
                course: { type: Type.STRING },
                district: { type: Type.STRING },
                annualIncome: { type: Type.INTEGER },
                age: { type: Type.INTEGER },
                occupation: { type: Type.STRING },
                detectedLanguage: { type: Type.STRING },
                dialectHint: { type: Type.STRING },
                yesNoIntent: { type: Type.STRING },
                isUnknownService: { type: Type.BOOLEAN },
                echoTelugu: { type: Type.STRING },
              },
              required: ['serviceId', 'detectedLanguage', 'yesNoIntent', 'echoTelugu'],
            },
          },
        }),
        12000
      );

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({ ok: true, data: parsed });
    } catch (err: unknown) {
      const mapped = classifyApiError(err);
      console.error(`[JANAVAANI /api/nlu] ${mapped.code}: ${mapped.message}`);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // POST /api/grievance-draft — Department routing & formal complaint drafting
  app.post('/api/grievance-draft', async (req, res) => {
    const complaint = sanitizeInput(req.body?.complaint, 600);
    const correctionInstruction = sanitizeInput(req.body?.correctionInstruction, 400);
    const language = sanitizeInput(req.body?.language, 8) || 'te';
    const district = sanitizeInput(req.body?.district, 60);
    const applicantName = sanitizeInput(req.body?.applicantName, 80);
    const existingDraft = req.body?.existingDraft;

    if (!complaint && !correctionInstruction) {
      res.status(400).json({ error: 'Complaint text is required.', code: 'BAD_REQUEST' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI API key not configured. JANAVAANI is running in local assistance mode.',
        code: 'NO_API_KEY',
      });
      return;
    }

    const targetLang =
      language === 'hi'
        ? 'Hindi (Devanagari script)'
        : language === 'en'
        ? 'simple Indian English'
        : 'Telugu (Telugu script)';

    try {
      const prompt =
        existingDraft && correctionInstruction
          ? `Update this Andhra Pradesh citizen grievance letter in ${targetLang} according to the citizen's spoken correction.
Existing subject: ${sanitizeInput(existingDraft.subject, 200)}
Existing body: ${sanitizeInput(existingDraft.body, 1200)}
Existing departmentId: ${sanitizeInput(existingDraft.departmentId, 40)}
Citizen correction: "${correctionInstruction}"
Return updated JSON with departmentId, subject, body, and district.`
          : `You are drafting a polite citizen grievance petition for Andhra Pradesh PGRS / 1902 in ${targetLang}.
Citizen spoken complaint: "${complaint}"
District (if known): "${district || 'Andhra Pradesh'}"
Applicant name (if known): "${applicantName || 'Citizen'}"

Choose the best matching departmentId from:
- revenue
- serp_pension
- civil_supplies
- social_welfare
- health_aarogyasri
- panchayat_municipal
- electricity

Write a concise formal complaint letter (subject + body, 5-7 lines) in ${targetLang}. Do not invent case numbers or claim official submission.`;

      const response = await withTimeout(
        ai.models.generateContent({
          model: getConfiguredModel(),
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                departmentId: { type: Type.STRING },
                subject: { type: Type.STRING },
                body: { type: Type.STRING },
                district: { type: Type.STRING },
              },
              required: ['departmentId', 'subject', 'body'],
            },
          },
        }),
        12000
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ ok: true, data: parsed });
    } catch (err: unknown) {
      const mapped = classifyApiError(err);
      console.error(`[JANAVAANI /api/grievance-draft] ${mapped.code}: ${mapped.message}`);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  return app;
}

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';
  const app = createApp();

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexHtml)) {
      console.warn('[JANAVAANI] Warning: dist/index.html not found. Run "npm run build" before starting in production.');
    }
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(indexHtml);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const mode = getConfiguredApiKey() ? `ai-assisted (${getConfiguredModel()})` : 'local-assistance (no API key)';
    console.log(`JANAVAANI server listening on http://0.0.0.0:${PORT} [${isProd ? 'production' : 'development'} | ${mode}]`);
  });
}

// Allow importing createApp in automated tests without binding a port immediately
if (process.env.JANAVAANI_SKIP_LISTEN !== 'true') {
  startServer();
}
